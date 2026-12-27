-- Test 0057 : notifications à deux niveaux. En « L'essentiel », un trajet
-- sans incident produit deux notifications pour la famille (réservé,
-- déposé). Erreurs attendues : 1 (niveau inconnu). Tout est annulé.
begin;
select u.id as u1, m.household_id as h1 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo01@mooveee.test' \gset
select u.id as u2, m.household_id as h2 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo02@mooveee.test' \gset
select 'aae623d3-88fc-42e8-964a-b0125e54309d' as hub \gset
select id as enfant2 from children where household_id = :'h2' limit 1 \gset
update users set niveau_notifications = 'essentiel' where id = :'u2';

\echo 'Attendu : ERREUR, niveau inconnu'
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
savepoint s1;
select changer_niveau_notifications('bavard');
rollback to s1;
reset role;

-- Trajet A : réservé puis vécu sans incident, en « L'essentiel ».
insert into trips (id, household_id, hub_id, direction, scheduled_at, status, driver_id, published_to_hub, seats_available, origin_label, destination_label, departure_zone)
values ('00000000-0000-0000-0000-000000005701', :'h1', :'hub', 'aller', now() + interval '30 minutes', 'couvert_ouvert', :'u1', true, 2, 'Domicile', 'Tennis', 'Rhode-Saint-Genèse');
insert into trip_requests (id, trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000005711', '00000000-0000-0000-0000-000000005701', :'u2', :'h2', :'enfant2', 'en_discussion');
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
select propose_trip_request_terms('00000000-0000-0000-0000-000000005711', 'Parking du club', now() + interval '30 minutes', 'Club', '', 'non_requis', '0470', null, null, null, null, 'lieu') is not null as proposee;
delete from notifications where user_id = :'u2';
select reserve_trip_request('00000000-0000-0000-0000-000000005711');
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
select declare_trip_event('00000000-0000-0000-0000-000000005701', 'arrive_rdv', null) is not null as rdv;
select declare_trip_event('00000000-0000-0000-0000-000000005701', 'prise_en_charge', :'enfant2') is not null as prise;
select declare_trip_event('00000000-0000-0000-0000-000000005701', 'remise_declaree', :'enfant2') is not null as remise;
select declare_trip_event('00000000-0000-0000-0000-000000005701', 'arrivee_finale', :'enfant2') is not null as fin;
select notify_upcoming_trips() >= 0 as rappel;

\echo 'Attendu : 2 notifications (réservé, déposé)'
select kind, title from notifications where user_id = :'u2' and trip_id = '00000000-0000-0000-0000-000000005701' order by created_at, kind;

\echo 'Attendu : un retard passe toujours (3)'
select declare_trip_event('00000000-0000-0000-0000-000000005701', 'retard', :'enfant2', now() + interval '45 minutes') is not null as retard;
select count(*) from notifications where user_id = :'u2' and trip_id = '00000000-0000-0000-0000-000000005701';

\echo 'Attendu : « Suivre ce trajet en direct » → les étapes arrivent (> 3)'
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
select suivre_trajet('00000000-0000-0000-0000-000000005701', true);
reset role;
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
select declare_trip_event('00000000-0000-0000-0000-000000005701', 'arrivee_finale', :'enfant2') is not null as fin2;
select count(*) from notifications where user_id = :'u2' and trip_id = '00000000-0000-0000-0000-000000005701';
rollback;
