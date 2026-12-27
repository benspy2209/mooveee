-- 0053 — Lot 3 (étape 2) : dépôt unique, choisi dans la proposition.
--
-- Dossier étape 2, lot 3 :
-- - la proposition dit à qui ou où l'enfant est déposé : un adulte qui le
--   reçoit, un lieu (le club), ou « il rentre seul, il a la clé » ;
-- - le jour J, un seul bouton du conducteur reprend ce choix et clôt la
--   garde : plus de confirmation obligatoire (remise_declaree vaut remise) ;
-- - la famille reçoit « Votre enfant a été déposé à …, 10:40 ». Pas de
--   prénom d'enfant dans le texte (0031 : il peut partir par e-mail) ;
-- - les Mooves bougent à ce moment-là seulement : déjà le cas depuis 0046
--   (trigger mooves_on_dropoff sur remise_declaree), rien sur une
--   réservation annulée.
--
-- Fonctions reprises de leur définition en vigueur, modifiées à la marge.
-- Idempotente.

alter table trip_request_proposals add column if not exists dropoff_mode text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'trip_request_proposals_dropoff_mode_check') then
    alter table trip_request_proposals add constraint trip_request_proposals_dropoff_mode_check
      check (dropoff_mode is null or dropoff_mode in ('adulte', 'lieu', 'seul'));
  end if;
end $$;

-- Un adulte nommé n'est exigé que si l'enfant est remis à un adulte.
-- Élargissement de la contrainte, pas suppression : l'alternative est
-- vérifiée (mode lieu ou seul).
alter table trip_request_proposals drop constraint if exists trip_request_proposals_receiver_name_check;
alter table trip_request_proposals add constraint trip_request_proposals_receiver_name_check
  check (dropoff_mode in ('lieu', 'seul') or length(trim(receiver_name)) >= 2);

-- Propositions existantes : un adulte nommé, sinon un lieu.
update trip_request_proposals
   set dropoff_mode = case when coalesce(trim(receiver_name), '') <> '' then 'adulte' else 'lieu' end
 where dropoff_mode is null;

-- Nouvelle signature (un paramètre de plus, facultatif) : l'ancienne part.
drop function if exists propose_trip_request_terms(uuid, text, timestamptz, text, text, text, text, text, text, timestamptz, text);

