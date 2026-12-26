-- 0049 — Dossier étape 2 de Stéphane (25/12), « Améliorations issues des
-- tests de l'étape 1 », la partie qui se règle en base.
--
-- 1. Blocage : un message écrit par la famille bloquée (ou à elle) ne
--    déclenche plus de notification « Nouveau message ».
-- 2. Notification de modification : elle dit ce qui change (« Stéphane a
--    changé l'heure du trajet de lundi : 12h05 au lieu de 11h35 »), plus
--    « une modification (version 2) attend votre accord ».
-- 3. Échéance de réponse : jamais égale à l'heure du trajet. Au plus tard
--    3 h avant le départ ; si le départ est trop proche pour ça, la
--    moitié du temps qui reste.
-- 4. Supprimer une activité ne touche jamais un trajet terminé (remise ou
--    arrivée déclarée pour chaque enfant, ou arrivée finale), même si son
--    heure n'est pas encore passée : ni annulation, ni Mooves défaits.
-- 5. « Annoncer un retard » : comme les autres déclarations, seulement le
--    jour du trajet.
--
-- Idempotente.

-- --- 1. Blocage et notification de message ------------------------------
create or replace function notify_request_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  req trip_requests%rowtype;
  v_driver uuid;
  m record;
begin
  if new.trip_request_id is null then return new; end if;
  select * into req from trip_requests where id = new.trip_request_id;
  v_driver := trip_request_driver_household(req.id);
  if households_blocked(req.requester_household_id, v_driver) then
    return new;
  end if;
  for m in select hm.user_id from household_members hm
           where hm.household_id in (req.requester_household_id, v_driver)
             and hm.household_id not in (
               select household_id from household_members where user_id = new.author_id) loop
    perform notify(m.user_id, 'message', req.trip_id, req.id,
      'Nouveau message',
      'Une famille vous a écrit à propos d’un trajet.',
      format('msg:%s:%s:%s', req.id, m.user_id, to_char(date_trunc('hour', now()), 'YYYYMMDDHH24')));
  end loop;
  return new;
end
$$;

revoke execute on function notify_request_message() from public, anon, authenticated;

-- --- 2. Une notification de modification qui dit ce qui change -----------
create or replace function heure_bxl(ts timestamptz)
returns text language sql immutable as $$
  select to_char(ts at time zone 'Europe/Brussels', 'HH24"h"MI')
$$;

revoke execute on function heure_bxl(timestamptz) from public, anon, authenticated;

create or replace function jour_bxl(ts timestamptz)
returns text language sql immutable as $$
  select (array['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'])
           [extract(isodow from ts at time zone 'Europe/Brussels')::int]
    || ' ' || extract(day from ts at time zone 'Europe/Brussels')::int
$$;

revoke execute on function jour_bxl(timestamptz) from public, anon, authenticated;

create or replace function propose_trip_request_terms(
  p_request uuid, p_pickup_label text, p_pickup_at timestamptz,
  p_dropoff_label text, p_receiver_name text, p_booster text,
  p_emergency text, p_note text default null,
  p_relay_label text default null, p_relay_at timestamptz default null,
  p_relay_adult text default null)
returns uuid language plpgsql security definer set search_path = public as $$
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
    emergency, note, relay_label, relay_at, relay_adult)
  values (p_request, v_version, auth.uid(), trim(p_pickup_label), p_pickup_at,
    trim(p_dropoff_label), trim(p_receiver_name), p_booster, trim(p_emergency),
    nullif(trim(coalesce(p_note, '')), ''),
    nullif(trim(coalesce(p_relay_label, '')), ''), p_relay_at,
    nullif(trim(coalesce(p_relay_adult, '')), ''))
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
$$;

revoke execute on function propose_trip_request_terms(uuid, text, timestamptz, text, text, text, text, text, text, timestamptz, text) from public, anon;
grant execute on function propose_trip_request_terms(uuid, text, timestamptz, text, text, text, text, text, text, timestamptz, text) to authenticated;

