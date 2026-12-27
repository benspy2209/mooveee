-- Test 0063 : cercle de chemin. Un trajet du cercle Hockey n'est une
-- piste pour une famille du Tennis qu'une fois les deux cercles reliés
-- par leurs responsables. Erreurs attendues : 1 (un non-responsable ne
-- peut pas relier).
begin;
select id as u1 from auth.users where email = 'demo01@mooveee.test' \gset
select id as u2 from auth.users where email = 'demo02@mooveee.test' \gset
select id as u3 from auth.users where email = 'demo03@mooveee.test' \gset
select id as u11 from auth.users where email = 'demo11@mooveee.test' \gset
select id as u12 from auth.users where email = 'demo12@mooveee.test' \gset
select household_id as h2 from household_members where user_id = :'u2' limit 1 \gset
select household_id as h12 from household_members where user_id = :'u12' limit 1 \gset
select id as tennis from hubs where join_code = 'DEMOTENNIS' \gset
select id as hockey from hubs where join_code = 'DEMOHOCKEY' \gset
select t.id as besoin, t.scheduled_at as quand, t.direction as sens from trips t
 where t.household_id = :'h2' and t.driver_id is null and t.status <> 'annule'
   and t.scheduled_at > now() + interval '1 day' order by t.scheduled_at limit 1 \gset

insert into trips (household_id, hub_id, direction, status, driver_id, scheduled_at,
                   origin_label, destination_label, destination_lat, destination_lng,
                   seats_total, seats_available, published_to_hub, departure_zone)
values (:'h12', :'hockey', :'sens', 'couvert_ouvert', :'u12', :'quand'::timestamptz + interval '10 minutes',
        'Domicile', 'Hall omnisports de Waterloo', 50.716, 4.398, 2, 2, true, 'Rhode-Saint-Genèse')
returning id as offre \gset

select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
\echo 'Attendu : 0 (cercles non reliés)'
select count(*) from path_hub_candidates(:'besoin') where id = :'offre';
reset role;

select set_config('request.jwt.claims', json_build_object('sub', :'u3', 'role', 'authenticated')::text, true);
set local role authenticated;
savepoint a;
\echo 'Attendu : erreur, demo03 n''est pas responsable'
select propose_hub_link(:'tennis', 'DEMOHOCKEY');
rollback to savepoint a;
reset role;

select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
select propose_hub_link(:'tennis', 'demohockey') as relation \gset
reset role;
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
\echo 'Attendu : 0 (proposé, pas encore accepté)'
select count(*) from path_hub_candidates(:'besoin') where id = :'offre';
reset role;

select set_config('request.jwt.claims', json_build_object('sub', :'u11', 'role', 'authenticated')::text, true);
set local role authenticated;
select accept_hub_link(:'relation');
reset role;

select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
\echo 'Attendu : 1 piste, cercle Hockey, départ domicile sans coordonnées, aucune colonne d''enfant'
select hub_name, offre_depart_lat is null as depart_cache, offre_arrivee_lat, ecart_max_min, detour_max_min
  from path_hub_candidates(:'besoin') where id = :'offre';
\echo 'Attendu : t (la demande de place habituelle est possible)'
select trip_open_in_my_hubs(:'offre');
rollback;
