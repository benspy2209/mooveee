-- 0058 — Lot 8 (étape 2) : confiance. Et décision b du 26/12 (blocage).
--
-- Lot 8 :
-- - après la réservation, la famille voit la photo du conducteur et sa
--   voiture (modèle, couleur ; la plaque seulement si le conducteur
--   l'accepte). Rien de tout cela avant la réservation (décision g) ;
-- - mot de passe de famille facultatif : le parent le choisit, Mooveee le
--   montre au conducteur le jour J seulement, l'enfant le lui demande.
-- L'écran « Et si un accident arrivait ? » est un texte statique côté
-- application, en attente de validation par le juriste.
--
-- Décision b : bloquer une famille avec un trajet réservé annule la
-- réservation au moment du blocage (après confirmation côté écran).
-- L'autre famille reçoit seulement « Trajet annulé » : le blocage reste
-- invisible. Son besoin repart en recherche. Un enfant déjà à bord n'est
-- jamais concerné. Idempotente.

-- --- 1. Carte du conducteur ---------------------------------------------------
create table if not exists driver_profiles (
  user_id     uuid primary key references users(id) on delete cascade,
  car_model   text check (car_model is null or length(trim(car_model)) between 2 and 60),
  car_color   text check (car_color is null or length(trim(car_color)) between 2 and 30),
  plate       text check (plate is null or length(trim(plate)) between 2 and 15),
  share_plate boolean not null default false,
  photo_path  text,
  updated_at  timestamptz not null default now()
);
alter table driver_profiles enable row level security;
revoke all on driver_profiles from anon;
grant select, insert, update, delete on driver_profiles to authenticated;
drop policy if exists driver_profiles_self_select on driver_profiles;
create policy driver_profiles_self_select on driver_profiles for select
  using (user_id = auth.uid());
drop policy if exists driver_profiles_self_insert on driver_profiles;
create policy driver_profiles_self_insert on driver_profiles for insert
  with check (user_id = auth.uid());
drop policy if exists driver_profiles_self_update on driver_profiles;
create policy driver_profiles_self_update on driver_profiles for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists driver_profiles_self_delete on driver_profiles;
create policy driver_profiles_self_delete on driver_profiles for delete
  using (user_id = auth.uid());
-- Les autres familles lisent la carte par trip_day_sheet, après réservation.

-- --- 2. Mot de passe de famille ----------------------------------------------
create table if not exists household_passwords (
  household_id uuid primary key references households(id) on delete cascade,
  word         text not null check (length(trim(word)) between 2 and 40),
  updated_by   uuid references users(id) on delete set null,
  updated_at   timestamptz not null default now()
);
alter table household_passwords enable row level security;
revoke all on household_passwords from anon;
grant select, insert, update, delete on household_passwords to authenticated;
drop policy if exists household_passwords_select on household_passwords;
create policy household_passwords_select on household_passwords for select
  using (household_id in (select auth_household_ids()));
drop policy if exists household_passwords_insert on household_passwords;
create policy household_passwords_insert on household_passwords for insert
  with check (household_id in (select auth_household_ids()) and updated_by = auth.uid());
drop policy if exists household_passwords_update on household_passwords;
create policy household_passwords_update on household_passwords for update
  using (household_id in (select auth_household_ids()))
  with check (household_id in (select auth_household_ids()) and updated_by = auth.uid());
drop policy if exists household_passwords_delete on household_passwords;
create policy household_passwords_delete on household_passwords for delete
  using (household_id in (select auth_household_ids()));

-- --- 3. Photo du conducteur : bucket privé -----------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('driver-photos', 'driver-photos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Vrai seulement si l'appelant a, avec ce conducteur, un trajet réservé à
-- venir (ou d'hier). Un booléen : n'expose rien d'autre.
create or replace function driver_visible_to_me(p_driver uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_driver = auth.uid() or exists (
    select 1 from trips t join trip_requests rq on rq.trip_id = t.id
     where t.driver_id = p_driver and t.status <> 'annule'
       and t.scheduled_at > now() - interval '1 day'
       and rq.status = 'accepte'
       and rq.requester_household_id in (select auth_household_ids()))
$$;
revoke execute on function driver_visible_to_me(uuid) from public, anon;
grant execute on function driver_visible_to_me(uuid) to authenticated;

drop policy if exists driver_photos_select on storage.objects;
create policy driver_photos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'driver-photos'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and driver_visible_to_me(((storage.foldername(name))[1])::uuid)
  );
drop policy if exists driver_photos_insert on storage.objects;
create policy driver_photos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'driver-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists driver_photos_update on storage.objects;
create policy driver_photos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'driver-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'driver-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists driver_photos_delete on storage.objects;
create policy driver_photos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'driver-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- --- 4. Fiche du trajet : carte du conducteur et mot de passe ---------------
create or replace function trip_day_sheet_base(p_trip uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t trips%rowtype;
  v_driver boolean;
  v_reserve boolean;
  v_jour_j boolean;
  r jsonb;
begin
  if not is_trip_participant(p_trip) then
    raise exception 'Vous ne participez pas à ce trajet.';
  end if;
  select * into t from trips where id = p_trip;
  v_driver := t.household_id in (select auth_household_ids());
  -- Lot 8 : la carte du conducteur n'est visible qu'après la réservation.
  v_reserve := v_driver or exists (
    select 1 from trip_requests rq
     where rq.trip_id = t.id and rq.status = 'accepte'
       and rq.requester_household_id in (select auth_household_ids()));
  -- Le mot de passe de famille n'est montré au conducteur que le jour J.
  v_jour_j := (t.scheduled_at at time zone 'Europe/Brussels')::date
              = (now() at time zone 'Europe/Brussels')::date;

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
    'driver_card', case when v_reserve and t.driver_id is not null then (
      select jsonb_build_object(
        'car_model', dp.car_model,
        'car_color', dp.car_color,
        'plate', case when dp.share_plate then dp.plate end,
        'photo_path', dp.photo_path)
        from driver_profiles dp where dp.user_id = t.driver_id) end,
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
        'relay_adult', p.relay_adult,
        'family_password', case when v_driver and v_jour_j then (
          select hp.word from household_passwords hp
           where hp.household_id = rq.requester_household_id) end))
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
$function$

;
revoke execute on function trip_day_sheet_base(uuid) from public, anon, authenticated;

-- --- 5. Décision b : bloquer annule le trajet réservé ------------------------
-- Réservations à venir entre mon foyer et l'autre famille d'une demande,
-- dans les deux sens, hors enfant déjà à bord.
create or replace function block_reserved_requests(p_me uuid, p_other uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select rq.id from trip_requests rq join trips t on t.id = rq.trip_id
   where rq.status = 'accepte' and t.status <> 'annule' and t.scheduled_at > now()
     and ((t.household_id = p_me and rq.requester_household_id = p_other)
       or (t.household_id = p_other and rq.requester_household_id = p_me))
     and not exists (select 1 from trip_events e
                      where e.trip_id = t.id and e.child_id = rq.child_id
                        and e.kind = 'prise_en_charge' and trip_event_active(e.id))
$$;
revoke execute on function block_reserved_requests(uuid, uuid) from public, anon, authenticated;

create or replace function reserved_trips_with_counterpart(p_request uuid)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from block_reserved_requests(
    my_household_for_request(p_request), request_counterpart_household(p_request))
$$;
revoke execute on function reserved_trips_with_counterpart(uuid) from public, anon;
grant execute on function reserved_trips_with_counterpart(uuid) to authenticated;

create or replace function block_household_from_request(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := my_household_for_request(p_request);
  v_other uuid := request_counterpart_household(p_request);
  r record;
  m record;
begin
  if v_me is null or v_other is null then
    raise exception 'Demande introuvable.';
  end if;

  -- Décision b : chaque réservation à venir entre les deux familles est
  -- annulée, places rendues. L'autre famille lit « Trajet annulé », sans
  -- mention du blocage.
  for r in
    select rq.id, rq.trip_id, rq.child_id, t.household_id as driver_household,
           t.direction, t.scheduled_at
      from trip_requests rq join trips t on t.id = rq.trip_id
     where rq.id in (select block_reserved_requests(v_me, v_other))
     for update of rq, t
  loop
    update trip_requests set status = 'annule', responded_at = now() where id = r.id;
    delete from trip_children where trip_id = r.trip_id and child_id = r.child_id;
    update trips
       set seats_available = coalesce(seats_available, 0) + 1,
           status = case when status = 'couvert' and published_to_hub
                         then 'couvert_ouvert'::trip_status else status end,
           updated_at = now()
     where id = r.trip_id;
    -- Le trigger de demande a pu écrire « Demande retirée » : on le remplace.
    delete from notifications
     where request_id = r.id and kind = 'demande_annulee';
    for m in select user_id from household_members where household_id = v_other loop
      perform notify(m.user_id, 'trajet_annule', r.trip_id, r.id,
        'Trajet annulé',
        format('Le trajet %s du %s est annulé. %s',
          case when r.direction = 'aller' then 'aller' else 'retour' end,
          brussels_label(r.scheduled_at),
          case when r.driver_household = v_other
            then 'Votre place offerte est à nouveau libre.'
            else 'Votre besoin reste ouvert : cherchez une autre place.' end),
        format('bloc_annule:%s:%s', r.id, m.user_id));
    end loop;
  end loop;

  insert into family_blocks (blocker_household, blocked_household, created_by)
  values (v_me, v_other, auth.uid())
  on conflict do nothing;
  -- Bloquer retire aussi un éventuel lien.
  delete from family_links
   where household_a = least(v_me, v_other) and household_b = greatest(v_me, v_other);
end $$;
revoke execute on function block_household_from_request(uuid) from public, anon;
grant execute on function block_household_from_request(uuid) to authenticated;
