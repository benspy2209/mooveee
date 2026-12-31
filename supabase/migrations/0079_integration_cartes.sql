-- 0079 (30/12/2026) : intégration des cartes du retour de Stéphane.
-- 1. needs_for_me_details : le rendez-vous de la carte côté conducteur est
--    celui CHOISI par la famille (need_rdv, 0076), plus le point du cercle
--    par défaut. Même signature, mêmes filtres, mêmes droits.
-- 2. trip_carte : points publics d'un trajet pour la petite carte de la
--    fiche (C2) et la vue Carte du calendrier (C5). Rendez-vous + lieu de
--    l'activité, jamais le départ du conducteur ni un domicile.
-- 3. hub_carte : le club et les points de rendez-vous d'un cercle (C3),
--    avec le NOMBRE de familles qui en ont fait leur point habituel,
--    seulement à partir de 2 (jamais de nom, jamais de rue).

create or replace function needs_for_me_details()
returns table (
  need_id uuid,
  rdv_lat double precision,
  rdv_lng double precision,
  activity_lat double precision,
  activity_lng double precision,
  return_requested boolean,
  trips_together int
)
language sql stable security definer set search_path = public as $$
  select n.id,
         coalesce((need_rdv(n.id)->>'lat')::numeric, mp.lat, act.lat)::double precision,
         coalesce((need_rdv(n.id)->>'lng')::numeric, mp.lng, act.lng)::double precision,
         act.lat::double precision,
         act.lng::double precision,
         exists (
           select 1 from trip_needs n2 join trips t2 on t2.id = n2.trip_id
            where n2.household_id = n.household_id
              and n2.id <> n.id
              and n2.status in ('recherche', 'trouve')
              and t2.activity_id is not distinct from t.activity_id
              and t2.direction <> t.direction
              and (t2.scheduled_at at time zone 'Europe/Brussels')::date
                  = (t.scheduled_at at time zone 'Europe/Brussels')::date),
         (select count(*)::int
            from trip_needs n3
            join trip_need_offers o3 on o3.id = n3.accepted_offer_id
           where n3.status = 'confirme'
             and ((n3.household_id = n.household_id and o3.driver_household_id = mine.household_id)
               or (n3.household_id = mine.household_id and o3.driver_household_id = n.household_id)))
    from trip_needs n
    join trips t on t.id = n.trip_id
    left join meeting_points mp on mp.id = t.meeting_point_id and mp.statut = 'valide'
    left join activities a on a.id = t.activity_id
    cross join lateral (
      select coalesce(case when t.direction = 'aller' then t.destination_lat else t.origin_lat end, pl.lat, pa.lat) as lat,
             coalesce(case when t.direction = 'aller' then t.destination_lng else t.origin_lng end, pl.lng, pa.lng) as lng
        from (select 1) x
        left join places pl on pl.id = case when t.direction = 'aller' then t.destination_place_id else t.origin_place_id end
                           and pl.visibility = 'public'
        left join places pa on pa.id = a.place_id and pa.visibility = 'public'
    ) act
    cross join lateral (
      select m.household_id from household_members m
       where m.user_id = auth.uid() order by m.joined_at limit 1
    ) mine
   where auth.uid() is not null
     and n.status in ('recherche', 'trouve')
     and t.scheduled_at > now()
     and t.status <> 'annule'
     and n.household_id <> mine.household_id
     and households_common_hub(n.household_id, mine.household_id) is not null
     and not households_blocked(n.household_id, mine.household_id)
$$;
revoke execute on function needs_for_me_details() from public, anon;
grant execute on function needs_for_me_details() to authenticated;

