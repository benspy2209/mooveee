-- 0063 — Lot 15 (étape 2) : cercle de chemin, version simple.
-- - Réglages : écart horaire de l'activité (30 min), temps en plus
--   acceptable pour l'enfant (15 min), détour accepté par le conducteur
--   (10 min).
-- - Deux cercles se relient par leurs responsables : l'un propose (par le
--   code du cercle), l'autre accepte. hub_relations existait gelé
--   (« prepared ») : « prepared » = proposé, « active » = relié.
-- - path_hub_candidates(trip) : trajets PUBLIÉS des cercles du foyer et
--   des cercles reliés, même sens, à l'heure près. Fonction qui choisit
--   ses colonnes : ni prénom d'enfant, ni note, ni contact ; coordonnées
--   de lieux publics seulement (jamais un domicile ; pour un départ
--   « Domicile », seulement le point de rendez-vous).
-- - trip_open_in_my_hubs couvre aussi les cercles reliés : la piste mène
--   à la demande de place habituelle, que le conducteur accepte ou non.
-- Aucune instruction destructive. Idempotente.

alter table activities add column if not exists ecart_max_min integer not null default 30
  check (ecart_max_min between 0 and 120);
alter table activities add column if not exists temps_en_plus_max_min integer not null default 15
  check (temps_en_plus_max_min between 0 and 60);
alter table users add column if not exists detour_max_min integer not null default 10
  check (detour_max_min between 0 and 45);

create or replace function auth_linked_hub_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select case when r.hub_a_id in (select auth_hub_ids()) then r.hub_b_id else r.hub_a_id end
    from hub_relations r
   where r.relation_type = 'chemin' and r.activation_status = 'active'
     and (r.hub_a_id in (select auth_hub_ids()) or r.hub_b_id in (select auth_hub_ids()))
$$;
revoke execute on function auth_linked_hub_ids() from public, anon;
grant execute on function auth_linked_hub_ids() to authenticated;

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
  );
$$;

