-- Test 0056 : « Je ne peux plus ». Erreurs attendues : 2 (un autre que le
-- conducteur, lecture directe du journal). Foyer local sans autre adulte :
-- la recherche part directement vers les cercles. Tout est annulé.
begin;
select u.id as u1, m.household_id as h1 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo01@mooveee.test' \gset
select u.id as u2, m.household_id as h2 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo02@mooveee.test' \gset
select 'aae623d3-88fc-42e8-964a-b0125e54309d' as hub \gset
select id as enfant2 from children where household_id = :'h2' limit 1 \gset

insert into trips (id, household_id, hub_id, direction, scheduled_at, status, driver_id, published_to_hub, seats_available, origin_label, destination_label, departure_zone)
values ('00000000-0000-0000-0000-000000005601', :'h1', :'hub', 'aller', now() + interval '2 hours', 'couvert_ouvert', :'u1', true, 1, 'Domicile', 'Tennis', 'Rhode-Saint-Genèse');
insert into trip_requests (id, trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000005611', '00000000-0000-0000-0000-000000005601', :'u2', :'h2', :'enfant2', 'accepte');
insert into trip_children (trip_id, child_id) values ('00000000-0000-0000-0000-000000005601', :'enfant2');

update users set alertes_email = false where id = :'u2';
\echo 'Attendu : ERREUR, la famille 2 ne peut pas se désister à la place du conducteur'
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
savepoint s1;
select driver_withdraw('00000000-0000-0000-0000-000000005601');
rollback to s1;

\echo 'Attendu : le conducteur se désiste 2 h avant ; trajet sans conducteur'
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
select driver_withdraw('00000000-0000-0000-0000-000000005601', 'Malade') as etape;
reset role;
select driver_id is null as sans_conducteur, status, published_to_hub from trips where id = '00000000-0000-0000-0000-000000005601';

\echo 'Attendu : la famille 2 reçoit l’alerte de sécurité, en file e-mail même si décochée'
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
select kind, email_status, body !~ (select first_name from children where id = :'enfant2') as sans_prenom
  from notifications where user_id = :'u2' and trip_id = '00000000-0000-0000-0000-000000005601';

\echo 'Attendu : la famille 2 voit l’état de la recherche ; la table reste muette pour elle'
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
select stage from trip_replacement_status('00000000-0000-0000-0000-000000005601');
savepoint s2;
select count(*) from trip_withdrawals;
rollback to s2;
reset role;

\echo 'Attendu : après 15 min, élargissement aux cercles'
update trip_withdrawals set created_at = now() - interval '20 minutes' where trip_id = '00000000-0000-0000-0000-000000005601';
select escalate_withdrawals() as elargis;
select stage from trip_withdrawals where trip_id = '00000000-0000-0000-0000-000000005601';

\echo 'Attendu : un remplaçant se désigne → remplace, la famille est prévenue'
update trips set driver_id = :'u1' where id = '00000000-0000-0000-0000-000000005601';
select stage from trip_withdrawals where trip_id = '00000000-0000-0000-0000-000000005601';
select title from notifications where user_id = :'u2' and trip_id = '00000000-0000-0000-0000-000000005601' order by created_at;
rollback;