create or replace function trip_carte(p_trip uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  t trips%rowtype;
  v_rdv jsonb;
  v_act jsonb;
begin
  if not is_trip_participant(p_trip) then
    raise exception 'Vous ne participez pas à ce trajet.';
  end if;
  select * into t from trips where id = p_trip;
  -- Rendez-vous : même règle que la fiche (0076), déjà nommé et public.
  v_rdv := trip_fiche_extras(p_trip)->'rdv';
  if v_rdv is not null and (v_rdv->>'lat') is null then v_rdv := null; end if;
  -- Lieu de l'activité : côté arrivée à l'aller, côté départ au retour.
  select jsonb_build_object('label', p.label, 'lat', p.lat, 'lng', p.lng)
    into v_act
    from places p
   where p.visibility = 'public' and p.lat is not null
     and p.id = coalesce(
           case when t.direction = 'aller' then t.destination_place_id else t.origin_place_id end,
           (select a.place_id from activities a where a.id = t.activity_id))
   limit 1;
  if v_act is null then
    select jsonb_build_object('label', p.label, 'lat', p.lat, 'lng', p.lng)
      into v_act
      from activities a join places p on p.id = a.place_id
     where a.id = t.activity_id and p.visibility = 'public' and p.lat is not null;
  end if;
  return jsonb_build_object(
    'direction', t.direction,
    'scheduled_at', t.scheduled_at,
    'rdv', v_rdv,
    'activite', v_act
  );
end $$;
revoke execute on function trip_carte(uuid) from public, anon;
grant execute on function trip_carte(uuid) to authenticated;

create or replace function hub_carte(p_hub uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  h hubs%rowtype;
  v_points jsonb;
  v_habituels jsonb;
begin
  if auth.uid() is null or not exists (
       select 1 from hub_members hm
        where hm.hub_id = p_hub and hm.user_id = auth.uid() and hm.validated_at is not null) then
    raise exception 'Vous n''êtes pas membre de ce cercle.';
  end if;
  select * into h from hubs where id = p_hub;

  -- Familles validées du cercle (pour compter, jamais pour nommer).
  with familles as (
    select distinct m.household_id
      from hub_members hm join household_members m on m.user_id = hm.user_id
     where hm.hub_id = p_hub and hm.validated_at is not null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', mp.id, 'label', mp.label, 'lat', mp.lat, 'lng', mp.lng,
           'is_default', mp.is_default,
           'familles', case when c.n >= 2 then c.n end)
           order by mp.is_default desc, mp.created_at), '[]'::jsonb)
    into v_points
    from meeting_points mp
    cross join lateral (
      select count(*)::int as n from households hh
       where hh.id in (select household_id from familles)
         and mp.place_id is not null and hh.usual_place_id = mp.place_id
    ) c
   where mp.hub_id = p_hub and mp.statut = 'valide' and mp.lat is not null;

  -- Points habituels partagés par au moins 2 familles du cercle, hors
  -- points déjà validés : lieux publics de l'annuaire uniquement.
  with familles as (
    select distinct m.household_id
      from hub_members hm join household_members m on m.user_id = hm.user_id
     where hm.hub_id = p_hub and hm.validated_at is not null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'label', p.label, 'lat', p.lat, 'lng', p.lng, 'familles', x.n)
           order by x.n desc, p.label), '[]'::jsonb)
    into v_habituels
    from (
      select hh.usual_place_id as place_id, count(*)::int as n
        from households hh
       where hh.id in (select household_id from familles) and hh.usual_place_id is not null
       group by hh.usual_place_id
      having count(*) >= 2
    ) x
    join places p on p.id = x.place_id and p.visibility = 'public' and p.lat is not null
   where not exists (select 1 from meeting_points mp
                      where mp.hub_id = p_hub and mp.statut = 'valide' and mp.place_id = p.id);

  return jsonb_build_object(
    'club', case when h.place_lat is not null then
              jsonb_build_object('label', h.place_label, 'lat', h.place_lat, 'lng', h.place_lng) end,
    'points', v_points,
    'habituels', v_habituels
  );
end $$;
revoke execute on function hub_carte(uuid) from public, anon;
grant execute on function hub_carte(uuid) to authenticated;
