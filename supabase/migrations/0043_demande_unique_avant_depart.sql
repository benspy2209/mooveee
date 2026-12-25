-- 0043 — Document unique de Stéphane (23/12), étape 1, bug A4
--
-- Une famille pouvait redemander une place déjà réservée, et l'échéance
-- d'une demande pouvait tomber après l'heure de départ (plancher
-- now() + 30 min). Désormais :
-- - une seule demande active par enfant et par trajet : en attente, en
--   discussion OU réservée ;
-- - aucune demande sur un trajet déjà parti ;
-- - l'échéance ne dépasse jamais l'heure de départ, ni à la demande ni à
--   l'ouverture de la discussion.
-- Les refus sont levés dans le trigger : le parent lit une phrase en
-- français, jamais « duplicate key ».
--
-- Idempotente.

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
  -- 48 h pour répondre, au plus tard 2 h avant le trajet, au moins 30 min,
  -- et jamais après le départ.
  new.expires_at := least(
    greatest(
      least(now() + make_interval(hours => v_hours), v_trip - interval '2 hours'),
      now() + interval '30 minutes'),
    v_trip);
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
  update trip_requests
     set status = 'en_discussion', responded_at = now(),
         expires_at = least(greatest(v_trip - interval '2 hours', now() + interval '30 minutes'), v_trip)
   where id = p_request;
end
$$;

-- Les doublons déjà créés (demande ouverte alors qu'une place est
-- réservée pour le même enfant) sont annulés avant de poser l'index.
update trip_requests r set status = 'annule', responded_at = now()
 where r.status in ('en_attente', 'en_discussion')
   and exists (select 1 from trip_requests a
                where a.trip_id = r.trip_id and a.child_id = r.child_id
                  and a.status = 'accepte');

-- Garde-fou en base : jamais deux demandes actives (y compris réservée)
-- pour le même enfant sur le même trajet.
create unique index if not exists trip_requests_active_unique
  on trip_requests (trip_id, child_id)
  where status in ('en_attente', 'en_discussion', 'accepte');

-- Les échéances déjà posées après le départ sont ramenées au départ.
update trip_requests r set expires_at = t.scheduled_at
  from trips t
 where t.id = r.trip_id and r.status in ('en_attente', 'en_discussion')
   and r.expires_at > t.scheduled_at;
