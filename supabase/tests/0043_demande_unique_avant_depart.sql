-- Test 0043 : une seule demande active par enfant et par trajet, aucune
-- demande après le départ, échéance jamais après le départ. Tout est annulé.
begin;
select u.id as u1, m.household_id as h1 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo01@mooveee.test' \gset
select u.id as u2, m.household_id as h2 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo02@mooveee.test' \gset
select id as enfant2 from children where household_id = :'h2' limit 1 \gset
insert into trips (id, household_id, direction, scheduled_at, status)
values ('00000000-0000-0000-0000-000000000d01', :'h1', 'aller', now() + interval '20 minutes', 'couvert_ouvert'),
       ('00000000-0000-0000-0000-000000000d02', :'h1', 'aller', now() - interval '1 hour', 'couvert_ouvert');

\echo 'Attendu : échéance avant le départ, à mi-chemin (trajet dans 20 min) : t'
insert into trip_requests (trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000000d01', :'u2', :'h2', :'enfant2', 'en_attente');
select expires_at < t.scheduled_at and expires_at between now() + interval '9 minutes' and now() + interval '11 minutes' as echeance_avant_depart from trip_requests r join trips t on t.id = r.trip_id
 where r.trip_id = '00000000-0000-0000-0000-000000000d01';

\echo 'Attendu : refus « déjà envoyée »'
\set ON_ERROR_STOP 0
savepoint s1;
insert into trip_requests (trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000000d01', :'u2', :'h2', :'enfant2', 'en_attente');
rollback to s1;

\echo 'Attendu : refus « déjà réservée »'
update trip_requests set status = 'accepte' where trip_id = '00000000-0000-0000-0000-000000000d01';
savepoint s2;
insert into trip_requests (trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000000d01', :'u2', :'h2', :'enfant2', 'en_attente');
rollback to s2;

\echo 'Attendu : refus « déjà parti »'
savepoint s3;
insert into trip_requests (trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000000d02', :'u2', :'h2', :'enfant2', 'en_attente');
rollback to s3;
rollback;
