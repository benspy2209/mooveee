-- Test 0053 : dépôt choisi dans la proposition, un seul geste du conducteur
-- clôt la garde, la famille lit « Votre enfant a été remis à … », Mooves
-- une seule fois. Erreurs attendues : 2 (mode inconnu, adulte sans nom).
-- Tout est annulé.
begin;
select u.id as u1, m.household_id as h1 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo01@mooveee.test' \gset
select u.id as u2, m.household_id as h2 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo02@mooveee.test' \gset
select 'aae623d3-88fc-42e8-964a-b0125e54309d' as hub \gset
select id as enfant2 from children where household_id = :'h2' limit 1 \gset

insert into trips (id, household_id, hub_id, direction, scheduled_at, status, driver_id, published_to_hub, seats_available, origin_label, destination_label, departure_zone)
values ('00000000-0000-0000-0000-000000005301', :'h1', :'hub', 'aller', now() + interval '30 minutes', 'couvert_ouvert', :'u1', true, 2, 'Domicile', 'Tennis', 'Rhode-Saint-Genèse');
insert into trip_requests (id, trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000005311', '00000000-0000-0000-0000-000000005301', :'u2', :'h2', :'enfant2', 'en_discussion');

\echo 'Attendu : ERREUR, mode de dépôt inconnu'
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
savepoint s1;
select propose_trip_request_terms('00000000-0000-0000-0000-000000005311', 'Parking du club', now() + interval '30 minutes', 'Académie', 'Mamie Josée', 'non_requis', '0470', null, null, null, null, 'nimporte');
rollback to s1;

\echo 'Attendu : ERREUR, « remis à un adulte » sans prénom'
savepoint s2;
select propose_trip_request_terms('00000000-0000-0000-0000-000000005311', 'Parking du club', now() + interval '30 minutes', 'Académie', '', 'non_requis', '0470', null, null, null, null, 'adulte');
rollback to s2;

\echo 'Attendu : « il rentre seul » accepté sans adulte (t), puis remplacé'
select propose_trip_request_terms('00000000-0000-0000-0000-000000005311', 'Parking du club', now() + interval '30 minutes', 'Rue des Écoles 4', '', 'non_requis', '0470', null, null, null, null, 'seul') is not null as seul_ok;

\echo 'Attendu : proposition « un adulte le reçoit » enregistrée → adulte'
select propose_trip_request_terms('00000000-0000-0000-0000-000000005311', 'Parking du club', now() + interval '30 minutes', 'Académie', 'Mamie Josée', 'non_requis', '0470', null, null, null, null, 'adulte') is not null as proposee;
reset role;
select dropoff_mode from trip_request_proposals where request_id = '00000000-0000-0000-0000-000000005311' and rejected_at is null;
select reserve_trip_request('00000000-0000-0000-0000-000000005311');

\echo 'Attendu : prise en charge puis un seul geste « remis » : garde receveur, sans confirmation'
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
select declare_trip_event('00000000-0000-0000-0000-000000005301', 'prise_en_charge', :'enfant2') is not null as prise;
select declare_trip_event('00000000-0000-0000-0000-000000005301', 'remise_declaree', :'enfant2') is not null as remise;
select trip_child_custody('00000000-0000-0000-0000-000000005301', :'enfant2') as garde;

\echo 'Attendu : la famille lit « Votre enfant a été remis à Mamie Josée, HH:MI. », sans prénom d’enfant'
select title, body ~ '^Votre enfant a été remis à Mamie Josée, [0-9]{2}:[0-9]{2}\.$' as texte_ok,
       body !~ (select first_name from children where id = :'enfant2') as sans_prenom
  from notifications where user_id = :'u2' and trip_id = '00000000-0000-0000-0000-000000005301'
   and kind = 'evenement_trajet' and title = 'Enfant déposé';

\echo 'Attendu : Mooves une seule fois (2 mouvements : aide apportée, aide reçue)'
select count(*) as mouvements from mooves_ledger where trip_id = '00000000-0000-0000-0000-000000005301';
rollback;
