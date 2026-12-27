-- Test 0058 : carte du conducteur après réservation seulement, mot de
-- passe le jour J au seul conducteur, blocage qui annule la réservation.
-- Erreurs attendues : 0. Tout est annulé.
begin;
select u.id as u1, m.household_id as h1 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo01@mooveee.test' \gset
select u.id as u2, m.household_id as h2 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo02@mooveee.test' \gset
select 'aae623d3-88fc-42e8-964a-b0125e54309d' as hub \gset
select id as enfant2 from children where household_id = :'h2' limit 1 \gset
delete from family_blocks where blocker_household in (:'h1', :'h2');
-- Jeu de démo : on part sans réservation existante entre les deux familles.
update trip_requests set status = 'annule' where requester_household_id = :'h2' and status = 'accepte';

-- Le conducteur (famille 1) remplit sa carte ; la famille 2 son mot de passe.
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into driver_profiles (user_id, car_model, car_color, plate, share_plate, photo_path)
values (:'u1', 'Peugeot 308', 'grise', '1-ABC-123', false, :'u1' || '/photo.jpg')
on conflict (user_id) do update set car_model = excluded.car_model, car_color = excluded.car_color,
  plate = excluded.plate, share_plate = excluded.share_plate, photo_path = excluded.photo_path;
reset role;
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into household_passwords (household_id, word, updated_by) values (:'h2', 'Pingouin', :'u2')
on conflict (household_id) do update set word = excluded.word, updated_by = excluded.updated_by;
\echo 'Attendu : la famille 2 ne lit pas la carte directement (0 ligne)'
select count(*) from driver_profiles;
reset role;

insert into trips (id, household_id, hub_id, direction, scheduled_at, status, driver_id, published_to_hub, seats_available, origin_label, destination_label, departure_zone)
values ('00000000-0000-0000-0000-000000005801', :'h1', :'hub', 'aller', date_trunc('day', now() at time zone 'Europe/Brussels') at time zone 'Europe/Brussels' + interval '23 hours 30 minutes', 'couvert_ouvert', :'u1', true, 2, 'Domicile', 'Tennis', 'Rhode-Saint-Genèse');
insert into trip_requests (id, trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000005811', '00000000-0000-0000-0000-000000005801', :'u2', :'h2', :'enfant2', 'en_discussion');

\echo 'Attendu : avant réservation, la fiche reste fermée et la photo invisible (f)'
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
select driver_visible_to_me(:'u1') as photo_visible;

select propose_trip_request_terms('00000000-0000-0000-0000-000000005811', 'Parking', now() + interval '1 hour', 'Club', '', 'non_requis', '0470', null, null, null, null, 'lieu') is not null as proposee;
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
select approve_trip_request_proposal(id) is not null as reserve from trip_request_proposals
 where request_id = '00000000-0000-0000-0000-000000005811' and rejected_at is null;
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);

\echo 'Attendu : après réservation, modèle et couleur, plaque masquée, photo visible'
select trip_day_sheet('00000000-0000-0000-0000-000000005801')->'driver_card' as carte,
       driver_visible_to_me(:'u1') as photo_visible;
\echo 'Attendu : la famille 2 ne voit pas son propre mot de passe dans la fiche (null)'
select trip_day_sheet('00000000-0000-0000-0000-000000005801')->'agreements'->0->>'family_password' as mdp_famille;

\echo 'Attendu : le conducteur voit « Pingouin » le jour J'
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
select trip_day_sheet('00000000-0000-0000-0000-000000005801')->'agreements'->0->>'family_password' as mdp_conducteur;
\echo 'Attendu : pas le lendemain du jour J (null)'
update trips set scheduled_at = now() + interval '3 days' where id = '00000000-0000-0000-0000-000000005801';
select trip_day_sheet('00000000-0000-0000-0000-000000005801')->'agreements'->0->>'family_password' as mdp_trop_tot;

\echo 'Attendu : décision b. 1 réservation annoncée, puis annulée par le blocage'
select reserved_trips_with_counterpart('00000000-0000-0000-0000-000000005811') as reservations;
delete from notifications where user_id = :'u2';
select block_household_from_request('00000000-0000-0000-0000-000000005811');
select status from trip_requests where id = '00000000-0000-0000-0000-000000005811';
select seats_available, (select count(*) from trip_children where trip_id = '00000000-0000-0000-0000-000000005801') as enfants
  from trips where id = '00000000-0000-0000-0000-000000005801';
\echo 'Attendu : la famille 2 lit seulement « Trajet annulé », sans mot sur le blocage'
select kind, title, body !~* 'bloqu' as invisible from notifications where user_id = :'u2';
rollback;
