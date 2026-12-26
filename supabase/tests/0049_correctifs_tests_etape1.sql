-- Test 0049 : échéance 3 h avant, message bloqué sans notification,
-- notification de modification lisible, trajet terminé intouchable,
-- retard refusé avant le jour. Tout est annulé.
begin;
select u.id as u1, m.household_id as h1 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo01@mooveee.test' \gset
select u.id as u2, m.household_id as h2 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo02@mooveee.test' \gset
select id as enfant2 from children where household_id = :'h2' limit 1 \gset
select id as a from activities where household_id = :'h1' limit 1 \gset
select id as hub from hubs where id in (select hub_id from hub_members where household_id = :'h1')
   and id in (select hub_id from hub_members where household_id = :'h2') limit 1 \gset

insert into trips (id, household_id, direction, scheduled_at, status, driver_id, published_to_hub, seats_available, hub_id, departure_zone)
values ('00000000-0000-0000-0000-000000000e01', :'h1', 'aller', now() + interval '10 hours', 'couvert_ouvert', :'u1', true, 2, :'hub', 'Uccle'),
       ('00000000-0000-0000-0000-000000000e02', :'h1', 'aller', now() + interval '3 days', 'couvert_ouvert', :'u1', true, 2, :'hub', 'Uccle');

\echo 'Attendu : échéance = départ − 3 h : t'
insert into trip_requests (id, trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000000e11', '00000000-0000-0000-0000-000000000e01', :'u2', :'h2', :'enfant2', 'en_attente');
select r.expires_at = t.scheduled_at - interval '3 hours' as trois_heures_avant
  from trip_requests r join trips t on t.id = r.trip_id where r.id = '00000000-0000-0000-0000-000000000e11';

\echo 'Attendu : proposition « Une proposition vous attend », texte avec le prénom et l’heure'
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
select open_trip_request_discussion('00000000-0000-0000-0000-000000000e11');
select propose_trip_request_terms('00000000-0000-0000-0000-000000000e11', 'Parking du club',
  now() + interval '10 hours', 'Club', 'Mamie', 'fourni_par_conducteur', '0470000000') \gset p1_
reset role;
select title, body from notifications where request_id = '00000000-0000-0000-0000-000000000e11' and kind = 'proposition' limit 1;

\echo 'Attendu : après accord, changement d’heure → « … a changé l’heure … au lieu de … »'
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
select approve_trip_request_proposal(id) from trip_request_proposals where request_id = '00000000-0000-0000-0000-000000000e11';
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
select propose_trip_request_terms('00000000-0000-0000-0000-000000000e11', 'Parking du club',
  now() + interval '10 hours 30 minutes', 'Club', 'Mamie', 'fourni_par_conducteur', '0470000000') is not null;
reset role;
select title, body from notifications where request_id = '00000000-0000-0000-0000-000000000e11'
   and kind = 'proposition' order by created_at desc, title limit 1;

\echo 'Attendu : message après blocage → 0 notification « message »'
insert into family_blocks (blocker_household, blocked_household, created_by) values (:'h1', :'h2', :'u1');
insert into messages (trip_request_id, author_id, body)
values ('00000000-0000-0000-0000-000000000e11', :'u2', 'coucou');
select count(*) as notifs_message from notifications
 where request_id = '00000000-0000-0000-0000-000000000e11' and kind = 'message';
delete from family_blocks where blocker_household = :'h1' and blocked_household = :'h2';

\echo 'Attendu : retard annoncé 3 jours avant → refus'
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
\set ON_ERROR_STOP 0
savepoint s1;
select declare_trip_event('00000000-0000-0000-0000-000000000e02', 'retard', null, now() + interval '3 days 10 minutes');
rollback to savepoint s1;
reset role;

\echo 'Attendu : trajet terminé (remise déclarée) ni annulé ni compté : 0 à annuler, statut inchangé'
update trips set activity_id = :'a' where id = '00000000-0000-0000-0000-000000000e01';
update trip_requests set status = 'accepte' where id = '00000000-0000-0000-0000-000000000e11';
insert into trip_children (trip_id, child_id) values ('00000000-0000-0000-0000-000000000e01', :'enfant2') on conflict do nothing;
insert into trip_events (trip_id, kind, child_id, actor_id) values ('00000000-0000-0000-0000-000000000e01', 'remise_declaree', :'enfant2', :'u1');
delete from trips where activity_id = :'a' and id <> '00000000-0000-0000-0000-000000000e01' and scheduled_at > now();
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
select * from delete_activity(:'a', false);
reset role;
select status from trips where id = '00000000-0000-0000-0000-000000000e01';
rollback;