create or replace function propose_hub_link(p_from uuid, p_join_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_to uuid;
  v_id uuid;
begin
  if p_from not in (select auth_hub_admin_ids()) then
    raise exception 'Seul un responsable du cercle peut le relier';
  end if;
  select id into v_to from hubs where upper(join_code) = upper(trim(p_join_code));
  if v_to is null or v_to = p_from then
    raise exception 'Code de cercle inconnu';
  end if;
  insert into hub_relations (hub_a_id, hub_b_id, relation_type, activation_status)
  values (p_from, v_to, 'chemin', 'prepared')
  on conflict (hub_a_id, hub_b_id, relation_type) do nothing
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function propose_hub_link(uuid, text) from public, anon;
grant execute on function propose_hub_link(uuid, text) to authenticated;

create or replace function accept_hub_link(p_relation uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update hub_relations set activation_status = 'active'
   where id = p_relation and relation_type = 'chemin'
     and activation_status = 'prepared'
     and hub_b_id in (select auth_hub_admin_ids());
  if not found then
    raise exception 'Relation introuvable';
  end if;
end $$;
revoke execute on function accept_hub_link(uuid) from public, anon;
grant execute on function accept_hub_link(uuid) to authenticated;

create or replace function hub_links_for_admin(p_hub uuid)
returns table (relation_id uuid, other_hub_name text, sens text, statut text)
language sql stable security definer set search_path = public as $$
  select r.id,
         (select name from hubs where id = case when r.hub_a_id = p_hub then r.hub_b_id else r.hub_a_id end),
         case when r.hub_a_id = p_hub then 'propose' else 'recu' end,
         r.activation_status
    from hub_relations r
   where r.relation_type = 'chemin'
     and (r.hub_a_id = p_hub or r.hub_b_id = p_hub)
     and p_hub in (select auth_hub_admin_ids())
$$;
revoke execute on function hub_links_for_admin(uuid) from public, anon;
grant execute on function hub_links_for_admin(uuid) to authenticated;

create or replace function path_hub_candidates(p_trip uuid)
returns table (
  id uuid, hub_id uuid, hub_name text, direction trip_direction, status trip_status,
  scheduled_at timestamptz, origin_label text, destination_label text,
  destination_place_id uuid, meeting_point_id uuid, seats_available integer,
  driver_id uuid, driver_first_name text, children_count integer, departure_zone text,
  offre_depart_lat numeric, offre_depart_lng numeric,
  offre_arrivee_lat numeric, offre_arrivee_lng numeric, detour_max_min integer,
  besoin_depart_lat numeric, besoin_depart_lng numeric,
  besoin_arrivee_lat numeric, besoin_arrivee_lng numeric,
  ecart_max_min integer, temps_en_plus_max_min integer)
language plpgsql stable security definer set search_path = public as $$
declare
  b trips%rowtype;
  v_dep_lat numeric; v_dep_lng numeric; v_arr_lat numeric; v_arr_lng numeric;
  v_ecart integer := 30; v_en_plus integer := 15;
begin
  select * into b from trips where trips.id = p_trip;
  if not found or b.household_id not in (select auth_household_ids()) then
    raise exception 'Trajet introuvable';
  end if;
  select a.ecart_max_min, a.temps_en_plus_max_min into v_ecart, v_en_plus
    from activities a where a.id = b.activity_id;
  v_ecart := coalesce(v_ecart, 30); v_en_plus := coalesce(v_en_plus, 15);
  -- Départ du besoin : lieu public, sinon zone du parent (jamais un domicile).
  if b.origin_label = 'Domicile' then
    select u.zone_lat, u.zone_lng into v_dep_lat, v_dep_lng from users u where u.id = auth.uid();
  else
    select coalesce(p.lat, b.origin_lat), coalesce(p.lng, b.origin_lng) into v_dep_lat, v_dep_lng
      from (select 1) x left join places p on p.id = b.origin_place_id;
  end if;
  if b.destination_label = 'Domicile' then
    select u.zone_lat, u.zone_lng into v_arr_lat, v_arr_lng from users u where u.id = auth.uid();
  else
    select coalesce(p.lat, b.destination_lat), coalesce(p.lng, b.destination_lng) into v_arr_lat, v_arr_lng
      from (select 1) x left join places p on p.id = b.destination_place_id;
  end if;

  return query
  select t.id, t.hub_id, h.name, t.direction, t.status, t.scheduled_at,
         case when t.origin_label = 'Domicile'
              then coalesce(mp.label, nullif(trim(t.departure_zone), ''), 'Départ à préciser')
              else t.origin_label end,
         case when t.destination_label = 'Domicile'
              then coalesce(mp.label, nullif(trim(t.departure_zone), ''), 'Arrivée à préciser')
              else t.destination_label end,
         t.destination_place_id, t.meeting_point_id, t.seats_available::integer, t.driver_id,
         hub_user_first_name(t.driver_id), hub_trip_children_count(t.id)::integer,
         nullif(trim(t.departure_zone), ''),
         case when t.origin_label = 'Domicile' then mp.lat else coalesce(po.lat, t.origin_lat, mp.lat) end,
         case when t.origin_label = 'Domicile' then mp.lng else coalesce(po.lng, t.origin_lng, mp.lng) end,
         case when t.destination_label = 'Domicile' then null else coalesce(pd.lat, t.destination_lat) end,
         case when t.destination_label = 'Domicile' then null else coalesce(pd.lng, t.destination_lng) end,
         coalesce((select u.detour_max_min from users u where u.id = t.driver_id), 10)::integer,
         v_dep_lat, v_dep_lng, v_arr_lat, v_arr_lng, v_ecart, v_en_plus
    from trips t
    join hubs h on h.id = t.hub_id
    left join meeting_points mp on mp.id = t.meeting_point_id
    left join places po on po.id = t.origin_place_id
    left join places pd on pd.id = t.destination_place_id
   where t.published_to_hub and t.status = 'couvert_ouvert'
     and t.seats_available > 0
     and t.direction = b.direction
     and t.id <> b.id
     and t.household_id not in (select auth_household_ids())
     and not trip_hidden_by_block(t.household_id)
     and (t.hub_id in (select auth_hub_ids()) or t.hub_id in (select auth_linked_hub_ids()))
     and t.scheduled_at between b.scheduled_at - make_interval(mins => v_ecart)
                            and b.scheduled_at + make_interval(mins => v_ecart)
   order by abs(extract(epoch from t.scheduled_at - b.scheduled_at));
end $$;
revoke execute on function path_hub_candidates(uuid) from public, anon;
grant execute on function path_hub_candidates(uuid) to authenticated;