CREATE OR REPLACE FUNCTION public.propose_trip_request_terms(p_request uuid, p_pickup_label text, p_pickup_at timestamp with time zone, p_dropoff_label text, p_receiver_name text, p_booster text, p_emergency text, p_note text DEFAULT NULL::text, p_relay_label text DEFAULT NULL::text, p_relay_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_relay_adult text DEFAULT NULL::text, p_dropoff_mode text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  req trip_requests%rowtype;
  v_my_household uuid;
  v_other uuid;
  v_version int;
  v_id uuid;
  v_prev trip_request_proposals%rowtype;
  v_qui text;
  v_titre text;
  v_texte text;
  m record;
begin
  if not is_trip_request_participant(p_request) then
    raise exception 'Vous ne participez pas à cette demande.';
  end if;
  select * into req from trip_requests where id = p_request for update;
  if req.status not in ('en_discussion', 'accepte') then
    raise exception 'La discussion n’est pas ouverte sur cette demande.';
  end if;
  -- « Domicile » n'est jamais envoyé à une autre famille (tests du 25/12).
  if lower(trim(coalesce(p_pickup_label, ''))) = 'domicile'
     or lower(trim(coalesce(p_dropoff_label, ''))) = 'domicile'
     or lower(trim(coalesce(p_relay_label, ''))) = 'domicile' then
    raise exception 'Indiquez un point de rendez-vous précis : « Domicile » n’est jamais montré à l’autre famille.';
  end if;
  -- Lot 3 (étape 2) : à qui ou où l'enfant est déposé.
  if p_dropoff_mode is not null and p_dropoff_mode not in ('adulte', 'lieu', 'seul') then
    raise exception 'Choisissez à qui ou où l’enfant est déposé.';
  end if;
  if p_dropoff_mode = 'adulte' and coalesce(trim(p_receiver_name), '') = '' then
    raise exception 'Indiquez le prénom de l’adulte qui reçoit l’enfant.';
  end if;
  v_my_household := my_household_for_request(p_request);
  v_other := request_counterpart_household(p_request);

  -- Le plan en vigueur (dernière version approuvée par les deux foyers),
  -- pour dire ce qui change.
  select pp.* into v_prev from trip_request_proposals pp
   where pp.request_id = p_request and pp.rejected_at is null
     and (select count(*) from trip_request_approvals a where a.proposal_id = pp.id) >= 2
   order by pp.version desc limit 1;

  update trip_request_proposals set rejected_at = now(), rejected_by = auth.uid()
   where request_id = p_request and rejected_at is null
     and (select count(*) from trip_request_approvals a where a.proposal_id = id) < 2;

  select coalesce(max(version), 0) + 1 into v_version
    from trip_request_proposals where request_id = p_request;

  insert into trip_request_proposals (request_id, version, author_id,
    pickup_label, pickup_at, dropoff_label, receiver_name, booster,
    emergency, note, relay_label, relay_at, relay_adult, dropoff_mode)
  values (p_request, v_version, auth.uid(), trim(p_pickup_label), p_pickup_at,
    trim(p_dropoff_label), trim(p_receiver_name), p_booster, trim(p_emergency),
    nullif(trim(coalesce(p_note, '')), ''),
    nullif(trim(coalesce(p_relay_label, '')), ''), p_relay_at,
    nullif(trim(coalesce(p_relay_adult, '')), ''),
    coalesce(p_dropoff_mode,
             case when coalesce(trim(p_receiver_name), '') <> '' then 'adulte' else 'lieu' end))
  returning id into v_id;

  insert into trip_request_approvals (proposal_id, household_id, approved_by)
  values (v_id, v_my_household, auth.uid());

  -- Sans compte utilisateur (réconciliation d'une activité), c'est
  -- l'horaire de l'activité qui a changé.
  select first_name into v_qui from users where id = auth.uid();

  if req.status = 'accepte' and v_prev.id is not null then
    v_titre := 'Changement à confirmer';
    if v_prev.pickup_at <> p_pickup_at then
      v_texte := format('%s l’heure du trajet de %s : %s au lieu de %s. Ouvrez la demande : « Ça me va » ou « Ça ne me va pas ». D’ici là, l’ancien horaire reste valable.',
        coalesce(v_qui || ' a changé', 'L’activité a changé, donc'),
        jour_bxl(p_pickup_at), heure_bxl(p_pickup_at), heure_bxl(v_prev.pickup_at));
    elsif v_prev.pickup_label is distinct from trim(p_pickup_label) then
      v_texte := format('%s le lieu de prise en charge du %s : %s au lieu de %s. Ouvrez la demande : « Ça me va » ou « Ça ne me va pas ».',
        coalesce(v_qui || ' a changé', 'Changement :'),
        jour_bxl(p_pickup_at), trim(p_pickup_label), v_prev.pickup_label);
    else
      v_texte := format('%s le trajet du %s. Ouvrez la demande : « Ça me va » ou « Ça ne me va pas ». D’ici là, le plan actuel reste valable.',
        coalesce(v_qui || ' a modifié', 'Modification sur'), jour_bxl(p_pickup_at));
    end if;
  else
    v_titre := 'Une proposition vous attend';
    v_texte := format('%s propose : prise en charge %s à %s, %s. Approuvez-la pour réserver la place.',
      coalesce(v_qui, 'L’autre famille'), jour_bxl(p_pickup_at),
      heure_bxl(p_pickup_at), trim(p_pickup_label));
  end if;

  for m in select user_id from household_members where household_id = v_other loop
    perform notify(m.user_id, 'proposition', req.trip_id, p_request,
      v_titre, v_texte, format('prop:%s:%s', v_id, m.user_id));
  end loop;
  return v_id;
end
$function$;

CREATE OR REPLACE FUNCTION public.reconcile_activity_trips(p_household uuid, p_expected jsonb, p_from timestamp with time zone, p_until timestamp with time zone)
 RETURNS TABLE(retires integer, deplaces integer, propositions integer, a_traiter integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t record;
  c trips%rowtype;
  r record;
  p trip_request_proposals%rowtype;
  v_delta interval;
  v_retires integer := 0;
  v_deplaces integer := 0;
  v_props integer := 0;
  v_a_traiter integer := 0;
begin
  if p_household is null or p_household not in (select auth_household_ids()) then
    raise exception 'Foyer introuvable.';
  end if;

  create temp table if not exists _attendus (
    activity_id uuid, direction trip_direction, scheduled_at timestamptz
  ) on commit drop;
  -- « where true » : PostgREST (safeupdate) refuse un DELETE sans WHERE.
  delete from _attendus where true;
  insert into _attendus
  select (e->>'activity_id')::uuid, (e->>'direction')::trip_direction,
         (e->>'scheduled_at')::timestamptz
    from jsonb_array_elements(coalesce(p_expected, '[]'::jsonb)) e;

  for t in
    select tr.* from trips tr
     where tr.household_id = p_household
       and tr.activity_id is not null
       and tr.status <> 'annule'
       and tr.moved_from is null
       and tr.scheduled_at > greatest(p_from, now())
       and tr.scheduled_at < p_until
       -- Seules les activités dont le front a calculé les occurrences.
       and tr.activity_id in (select activity_id from _attendus)
       and not exists (select 1 from _attendus a
                        where a.activity_id = tr.activity_id
                          and a.direction = tr.direction
                          and a.scheduled_at = tr.scheduled_at)
     order by tr.scheduled_at
  loop
    -- Le trajet attendu du même jour (Bruxelles) et du même sens.
    select tr2.* into c from trips tr2
      join _attendus a on a.activity_id = tr2.activity_id
                      and a.direction = tr2.direction
                      and a.scheduled_at = tr2.scheduled_at
     where tr2.activity_id = t.activity_id
       and tr2.direction = t.direction
       and tr2.id <> t.id
       and (tr2.scheduled_at at time zone 'Europe/Brussels')::date
           = (t.scheduled_at at time zone 'Europe/Brussels')::date
     limit 1;

    if not exists (select 1 from trip_requests q where q.trip_id = t.id
                   and q.status in ('en_attente', 'en_discussion', 'accepte')) then
      -- Aucune autre famille : on retire, en reportant ce qui avait été
      -- réglé (conducteur, places offertes, publication).
      if c.id is not null and c.driver_id is null and t.driver_id is not null then
        update trips set driver_id = t.driver_id, status = t.status, updated_at = now()
         where id = c.id;
      end if;
      if c.id is not null and t.published_to_hub and not c.published_to_hub then
        update trips set published_to_hub = true, seats_available = t.seats_available,
               seats_total = t.seats_total, meeting_point_id = t.meeting_point_id,
               -- departure_zone : colonne créée par 0046 (plpgsql la résout
               -- à l'exécution ; 0042 à 0048 s'appliquent ensemble).
               departure_zone = t.departure_zone,
               hub_id = t.hub_id, updated_at = now()
         where id = c.id;
      end if;
      delete from trips where id = t.id;
      v_retires := v_retires + 1;
      continue;
    end if;

    if c.id is null then
      -- La date n'existe plus dans la série et une famille est concernée.
      v_a_traiter := v_a_traiter + 1;
      continue;
    end if;

    -- Une famille est concernée : le trajet prend la nouvelle heure à la
    -- place du doublon, jamais en silence.
    if exists (select 1 from trip_requests q where q.trip_id = c.id) then
      v_a_traiter := v_a_traiter + 1;
      continue;
    end if;
    v_delta := c.scheduled_at - t.scheduled_at;
    delete from trips where id = c.id;
    update trips set scheduled_at = scheduled_at + v_delta, updated_at = now()
     where id = t.id;
    v_deplaces := v_deplaces + 1;

    for r in select q.* from trip_requests q where q.trip_id = t.id
              and q.status in ('en_attente', 'en_discussion', 'accepte') loop
      select pr.* into p from trip_request_proposals pr
       where pr.request_id = r.id order by pr.version desc limit 1;
      if r.status in ('en_discussion', 'accepte') and p.id is not null then
        perform propose_trip_request_terms(r.id, p.pickup_label,
          p.pickup_at + v_delta, p.dropoff_label, p.receiver_name, p.booster,
          p.emergency,
          'L’horaire de l’activité a changé : nouvelle heure à confirmer.',
          p.relay_label, p.relay_at + v_delta, p.relay_adult, p.dropoff_mode);
        v_props := v_props + 1;
      else
        -- Demande encore sans proposition : la famille est prévenue.
        perform notify(m.user_id, 'evenement_trajet', t.id, r.id,
          'L’horaire du trajet a changé',
          format('Le trajet du %s part désormais à une autre heure. Ouvrez la demande pour vérifier qu’il vous convient toujours.',
            brussels_label(t.scheduled_at)),
          format('horaire:%s:%s:%s', t.id, m.user_id, c.scheduled_at))
          from household_members m where m.household_id = r.requester_household_id;
      end if;
    end loop;
  end loop;

  -- Le lieu affiché suit l'activité sur les trajets futurs.
  update trips tr set
    destination_label = case when tr.direction = 'aller'
      then coalesce(a.location_label, a.label) else tr.destination_label end,
    origin_label = case when tr.direction = 'retour'
      then coalesce(a.location_label, a.label) else tr.origin_label end
    from activities a
   where a.id = tr.activity_id
     and tr.household_id = p_household
     and tr.scheduled_at > now()
     and tr.activity_id in (select activity_id from _attendus)
     and ((tr.direction = 'aller' and tr.destination_label is distinct from coalesce(a.location_label, a.label))
       or (tr.direction = 'retour' and tr.origin_label is distinct from coalesce(a.location_label, a.label)));

  return query select v_retires, v_deplaces, v_props, v_a_traiter;
end
$function$;

CREATE OR REPLACE FUNCTION public.trip_day_sheet_base(p_trip uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t trips%rowtype;
  v_driver boolean;
  r jsonb;
begin
  if not is_trip_participant(p_trip) then
    raise exception 'Vous ne participez pas à ce trajet.';
  end if;
  select * into t from trips where id = p_trip;
  v_driver := t.household_id in (select auth_household_ids());

  select jsonb_build_object(
    'id', t.id,
    'direction', t.direction,
    'status', t.status,
    'scheduled_at', t.scheduled_at,
    'origin_label', t.origin_label,
    'destination_label', t.destination_label,
    'meeting_point', (select label from meeting_points where id = t.meeting_point_id),
    'driver_first_name', (select first_name from users where id = t.driver_id),
    'i_am_driver', t.driver_id = auth.uid(),
    'driver_household', v_driver,
    'children', coalesce((
      select jsonb_agg(jsonb_build_object(
        'child_id', c.id,
        'first_name', case when v_driver or c.household_id in (select auth_household_ids())
                           then c.first_name end,
        'mine', c.household_id in (select auth_household_ids()),
        'booster', c.booster_seat,
        'custody', trip_child_custody(t.id, c.id)) order by c.created_at)
      from trip_children tc join children c on c.id = tc.child_id
      where tc.trip_id = t.id), '[]'::jsonb),
    'agreements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'request_id', rq.id,
        'version', p.version,
        'pickup_label', p.pickup_label,
        'pickup_at', p.pickup_at,
        'dropoff_label', p.dropoff_label,
        'receiver_name', p.receiver_name,
        'dropoff_mode', p.dropoff_mode,
        'child_id', rq.child_id,
        'booster', p.booster,
        'emergency', p.emergency,
        'note', p.note,
        'relay_label', p.relay_label,
        'relay_at', p.relay_at,
        'relay_adult', p.relay_adult))
      from trip_requests rq
      join lateral (
        select pp.* from trip_request_proposals pp
        where pp.request_id = rq.id and pp.rejected_at is null
          and (select count(*) from trip_request_approvals a where a.proposal_id = pp.id) >= 2
        order by pp.version desc limit 1) p on true
      where rq.trip_id = t.id and rq.status = 'accepte'
        and is_trip_request_participant(rq.id)), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'kind', e.kind,
        'child_id', e.child_id,
        'actor_first_name', u.first_name,
        'occurred_at', e.occurred_at,
        'eta', e.eta,
        'note', e.note,
        'corrects', e.corrects,
        'active', trip_event_active(e.id)) order by e.occurred_at, e.created_at)
      from trip_events e left join users u on u.id = e.actor_id
      where e.trip_id = t.id), '[]'::jsonb)
  ) into r;
  return r;
