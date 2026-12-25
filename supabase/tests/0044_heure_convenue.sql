-- Test 0044 : l'heure convenue (08:30) remplace l'heure du trajet (08:35)
-- dans la fiche et les notifications ; trajet sans conducteur = « Il
-- manque un conducteur ». Tout est annulé.
begin;
select u.id as u1, m.household_id as h1 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo01@mooveee.test' \gset
select u.id as u2, m.household_id as h2 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo02@mooveee.test' \gset
select id as enfant2 from children where household_id = :'h2' limit 1 \gset
select (date_trunc('day', now() at time zone 'Europe/Brussels') + interval '1 day 8 hours 35 minutes') at time zone 'Europe/Brussels' as d \gset
insert into trips (id, household_id, direction, scheduled_at, status, driver_id)
values ('00000000-0000-0000-0000-000000000e01', :'h1', 'aller', :'d', 'couvert_ouvert', :'u1'),
       ('00000000-0000-0000-0000-000000000e02', :'h1', 'retour', now() + interval '2 hours', 'non_couvert', null);
insert into trip_requests (id, trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000000e11', '00000000-0000-0000-0000-000000000e01', :'u2', :'h2', :'enfant2', 'accepte');
insert into trip_children (trip_id, child_id)
select '00000000-0000-0000-0000-000000000e02', id from children where household_id = :'h1' limit 1;
insert into trip_request_proposals (id, request_id, version, author_id, pickup_label, pickup_at, dropoff_label, receiver_name, booster, emergency)
values ('00000000-0000-0000-0000-000000000e21', '00000000-0000-0000-0000-000000000e11', 1, :'u1',
        'Garderie', (:'d'::timestamptz - interval '5 minutes'), 'Solfège', 'Professeur', 'non_requis', '0470000000');
insert into trip_request_approvals (proposal_id, household_id, approved_by)
values ('00000000-0000-0000-0000-000000000e21', :'h1', :'u1'), ('00000000-0000-0000-0000-000000000e21', :'h2', :'u2');

\echo 'Attendu : 08:30 pour les deux familles'
select to_char(trip_time_for_user('00000000-0000-0000-0000-000000000e01', :'u1') at time zone 'Europe/Brussels', 'HH24:MI') conducteur,
       to_char(trip_time_for_user('00000000-0000-0000-0000-000000000e01', :'u2') at time zone 'Europe/Brussels', 'HH24:MI') famille;

\echo 'Attendu : notification avec 08h30'
select notify(:'u2', 'evenement_trajet', '00000000-0000-0000-0000-000000000e01', null, 'Test',
  'Trajet aller du ' || brussels_label(:'d'::timestamptz) || '.', 'test0044');
select body from notifications where dedup_key = 'test0044';

\echo 'Attendu : fiche du conducteur à 08:30 (prévu 08:35)'
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
select to_char((s->>'scheduled_at')::timestamptz at time zone 'Europe/Brussels', 'HH24:MI') montre,
       to_char((s->>'planned_at')::timestamptz at time zone 'Europe/Brussels', 'HH24:MI') prevu
  from trip_day_sheet('00000000-0000-0000-0000-000000000e01') s;
reset role;

\echo 'Attendu : conducteur_manquant pour le retour sans conducteur'
select notify_upcoming_trips() >= 0 as ok;
select kind, title from notifications where trip_id = '00000000-0000-0000-0000-000000000e02' limit 1;
rollback;
