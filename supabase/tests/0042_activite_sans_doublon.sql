-- Test 0042 : une activité modifiée ne laisse pas d'ancienne série,
-- une activité supprimée ne laisse rien de réservable. Tout est annulé.
begin;
select u.id as u1, m.household_id as h1 from auth.users u
  join household_members m on m.user_id = u.id
 where u.email = 'demo01@mooveee.test' \gset
select u.id as u2, m.household_id as h2 from auth.users u
  join household_members m on m.user_id = u.id
 where u.email = 'demo02@mooveee.test' \gset
select id as a from activities where household_id = :'h1' limit 1 \gset
select id as enfant2 from children where household_id = :'h2' limit 1 \gset
-- Point de départ connu : aucun autre trajet futur de cette activité.
delete from trips where activity_id = :'a' and scheduled_at > now();

-- Quatre jours à venir, ancienne heure 10:00, nouvelle 11:00 (Bruxelles).
select (date_trunc('day', now() at time zone 'Europe/Brussels') + interval '3 days 10 hours') at time zone 'Europe/Brussels' as d1,
       (date_trunc('day', now() at time zone 'Europe/Brussels') + interval '4 days 10 hours') at time zone 'Europe/Brussels' as d2,
       (date_trunc('day', now() at time zone 'Europe/Brussels') + interval '5 days 10 hours') at time zone 'Europe/Brussels' as d3,
       (date_trunc('day', now() at time zone 'Europe/Brussels') + interval '6 days 10 hours') at time zone 'Europe/Brussels' as d4 \gset

insert into trips (id, household_id, activity_id, direction, scheduled_at, status, driver_id, published_to_hub, seats_available, departure_zone)
values ('00000000-0000-0000-0000-000000000a01', :'h1', :'a', 'aller', :'d1', 'couvert', :'u1', true, 2, 'Uccle'),
       ('00000000-0000-0000-0000-000000000a11', :'h1', :'a', 'aller', (:'d1'::timestamptz + interval '1 hour'), 'non_couvert', null, false, null, 'Uccle'),
       ('00000000-0000-0000-0000-000000000a02', :'h1', :'a', 'aller', :'d2', 'couvert_ouvert', :'u1', true, 1, 'Uccle'),
       ('00000000-0000-0000-0000-000000000a12', :'h1', :'a', 'aller', (:'d2'::timestamptz + interval '1 hour'), 'non_couvert', null, false, null, 'Uccle'),
       ('00000000-0000-0000-0000-000000000a03', :'h1', :'a', 'aller', :'d3', 'non_couvert', null, false, null, 'Uccle'),
       ('00000000-0000-0000-0000-000000000a04', :'h1', :'a', 'aller', :'d4', 'couvert_ouvert', :'u1', true, 1, 'Uccle');

-- Une réservation sur d2 (version 1 approuvée par les deux familles),
-- une demande en attente sur d4.
insert into trip_requests (id, trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000000b02', '00000000-0000-0000-0000-000000000a02', :'u2', :'h2', :'enfant2', 'accepte'),
       ('00000000-0000-0000-0000-000000000b04', '00000000-0000-0000-0000-000000000a04', :'u2', :'h2', :'enfant2', 'en_attente');
insert into trip_request_proposals (id, request_id, version, author_id, pickup_label, pickup_at, dropoff_label, receiver_name, booster, emergency)
values ('00000000-0000-0000-0000-000000000c02', '00000000-0000-0000-0000-000000000b02', 1, :'u1',
        'Garderie', (:'d2'::timestamptz - interval '5 minutes'), 'Tennis Club', 'Moniteur', 'non_requis', '0470000000');
insert into trip_request_approvals (proposal_id, household_id, approved_by)
values ('00000000-0000-0000-0000-000000000c02', :'h1', :'u1'), ('00000000-0000-0000-0000-000000000c02', :'h2', :'u2');

select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;

\echo 'Attendu : retires 2, deplaces 1, propositions 1, a_traiter 1'
select * from reconcile_activity_trips(:'h1',
  jsonb_build_array(
    jsonb_build_object('activity_id', :'a', 'direction', 'aller', 'scheduled_at', (:'d1'::timestamptz + interval '1 hour')),
    jsonb_build_object('activity_id', :'a', 'direction', 'aller', 'scheduled_at', (:'d2'::timestamptz + interval '1 hour'))),
  now(), now() + interval '30 days');

\echo 'Attendu : 3 trajets (d1 11:00 avec conducteur et publication, d2 11:00 réservé, d4 10:00 à traiter)'
select to_char(scheduled_at at time zone 'Europe/Brussels', 'DD HH24:MI') quand, status, driver_id is not null conducteur, published_to_hub publie
  from trips where activity_id = :'a' order by scheduled_at;

\echo 'Attendu : version 2 à 10:55, approuvée par le seul foyer conducteur ; version 1 intacte'
select version, to_char(pickup_at at time zone 'Europe/Brussels', 'HH24:MI') prise,
       (select count(*) from trip_request_approvals a where a.proposal_id = p.id) accords,
       rejected_at is null ouverte
  from trip_request_proposals p where request_id = '00000000-0000-0000-0000-000000000b02' order by version;

\echo 'Attendu : rejouer ne change plus rien (0, 0, 0, 1)'
select * from reconcile_activity_trips(:'h1',
  jsonb_build_array(
    jsonb_build_object('activity_id', :'a', 'direction', 'aller', 'scheduled_at', (:'d1'::timestamptz + interval '1 hour')),
    jsonb_build_object('activity_id', :'a', 'direction', 'aller', 'scheduled_at', (:'d2'::timestamptz + interval '1 hour'))),
  now(), now() + interval '30 days');

\echo 'Attendu : suppression à blanc = 1 à retirer, 2 annulés'
select * from delete_activity(:'a', true);
select * from delete_activity(:'a');
\echo 'Attendu : activité supprimée, 0 trajet futur publié ou non annulé'
select (select count(*) from activities where id = :'a') activite,
       (select count(*) from trips where id in ('00000000-0000-0000-0000-000000000a02', '00000000-0000-0000-0000-000000000a04')
          and (status <> 'annule' or published_to_hub)) encore_reservables;

reset role;
\echo 'Attendu : une famille extérieure ne peut pas appeler la fonction sur ce foyer'
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
select reconcile_activity_trips(:'h1', '[]'::jsonb, now(), now() + interval '1 day');
rollback;