-- --- 1 bis. La page d'une demande sait si mon foyer a bloqué l'autre ----
-- Vrai seulement si c'est MON foyer qui bloque : le foyer bloqué n'en sait
-- jamais rien (décision du 24/12).
create or replace function request_counterpart_blocked_by_me(p_request uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select is_trip_request_participant(p_request)
     and exists (select 1 from family_blocks b
                  where b.blocker_household = my_household_for_request(p_request)
                    and b.blocked_household = request_counterpart_household(p_request))
$$;

revoke execute on function request_counterpart_blocked_by_me(uuid) from public, anon;
grant execute on function request_counterpart_blocked_by_me(uuid) to authenticated;

-- --- 3. Échéance qui laisse le temps de s'organiser -----------------------
-- Au plus tard 3 h avant le départ ; si le départ est trop proche (moins
-- de 3 h 15), la moitié du temps restant. Jamais l'heure du départ.
create or replace function trip_request_deadline(p_trip timestamptz, p_max timestamptz)
returns timestamptz language sql stable as $$
  select case
    when p_trip - interval '3 hours' > now() + interval '15 minutes'
      then least(p_max, p_trip - interval '3 hours')
    else now() + (p_trip - now()) / 2 end
$$;

revoke execute on function trip_request_deadline(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function trip_request_set_expiry()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_hours int;
  v_trip  timestamptz;
begin
  select scheduled_at into v_trip from trips where id = new.trip_id;
  if v_trip is null or v_trip <= now() then
    raise exception 'Ce trajet est déjà parti : il n’est plus possible d’y demander une place.';
  end if;
  if exists (select 1 from trip_requests r
              where r.trip_id = new.trip_id and r.child_id = new.child_id
                and r.status = 'accepte') then
    raise exception 'Une place est déjà réservée pour cet enfant sur ce trajet.';
  end if;
  if exists (select 1 from trip_requests r
              where r.trip_id = new.trip_id and r.child_id = new.child_id
                and r.status in ('en_attente', 'en_discussion')) then
    raise exception 'Votre demande pour cet enfant est déjà envoyée : elle attend une réponse.';
  end if;

  select coalesce((select value::text::int from app_settings
                   where key = 'trip_request_expiry_hours'), 48)
    into v_hours;
  new.expires_at := trip_request_deadline(v_trip, now() + make_interval(hours => v_hours));
  return new;
end
$$;

revoke execute on function trip_request_set_expiry() from public, anon, authenticated;

create or replace function open_trip_request_discussion(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  req trip_requests%rowtype;
  v_trip timestamptz;
begin
  if trip_request_driver_household(p_request) not in (select auth_household_ids()) then
    raise exception 'Seul le foyer conducteur peut ouvrir la discussion.';
  end if;
  select * into req from trip_requests where id = p_request for update;
  if req.status <> 'en_attente' then
    raise exception 'Cette demande a déjà reçu une réponse.';
  end if;
  if req.expires_at < now() then
    raise exception 'Cette demande a expiré.';
  end if;
  select scheduled_at into v_trip from trips where id = req.trip_id;
  if v_trip <= now() then
    raise exception 'Ce trajet est déjà parti.';
  end if;
  -- La discussion a jusqu'à 3 h avant le départ ; l'échéance n'est
  -- jamais avancée (une seule échéance partout, 0047).
  update trip_requests
     set status = 'en_discussion', responded_at = now(),
         expires_at = greatest(req.expires_at, trip_request_deadline(v_trip, v_trip))
   where id = p_request;
end
$$;

revoke execute on function open_trip_request_discussion(uuid) from public, anon;
grant execute on function open_trip_request_discussion(uuid) to authenticated;

-- Les échéances ouvertes égales à l'heure du départ sont recalculées.
update trip_requests r set expires_at = trip_request_deadline(t.scheduled_at, r.expires_at)
  from trips t
 where t.id = r.trip_id and r.status in ('en_attente', 'en_discussion')
   and t.scheduled_at > now()
   and r.expires_at >= t.scheduled_at - interval '3 hours';

-- --- 4. Un trajet terminé n'est jamais défait -----------------------------
create or replace function trip_is_finished(p_trip uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from trip_events e where e.trip_id = p_trip and e.kind = 'arrivee_finale')
      or (exists (select 1 from trip_children tc where tc.trip_id = p_trip)
          and not exists (
            select 1 from trip_children tc where tc.trip_id = p_trip
               and not exists (select 1 from trip_events e
                                where e.trip_id = p_trip and e.child_id = tc.child_id
                                  and e.kind in ('remise_declaree', 'remise_confirmee', 'arrivee_finale'))))
$$;

revoke execute on function trip_is_finished(uuid) from public, anon, authenticated;

create or replace function delete_activity(p_activity uuid, p_dry_run boolean default false)
returns table (retires integer, annules integer)
language plpgsql security definer set search_path = public as $$
declare
  a activities%rowtype;
  v_retires integer;
  v_annules integer;
begin
  select * into a from activities where id = p_activity;
  if not found or a.household_id not in (select auth_household_ids()) then
    raise exception 'Activité introuvable.';
  end if;

  -- Trajets concernés : à venir, non annulés, pas encore terminés.
  create temp table if not exists _a_traiter (id uuid, concernee boolean) on commit drop;
  delete from _a_traiter where true;
  insert into _a_traiter
  select t.id, exists (select 1 from trip_requests q where q.trip_id = t.id
                        and q.status in ('en_attente', 'en_discussion', 'accepte'))
    from trips t
   where t.activity_id = p_activity and t.scheduled_at > now()
     and t.status <> 'annule' and not trip_is_finished(t.id);

  select count(*) filter (where not concernee), count(*) filter (where concernee)
    into v_retires, v_annules from _a_traiter;

  if p_dry_run then
    return query select v_retires, v_annules;
    return;
  end if;

  delete from trips where id in (select id from _a_traiter where not concernee);

  -- L'annulation prévient les familles concernées (trigger de 0031).
  update trips set status = 'annule', published_to_hub = false, updated_at = now()
   where id in (select id from _a_traiter where concernee);

  -- Le reste (passé, terminé, déjà annulé) reste dans l'historique,
  -- détaché de l'activité, sans rien défaire.
  update trips set published_to_hub = false
   where activity_id = p_activity and published_to_hub;

  delete from activities where id = p_activity;
  return query select v_retires, v_annules;
end
$$;

revoke execute on function delete_activity(uuid, boolean) from public, anon;
grant execute on function delete_activity(uuid, boolean) to authenticated;

-- --- 5. Pas de retard annoncé avant le jour du trajet --------------------
create or replace function declare_trip_event(
  p_trip uuid, p_kind text, p_child uuid default null,
  p_eta timestamptz default null, p_note text default null,
  p_corrects uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_at timestamptz;
begin
  if p_kind in ('arrive_rdv', 'prise_en_charge', 'remise_declaree',
                'remise_confirmee', 'arrivee_finale', 'retard') then
    select scheduled_at into v_at from trips where id = p_trip;
    if v_at is not null
       and (now() at time zone 'Europe/Brussels')::date
           < (v_at at time zone 'Europe/Brussels')::date then
      raise exception 'Ce trajet a lieu un autre jour : vous pourrez le déclarer le jour même.';
    end if;
  end if;
  return declare_trip_event_base(p_trip, p_kind, p_child, p_eta, p_note, p_corrects);
end $$;

revoke execute on function declare_trip_event(uuid, text, uuid, timestamptz, text, uuid) from public, anon;
grant execute on function declare_trip_event(uuid, text, uuid, timestamptz, text, uuid) to authenticated;
