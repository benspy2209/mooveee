-- 0035 — Le jour du trajet (planches 38 à 52, guide branche D)
--
-- Un journal d'événements par trajet, en AJOUT SEUL : arrivée au
-- rendez-vous, prise en charge, remise déclarée, remise confirmée par
-- l'adulte qui reçoit, arrivée finale, retard avec heure estimée,
-- absence, incident, correction. Une correction ne modifie jamais un
-- événement : elle s'ajoute et le désigne (planche 52).
--
-- Règles tenues :
-- - l'application ne vérifie pas physiquement l'enfant : chaque
--   événement est attribué à la personne qui le déclare (planche 41) ;
-- - arrivée au rendez-vous ≠ prise en charge ; remise ≠ arrivée finale
--   (planches 39, 45, 47) ;
-- - l'adulte responsable se déduit des événements, jamais d'un champ
--   modifiable ; une absence ne transfère jamais la responsabilité (40) ;
-- - un trajet ne s'annule plus quand un enfant est à bord sans remise
--   confirmée (planche 50) ;
-- - aucune position GPS : interdit n° 6.
--
-- Idempotente.

create table if not exists trip_events (
  id          uuid primary key default gen_random_uuid(),
  trip_id     uuid not null references trips(id) on delete cascade,
  child_id    uuid references children(id) on delete cascade,
  kind        text not null check (kind in (
                'arrive_rdv', 'prise_en_charge', 'remise_declaree',
                'remise_confirmee', 'arrivee_finale', 'retard', 'absence',
                'incident', 'correction')),
  actor_id    uuid not null references users(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  eta         timestamptz,
  note        text check (note is null or length(note) <= 500),
  corrects    uuid references trip_events(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists trip_events_trip_idx on trip_events (trip_id, occurred_at);

alter table trip_events enable row level security;

-- --- Participants d'un trajet : foyer conducteur + foyers des enfants à bord
create or replace function trip_participant_households(p_trip uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select household_id from trips where id = p_trip
  union
  select c.household_id from trip_children tc
  join children c on c.id = tc.child_id
  where tc.trip_id = p_trip
$$;

create or replace function is_trip_participant(p_trip uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from trip_participant_households(p_trip) h
    where h in (select auth_household_ids()))
$$;

drop policy if exists trip_events_participant_select on trip_events;
create policy trip_events_participant_select on trip_events for select
  using (is_trip_participant(trip_id));
-- Aucune écriture client : déclaration par declare_trip_event, jamais de
-- modification ni de suppression.

grant select on trip_events to authenticated;
grant all on trip_events to service_role;
revoke all on trip_events from anon;

-- Un événement est « en vigueur » s'il n'a pas été corrigé.
create or replace function trip_event_active(p_event uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from trip_events where corrects = p_event)
$$;

-- --- Adulte responsable d'un enfant sur un trajet --------------------------
-- 'famille' avant toute prise en charge, 'conducteur' après une prise en
-- charge, 'receveur' après une remise confirmée.
create or replace function trip_child_custody(p_trip uuid, p_child uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((
    select case kind when 'prise_en_charge' then 'conducteur'
                     when 'remise_confirmee' then 'receveur' end
    from trip_events e
    where e.trip_id = p_trip and e.child_id = p_child
      and e.kind in ('prise_en_charge', 'remise_confirmee')
      and trip_event_active(e.id)
    order by e.occurred_at desc, e.created_at desc
    limit 1), 'famille')
$$;

-- --- Déclaration d'un événement ------------------------------------------------
create or replace function declare_trip_event(
  p_trip uuid, p_kind text, p_child uuid default null,
  p_eta timestamptz default null, p_note text default null,
  p_corrects uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  t trips%rowtype;
  v_driver_household boolean;
  v_child_household boolean;
  v_custody text;
  v_id uuid;
  m record;
  v_label text;
  v_prenom text;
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
    if v_custody <> 'conducteur' then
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
    when 'remise_declaree' then 'Remise déclarée : à confirmer'
    when 'remise_confirmee' then 'Remise confirmée'
    when 'arrivee_finale' then 'Arrivée finale déclarée'
    when 'retard' then 'Retard annoncé'
    when 'absence' then 'Absence signalée'
    when 'incident' then 'Incident signalé'
    else 'Correction du journal' end;
  select first_name into v_prenom from users where id = auth.uid();

  for m in
    select distinct hm.user_id from household_members hm
    where hm.household_id in (select trip_participant_households(p_trip))
      and hm.user_id <> auth.uid()
  loop
    perform notify(m.user_id, 'evenement_trajet', p_trip, null,
      v_label,
      format('%s, trajet %s du %s%s.',
        coalesce(v_prenom, 'Un adulte'),
        case when t.direction = 'aller' then 'aller' else 'retour' end,
        brussels_label(t.scheduled_at),
        case when p_kind = 'retard'
          then ' : nouvelle heure estimée ' || to_char(p_eta at time zone 'Europe/Brussels', 'HH24"h"MI') || ' (estimation, pas un engagement)'
          else '' end),
      format('evt:%s:%s', v_id, m.user_id));
  end loop;
  return v_id;
end
$$;

-- --- Garde-fou : pas d'annulation avec un enfant à bord (planche 50) ----------
create or replace function trips_guard_cancel_onboard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'annule' and old.status is distinct from 'annule'
     and exists (
       select 1 from trip_children tc
       where tc.trip_id = new.id
         and trip_child_custody(new.id, tc.child_id) = 'conducteur') then
    raise exception 'Un enfant est à bord : le trajet ne peut pas être annulé. Appelez sa famille et convenez d’un lieu sûr ; le trajet se clôt à la remise confirmée.';
  end if;
  return new;
end
$$;

drop trigger if exists trg_trips_guard_cancel_onboard on trips;
create trigger trg_trips_guard_cancel_onboard
  before update of status on trips
  for each row execute function trips_guard_cancel_onboard();

-- --- Fiche du jour (planche 38) -------------------------------------------------
-- Une seule lecture, filtrée selon qui la demande :
-- - prénoms des enfants : leur famille, et le foyer conducteur (règle
--   existante : prénoms réservés au conducteur) ;
-- - récapitulatif réservé et canal d'urgence : seulement pour les
--   demandes auxquelles l'appelant participe ;
-- - jamais de coordonnée, jamais de domicile.
create or replace function trip_day_sheet(p_trip uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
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
        'booster', p.booster,
        'emergency', p.emergency,
        'note', p.note))
      from trip_requests rq
      join lateral (
        select pp.* from trip_request_proposals pp
        where pp.request_id = rq.id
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
$$;

-- --- Notifications : nouveau type ------------------------------------------
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'demande_recue', 'demande_acceptee', 'demande_refusee', 'demande_annulee',
  'trajet_annule', 'trajet_bientot', 'discussion_ouverte', 'proposition',
  'message', 'demande_expiree', 'evenement_trajet'));

-- --- Droits d'exécution -------------------------------------------------------
revoke execute on function trip_participant_households(uuid) from public, anon, authenticated;
revoke execute on function trip_event_active(uuid) from public, anon, authenticated;
revoke execute on function trips_guard_cancel_onboard() from public, anon, authenticated;
revoke execute on function trip_child_custody(uuid, uuid) from public, anon, authenticated;
revoke execute on function is_trip_participant(uuid) from public, anon;
grant execute on function is_trip_participant(uuid) to authenticated;
revoke execute on function declare_trip_event(uuid, text, uuid, timestamptz, text, uuid) from public, anon;
grant execute on function declare_trip_event(uuid, text, uuid, timestamptz, text, uuid) to authenticated;
revoke execute on function trip_day_sheet(uuid) from public, anon;
grant execute on function trip_day_sheet(uuid) to authenticated;
