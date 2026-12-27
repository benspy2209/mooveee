-- 0064 — Lot 16 (étape 2) : cercle de proximité, élargissement par un
-- intermédiaire.
-- Décisions validées (dossier étape 2, points 13 à 15) :
-- - rayon personnel : 3 km par défaut, de 1 à 10 km par pas de 0,5 km ;
-- - un seul intermédiaire, membre d'un cercle commun, qui a invité l'une
--   des deux familles ou a été invité par elle. Calculé à chaque lecture :
--   s'il quitte le cercle, le lien tombe tout seul ;
-- - refus d'être proposé hors quartier, réciproque : qui refuse n'est pas
--   proposé et ne se voit rien proposer.
-- L'élargissement est toujours proposé, jamais automatique : la fonction
-- ne fait que lire, l'écran demande avant d'afficher, la demande de place
-- reste celle de d'habitude (le conducteur choisit).
-- Ce qui sort : prénom du conducteur, distance arrondie au km entre deux
-- zones déjà floutées (commune), prénom de l'intermédiaire et nom du
-- cercle commun. Jamais d'enfant, de note, de contact ni de domicile.
-- Aucune instruction destructive. Idempotente.

alter table users add column if not exists proximite_rayon_km numeric(3,1) not null default 3
  check (proximite_rayon_km between 1 and 10 and proximite_rayon_km * 2 = round(proximite_rayon_km * 2));
alter table users add column if not exists proximite_refus boolean not null default false;

