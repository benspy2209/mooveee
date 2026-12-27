-- Test 0055 : réservation en un appui, rehausseur sous 1,35 m.
-- Erreurs attendues : 4 (sans offre, rehausseur manquant, rehausseur
-- du conducteur indisponible, rehausseur manquant par la discussion). Tout est annulé.
begin;
select u.id as u1, m.household_id as h1 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo01@mooveee.test' \gset
select u.id as u2, m.household_id as h2 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo02@mooveee.test' \gset
select 'aae623d3-88fc-42e8-964a-b0125e54309d' as hub \gset
select id as enfant2 from children where household_id = :'h2' limit 1 \gset

insert into trips (id, household_id, hub_id, direction, scheduled_at, status, driver_id, published_to_hub, seats_available, origin_label, destination_label, departure_zone)
values ('00000000-0000-0000-0000-000000005501', :'h1', :'hub', 'aller', now() + interval '2 days', 'couvert_ouvert', :'u1', true, 2, 'Domicile', 'Tennis', 'Rhode-Saint-Genèse');

\echo 'Attendu : ERREUR, pas d’offre = discussion'
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
savepoint s1;
select book_trip_offer('00000000-0000-0000-0000-000000005501', :'enfant2', 'lieu', 'Tennis');
rollback to s1;
reset role;

\echo 'Le conducteur publie son offre (0 rehausseur)'
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into trip_offers (trip_id, pickup_label, pickup_at, boosters, emergency, created_by)
values ('00000000-0000-0000-0000-000000005501', 'Parking du club', now() + interval '2 days', 0, 'Julie 0470 00 00 00', :'u1');
reset role;

\echo 'Attendu : la famille 2 ne lit pas l’offre en direct (0), mais voit l’aperçu sans contact (1)'
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
select count(*) as lecture_directe from trip_offers;
select count(*) as apercu from trip_offer_preview('00000000-0000-0000-0000-000000005501');
reset role;

update children set booster_seat = true where id = :'enfant2';
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
\echo 'Attendu : ERREUR, enfant de moins de 1,35 m sans rehausseur'
savepoint s2;
select book_trip_offer('00000000-0000-0000-0000-000000005501', :'enfant2', 'lieu', 'Tennis');
rollback to s2;
\echo 'Attendu : ERREUR, rehausseur du conducteur indisponible'
savepoint s3;
select book_trip_offer('00000000-0000-0000-0000-000000005501', :'enfant2', 'lieu', 'Tennis', null, 'fourni_par_conducteur');
rollback to s3;

\echo 'Attendu : réservé en un appui avec le rehausseur de la famille'
select book_trip_offer('00000000-0000-0000-0000-000000005501', :'enfant2', 'adulte', 'Tennis', 'Mamie Josée', 'fourni_par_famille') as req \gset
reset role;
select status, (select count(*) from trip_request_approvals a join trip_request_proposals p on p.id = a.proposal_id where p.request_id = :'req') as accords
  from trip_requests where id = :'req';
select seats_available from trips where id = '00000000-0000-0000-0000-000000005501';
\echo 'Attendu : le conducteur reçoit « Place réservée », pas « une proposition vous attend »'
select kind, title from notifications where request_id = :'req' and user_id = :'u1';

\echo 'Attendu : ERREUR aussi par la discussion, si le rehausseur manque'
insert into trips (id, household_id, hub_id, direction, scheduled_at, status, driver_id, published_to_hub, seats_available, origin_label, destination_label, departure_zone)
values ('00000000-0000-0000-0000-000000005502', :'h1', :'hub', 'retour', now() + interval '2 days', 'couvert_ouvert', :'u1', true, 2, 'Tennis', 'Domicile', 'Rhode-Saint-Genèse');
insert into trip_requests (id, trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000005511', '00000000-0000-0000-0000-000000005502', :'u2', :'h2', :'enfant2', 'en_discussion');
insert into trip_request_proposals (request_id, version, author_id, pickup_label, pickup_at, dropoff_label, receiver_name, booster, emergency, dropoff_mode)
values ('00000000-0000-0000-0000-000000005511', 1, :'u2', 'Tennis', now() + interval '2 days', 'Parc', 'Mamie', 'non_requis', '0470', 'adulte');
savepoint s4;
update trip_requests set status = 'accepte' where id = '00000000-0000-0000-0000-000000005511';
rollback to s4;
rollback;
