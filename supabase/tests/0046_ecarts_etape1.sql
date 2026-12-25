-- Test 0046 : publication avec zone, blocage réciproque, Mooves au
-- dépôt, pas de déclaration avant le jour, rehausseur. Tout est annulé.
begin;
select u.id as u1, m.household_id as h1 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo01@mooveee.test' \gset
select u.id as u2, m.household_id as h2 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo02@mooveee.test' \gset
select 'aae623d3-88fc-42e8-964a-b0125e54309d' as hub \gset
select id as enfant2 from children where household_id = :'h2' limit 1 \gset

\echo 'Attendu : publier sans point ni commune est refusé'
\set ON_ERROR_STOP 0
savepoint s0;
insert into trips (household_id, hub_id, direction, scheduled_at, status, driver_id, published_to_hub, seats_available, origin_label, destination_label)
values (:'h1', :'hub', 'aller', now() + interval '3 days', 'couvert_ouvert', :'u1', true, 2, 'Domicile', 'Tennis');
rollback to s0;

insert into trips (id, household_id, hub_id, direction, scheduled_at, status, driver_id, published_to_hub, seats_available, origin_label, destination_label, departure_zone)
values ('00000000-0000-0000-0000-000000000f01', :'h1', :'hub', 'aller', now() + interval '3 days', 'couvert_ouvert', :'u1', true, 2, 'Domicile', 'Tennis', 'Rhode-Saint-Genèse'),
       ('00000000-0000-0000-0000-000000000f02', :'h1', :'hub', 'aller', now() + interval '30 minutes', 'couvert_ouvert', :'u1', true, 2, 'Domicile', 'Tennis', 'Rhode-Saint-Genèse');

\echo 'Attendu : la famille 2 voit « Rhode-Saint-Genèse → Tennis », jamais Domicile'
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
select origin_label, destination_label from hub_trips_view where id = '00000000-0000-0000-0000-000000000f01';
reset role;

\echo 'Attendu : la famille 2 bloque la famille 1 ; la famille 2 ne voit plus le trajet, et la famille 1 ne pourrait pas lui demander'
insert into family_blocks (blocker_household, blocked_household, created_by) values (:'h2', :'h1', :'u2');
set local role authenticated;
select count(*) as visible_apres_blocage from hub_trips_view where id = '00000000-0000-0000-0000-000000000f01';
reset role;
select trip_request_allowed('00000000-0000-0000-0000-000000000f01', :'h2') as demande_permise;
delete from family_blocks where blocker_household = :'h2';

\echo 'Attendu : réservation sans Mooves, puis Mooves au dépôt, une seule fois'
insert into trip_requests (id, trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000000f11', '00000000-0000-0000-0000-000000000f02', :'u2', :'h2', :'enfant2', 'en_attente');
select reserve_trip_request('00000000-0000-0000-0000-000000000f11');
select count(*) as mouvements_a_la_reservation from mooves_ledger where trip_id = '00000000-0000-0000-0000-000000000f02';
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
\echo 'Attendu : rehausseur lisible par les deux familles (booléen, jamais null)'
select trip_request_child_booster('00000000-0000-0000-0000-000000000f11') is not null as rehausseur_connu;
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
select declare_trip_event('00000000-0000-0000-0000-000000000f02', 'prise_en_charge', :'enfant2') is not null as prise;
select declare_trip_event('00000000-0000-0000-0000-000000000f02', 'remise_declaree', :'enfant2') is not null as remise;
select declare_trip_event('00000000-0000-0000-0000-000000000f02', 'arrivee_finale', :'enfant2') is not null as arrivee;
select count(*) as mouvements_apres_depot from mooves_ledger where trip_id = '00000000-0000-0000-0000-000000000f02';

\echo 'Attendu : refus « un autre jour » sur le trajet dans 3 jours'
savepoint s1;
select declare_trip_event('00000000-0000-0000-0000-000000000f01', 'arrive_rdv');
rollback to s1;
\echo 'Attendu : anon ne peut pas lire un aperçu d’invitation (f)'
select has_function_privilege('anon', 'share_link_preview(text)', 'execute') as anon_apercu;
\echo 'Attendu : une suspension du foyer 1 est lisible par lui seul (1 puis 0)'
insert into household_trip_pauses (household_id, starts_on, ends_on, created_by)
values (:'h1', current_date + 10, current_date + 20, :'u1');
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
select count(*) as pauses_vues_par_foyer1 from household_trip_pauses;
reset role;
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
select count(*) as pauses_vues_par_foyer2 from household_trip_pauses;
reset role;
rollback;