create or replace function set_proximity_settings(p_rayon numeric, p_refus boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  if p_rayon is null or p_rayon < 1 or p_rayon > 10 or p_rayon * 2 <> round(p_rayon * 2) then
    raise exception 'Le rayon va de 1 à 10 km, par pas de 0,5 km';
  end if;
  update users set proximite_rayon_km = p_rayon, proximite_refus = coalesce(p_refus, false)
   where id = auth.uid();
end $$;
revoke execute on function set_proximity_settings(numeric, boolean) from public, anon;
grant execute on function set_proximity_settings(numeric, boolean) to authenticated;

-- Intermédiaire entre l'appelant et une autre personne : membre validé
-- d'un cercle commun avec l'appelant, et lié à l'autre personne par une
-- invitation (dans un sens ou dans l'autre) dans un cercle où les deux
-- sont encore membres. Aucun lien si l'autre partage déjà un cercle avec
-- l'appelant (ce n'est plus un élargissement) ou si l'un des deux refuse.
create or replace function proximity_intermediary(p_other uuid)
returns table (intermediary_id uuid, intermediary_first_name text, common_hub_name text, sens text)
language sql stable security definer set search_path = public as $$
  select i.id, i.first_name,
         (select h.name from hub_members a join hub_members b on b.hub_id = a.hub_id
            join hubs h on h.id = a.hub_id
           where a.user_id = auth.uid() and b.user_id = i.id
             and a.validated_at is not null and b.validated_at is not null
           order by h.name limit 1),
         case when exists (select 1 from hub_members x where x.user_id = p_other and x.invited_by = i.id
                             and x.validated_at is not null
                             and exists (select 1 from hub_members y where y.hub_id = x.hub_id and y.user_id = i.id and y.validated_at is not null))
              then 'a_invite' else 'invite_par' end
    from users i
   where i.id <> auth.uid() and i.id <> p_other
     and p_other <> auth.uid()
     and not (select coalesce(proximite_refus, false) from users where id = auth.uid())
     and not (select coalesce(proximite_refus, false) from users where id = p_other)
     -- l'autre ne partage aucun cercle avec moi
     and not exists (select 1 from hub_members a join hub_members b on b.hub_id = a.hub_id
                      where a.user_id = auth.uid() and b.user_id = p_other)
     -- ni mon foyer
     and not exists (select 1 from household_members hm
                      where hm.user_id = p_other and hm.household_id in (select auth_household_ids()))
     -- l'intermédiaire partage un cercle avec moi
     and exists (select 1 from hub_members a join hub_members b on b.hub_id = a.hub_id
                  where a.user_id = auth.uid() and b.user_id = i.id
                    and a.validated_at is not null and b.validated_at is not null)
     -- et il a invité l'autre, ou a été invité par lui, dans un cercle où les deux sont encore
     and exists (select 1 from hub_members x join hub_members y on y.hub_id = x.hub_id
                  where x.validated_at is not null and y.validated_at is not null
                    and ((x.user_id = p_other and y.user_id = i.id and x.invited_by = i.id)
                      or (x.user_id = i.id and y.user_id = p_other and x.invited_by = p_other)))
   order by i.first_name
   limit 1
$$;
revoke execute on function proximity_intermediary(uuid) from public, anon, authenticated;

create or replace function trip_open_via_intermediary(p_trip uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from trips t
     where t.id = p_trip and t.published_to_hub and t.status = 'couvert_ouvert'
       and t.driver_id is not null
       and t.household_id not in (select auth_household_ids())
       and exists (select 1 from proximity_intermediary(t.driver_id))
  )
$$;
revoke execute on function trip_open_via_intermediary(uuid) from public, anon;
grant execute on function trip_open_via_intermediary(uuid) to authenticated;

create or replace function trip_open_in_my_hubs(p_trip uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from trips t
    where t.id = p_trip
      and t.published_to_hub
      and t.status = 'couvert_ouvert'
      and (t.hub_id in (select auth_hub_ids())
           or t.hub_id in (select auth_linked_hub_ids()))
      and t.household_id not in (select auth_household_ids())
  ) or trip_open_via_intermediary(p_trip);
$$;

create or replace function proximity_widened_trips(p_trip uuid)
returns table (
  id uuid, direction trip_direction, status trip_status, scheduled_at timestamptz,
  origin_label text, destination_label text, meeting_point_id uuid,
  seats_available integer, driver_id uuid, driver_first_name text,
  children_count integer, distance_km integer, rayon_km numeric,
  intermediary_id uuid, intermediary_first_name text, common_hub_name text, sens text)
language plpgsql stable security definer set search_path = public as $$
declare
  b trips%rowtype;
  me users%rowtype;
  v_ecart integer := 30;
begin
  select * into b from trips where trips.id = p_trip;
  if not found or b.household_id not in (select auth_household_ids()) then
    raise exception 'Trajet introuvable';
  end if;
  select * into me from users where users.id = auth.uid();
  if me.zone_lat is null or me.proximite_refus then
    return;
  end if;
  select coalesce(a.ecart_max_min, 30) into v_ecart from activities a where a.id = b.activity_id;
  v_ecart := coalesce(v_ecart, 30);

  return query
  with c as (
    select t.*, d.first_name as d_first, d.zone_lat as d_lat, d.zone_lng as d_lng,
           round((6371 * 2 * asin(sqrt(
             power(sin(radians(d.zone_lat - me.zone_lat) / 2), 2) +
             cos(radians(me.zone_lat)) * cos(radians(d.zone_lat)) *
             power(sin(radians(d.zone_lng - me.zone_lng) / 2), 2))))::numeric)::integer as km
      from trips t join users d on d.id = t.driver_id
     where t.published_to_hub and t.status = 'couvert_ouvert' and t.seats_available > 0
       and t.direction = b.direction and t.id <> b.id
       and t.household_id not in (select auth_household_ids())
       and not trip_hidden_by_block(t.household_id)
       and d.zone_lat is not null
       and t.scheduled_at between b.scheduled_at - make_interval(mins => v_ecart)
                              and b.scheduled_at + make_interval(mins => v_ecart)
  )
  select c.id, c.direction, c.status, c.scheduled_at,
         case when c.origin_label = 'Domicile'
              then coalesce(mp.label, nullif(trim(c.departure_zone), ''), 'Départ à préciser')
              else c.origin_label end,
         case when c.destination_label = 'Domicile'
              then coalesce(mp.label, nullif(trim(c.departure_zone), ''), 'Arrivée à préciser')
              else c.destination_label end,
         c.meeting_point_id, c.seats_available::integer, c.driver_id, c.d_first,
         hub_trip_children_count(c.id)::integer, greatest(c.km, 1), me.proximite_rayon_km,
         p.intermediary_id, p.intermediary_first_name, p.common_hub_name, p.sens
    from c
    cross join lateral proximity_intermediary(c.driver_id) p
    left join meeting_points mp on mp.id = c.meeting_point_id
   where c.km <= least(me.proximite_rayon_km * 2, 20)
   order by c.km, abs(extract(epoch from c.scheduled_at - b.scheduled_at));
end $$;
revoke execute on function proximity_widened_trips(uuid) from public, anon;
grant execute on function proximity_widened_trips(uuid) to authenticated;

-- « Écrire à l'intermédiaire » : un mot privé, reçu en notification.
-- L'intermédiaire rassure, il ne garantit rien et n'est engagé à rien.
create or replace function write_to_intermediary(p_trip uuid, p_body text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_driver uuid;
  v_inter uuid;
  v_driver_name text;
  v_me text;
begin
  select t.driver_id into v_driver from trips t where t.id = p_trip;
  if v_driver is null or not trip_open_via_intermediary(p_trip) then
    raise exception 'Aucun intermédiaire pour ce trajet';
  end if;
  if p_body is null or length(trim(p_body)) < 1 or length(trim(p_body)) > 500 then
    raise exception 'Le message fait entre 1 et 500 caractères';
  end if;
  select intermediary_id into v_inter from proximity_intermediary(v_driver);
  select first_name into v_driver_name from users where id = v_driver;
  select first_name into v_me from users where id = auth.uid();
  perform notify(v_inter, 'message', null, null,
    coalesce(v_me, 'Une famille') || ' vous écrit au sujet de ' || coalesce(v_driver_name, 'une famille'),
    trim(p_body),
    'intermediaire:' || auth.uid() || ':' || p_trip || ':' || md5(trim(p_body)));
end $$;
revoke execute on function write_to_intermediary(uuid, text) from public, anon;
grant execute on function write_to_intermediary(uuid, text) to authenticated;