end
$function$;

CREATE OR REPLACE FUNCTION public.trip_child_custody(p_trip uuid, p_child uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((
    select case kind when 'prise_en_charge' then 'conducteur'
                     when 'remise_confirmee' then 'receveur'
                     when 'remise_declaree' then 'receveur' end
    from trip_events e
    where e.trip_id = p_trip and e.child_id = p_child
      and e.kind in ('prise_en_charge', 'remise_declaree', 'remise_confirmee')
      and trip_event_active(e.id)
    order by e.occurred_at desc, e.created_at desc, (e.kind <> 'prise_en_charge') desc
    limit 1), 'famille')
$function$;

CREATE OR REPLACE FUNCTION public.declare_trip_event_base(p_trip uuid, p_kind text, p_child uuid DEFAULT NULL::uuid, p_eta timestamp with time zone DEFAULT NULL::timestamp with time zone, p_note text DEFAULT NULL::text, p_corrects uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t trips%rowtype;
  v_driver_household boolean;
  v_child_household boolean;
  v_custody text;
  v_id uuid;
  m record;
  v_label text;
  v_prenom text;
  v_depot text;
  v_enfant_foyer uuid;
begin
  if not is_trip_participant(p_trip) then
    raise exception 'Vous ne participez pas à ce trajet.';
  end if;
  select * into t from trips where id = p_trip;
  if t.status = 'annule' and p_kind <> 'correction' then
    raise exception 'Ce trajet est annulé.';
  end if;

  v_driver_household := t.household_id in (select auth_household_ids());

  if p_kind in ('prise_en_charge', 'remise_declaree', 'remise_confirmee', 'arrivee_finale') then
    if p_child is null or not exists (
      select 1 from trip_children where trip_id = p_trip and child_id = p_child) then
      raise exception 'Choisissez un enfant à bord de ce trajet.';
    end if;
    v_child_household := exists (
      select 1 from children where id = p_child
        and household_id in (select auth_household_ids()));
    v_custody := trip_child_custody(p_trip, p_child);
    -- Même règle que 0028 : on ne déclare pas un transfert qui n'a pas
    -- encore pu avoir lieu.
    if now() < t.scheduled_at - interval '2 hours' then
      raise exception 'Trop tôt : une prise en charge ou une remise se déclare le jour du trajet, au plus tôt 2 h avant.';
    end if;
  end if;

  if p_kind = 'prise_en_charge' then
    if t.driver_id is distinct from auth.uid() and not v_child_household then
      raise exception 'La prise en charge est déclarée par le conducteur ou par la famille de l’enfant.';
    end if;
    if v_custody = 'conducteur' then
      raise exception 'Cet enfant est déjà pris en charge.';
    end if;
  elsif p_kind = 'remise_declaree' then
    if t.driver_id is distinct from auth.uid() then
      raise exception 'Seul le conducteur déclare la remise.';
    end if;
    if v_custody <> 'conducteur' then
      raise exception 'Déclarez d’abord la prise en charge de cet enfant.';
    end if;
  elsif p_kind = 'remise_confirmee' then
    if not v_child_household then
      raise exception 'Seule la famille de l’enfant confirme l’avoir reçu.';
    end if;
    -- 0053 : la confirmation devient facultative ; elle reste possible
    -- après le dépôt déclaré par le conducteur (accusé de réception).
    if v_custody = 'famille' then
      raise exception 'Aucune prise en charge en cours pour cet enfant.';
    end if;
  elsif p_kind = 'arrivee_finale' then
    if not v_child_household and not v_driver_household then
      raise exception 'L’arrivée est déclarée par un adulte du trajet.';
    end if;
  elsif p_kind = 'retard' then
    if t.driver_id is distinct from auth.uid() and not v_driver_household then
      raise exception 'Le retard est déclaré par le conducteur.';
    end if;
    if p_eta is null then
      raise exception 'Indiquez la nouvelle heure estimée.';
    end if;
  elsif p_kind in ('absence', 'incident') then
    if coalesce(trim(p_note), '') = '' then
      raise exception 'Décrivez la situation en quelques mots.';
    end if;
  elsif p_kind = 'correction' then
    if p_corrects is null or not exists (
      select 1 from trip_events where id = p_corrects and trip_id = p_trip) then
      raise exception 'Choisissez l’événement à corriger.';
    end if;
    if coalesce(trim(p_note), '') = '' then
      raise exception 'Expliquez la correction.';
    end if;
  end if;

  insert into trip_events (trip_id, child_id, kind, actor_id, eta, note, corrects)
  values (p_trip, p_child, p_kind, auth.uid(), p_eta,
          nullif(trim(coalesce(p_note, '')), ''), p_corrects)
  returning id into v_id;

  v_label := case p_kind
    when 'arrive_rdv' then 'Arrivée au rendez-vous'
    when 'prise_en_charge' then 'Prise en charge déclarée'
    when 'remise_declaree' then 'Enfant déposé'
    when 'remise_confirmee' then 'Remise confirmée'
    when 'arrivee_finale' then 'Arrivée finale déclarée'
    when 'retard' then 'Retard annoncé'
    when 'absence' then 'Absence signalée'
    when 'incident' then 'Incident signalé'
    else 'Correction du journal' end;
  select first_name into v_prenom from users where id = auth.uid();

  -- Lot 3 (étape 2) : la famille de l'enfant lit où il a été déposé et à
  -- quelle heure, d'après le dépôt convenu. Jamais de prénom d'enfant
  -- (0031) ; le détail ne va qu'à la famille de l'enfant.
  if p_kind = 'remise_declaree' then
    select c.household_id into v_enfant_foyer from children c where c.id = p_child;
    select case pr.dropoff_mode
             when 'adulte' then 'remis à ' || pr.receiver_name
             when 'seul' then 'déposé à ' || coalesce(nullif(pr.dropoff_label, ''), 'l’endroit convenu') || ' (il rentre seul)'
             else 'déposé à ' || coalesce(nullif(pr.dropoff_label, ''), 'l’endroit convenu') end
      into v_depot
      from trip_requests q
      join trip_request_proposals pr on pr.request_id = q.id and pr.rejected_at is null
     where q.trip_id = p_trip and q.child_id = p_child and q.status = 'accepte'
     order by pr.version desc limit 1;
  end if;

  for m in
    select distinct hm.user_id from household_members hm
    where hm.household_id in (select trip_participant_households(p_trip))
      and hm.user_id <> auth.uid()
  loop
    perform notify(m.user_id, 'evenement_trajet', p_trip, null,
      v_label,
      case when p_kind = 'remise_declaree' and v_depot is not null
             and m.user_id in (select hm2.user_id from household_members hm2
                                where hm2.household_id = v_enfant_foyer)
        then format('Votre enfant a été %s, %s.', v_depot,
                    to_char(now() at time zone 'Europe/Brussels', 'HH24:MI'))
      else format('%s, trajet %s du %s%s.',
        coalesce(v_prenom, 'Un adulte'),
        case when t.direction = 'aller' then 'aller' else 'retour' end,
        brussels_label(t.scheduled_at),
        case when p_kind = 'retard'
          then ' : nouvelle heure estimée ' || to_char(p_eta at time zone 'Europe/Brussels', 'HH24"h"MI') || ' (estimation, pas un engagement)'
          else '' end) end,
      format('evt:%s:%s', v_id, m.user_id));
  end loop;
  return v_id;
end
$function$;


revoke execute on function propose_trip_request_terms(uuid, text, timestamptz, text, text, text, text, text, text, timestamptz, text, text) from public, anon;
grant execute on function propose_trip_request_terms(uuid, text, timestamptz, text, text, text, text, text, text, timestamptz, text, text) to authenticated;
revoke execute on function trip_child_custody(uuid, uuid) from public, anon, authenticated;
revoke execute on function declare_trip_event_base(uuid, text, uuid, timestamptz, text, uuid) from public, anon, authenticated;
