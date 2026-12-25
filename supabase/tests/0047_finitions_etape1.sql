-- Test 0047 : ouvrir la discussion ne change pas l'échéance d'une
-- demande sur un trajet proche. Tout est annulé.
begin;
select u.id as u1, m.household_id as h1 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo01@mooveee.test' \gset
select u.id as u2, m.household_id as h2 from auth.users u join household_members m on m.user_id = u.id
 where u.email = 'demo02@mooveee.test' \gset
select id as enfant2 from children where household_id = :'h2' limit 1 \gset
insert into trips (id, household_id, hub_id, direction, scheduled_at, status, driver_id, published_to_hub, seats_available, origin_label, destination_label, departure_zone)
values ('00000000-0000-0000-0000-000000000e71', :'h1', 'aae623d3-88fc-42e8-964a-b0125e54309d', 'aller', now() + interval '50 minutes', 'couvert_ouvert', :'u1', true, 2, 'Domicile', 'Tennis', 'Uccle');
insert into trip_requests (id, trip_id, requester_id, requester_household_id, child_id, status)
values ('00000000-0000-0000-0000-000000000e72', '00000000-0000-0000-0000-000000000e71', :'u2', :'h2', :'enfant2', 'en_attente');
-- On recule l'échéance d'une minute : c'est l'écart vu par Stéphane.
update trip_requests set expires_at = expires_at - interval '1 minute' where id = '00000000-0000-0000-0000-000000000e72';
select expires_at as avant from trip_requests where id = '00000000-0000-0000-0000-000000000e72' \gset
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
select open_trip_request_discussion('00000000-0000-0000-0000-000000000e72');
reset role;
\echo 'Attendu : t (échéance inchangée)'
select expires_at = :'avant'::timestamptz as inchangee from trip_requests where id = '00000000-0000-0000-0000-000000000e72';
rollback;
