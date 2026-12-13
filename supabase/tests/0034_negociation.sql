-- Test de 0034 sur la base locale (données de seed.sql) : la demande de
-- retour de la famille 3 (demo03) sur le trajet de la famille 4 (demo04).
-- psql postgresql://postgres:postgres@127.0.0.1:55322/postgres -f supabase/tests/0034_negociation.sql
\set ON_ERROR_STOP 0
select id as req, trip_id as trip from trip_requests r
 where status = 'en_attente'
   and requester_household_id = (select household_id from household_members hm join auth.users u on u.id = hm.user_id where u.email = 'demo03@mooveee.test')
   and trip_id in (select id from trips where direction = 'retour') limit 1 \gset
select id as parent from auth.users where email = 'demo03@mooveee.test' \gset
select id as conducteur from auth.users where email = 'demo04@mooveee.test' \gset
select id as intrus from auth.users where email = 'demo07@mooveee.test' \gset
select seats_available as places_avant from trips where id = :'trip' \gset

begin;
set local role authenticated;
-- 1. Le parent demandeur ne peut pas ouvrir la discussion
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated')::text, true);
savepoint s; select open_trip_request_discussion(:'req'); rollback to s;
-- 2. Le conducteur ne peut plus passer la demande en acceptée à la main
select set_config('request.jwt.claims', json_build_object('sub', :'conducteur', 'role', 'authenticated')::text, true);
update trip_requests set status = 'accepte' where id = :'req';
select 'maj_directe_statut=' || status from trip_requests where id = :'req';
savepoint s; select accept_trip_request(:'req'); rollback to s;
-- 3. Le conducteur ouvre la discussion
select open_trip_request_discussion(:'req');
select 'statut=' || status from trip_requests where id = :'req';
-- 4. Message du parent ; l'intrus ne lit rien et ne peut pas écrire
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated')::text, true);
insert into messages (channel, author_id, body, trip_request_id) values ('hub', :'parent', 'Bonjour, merci !', :'req');
select 'parent_lit_messages=' || count(*) from messages where trip_request_id = :'req';
select set_config('request.jwt.claims', json_build_object('sub', :'intrus', 'role', 'authenticated')::text, true);
select 'intrus_lit_messages=' || count(*) from messages where trip_request_id = :'req';
savepoint s; insert into messages (channel, author_id, body, trip_request_id) values ('hub', :'intrus', 'je m''invite', :'req'); rollback to s;
savepoint s; select propose_trip_request_terms(:'req', 'Accueil du club', now() + interval '3 days', 'Domicile Dubois', 'Thomas', 'non_requis', 'Appeler Thomas', null); rollback to s;
-- 5. Le conducteur propose v1, puis v2
select set_config('request.jwt.claims', json_build_object('sub', :'conducteur', 'role', 'authenticated')::text, true);
select propose_trip_request_terms(:'req', 'Accueil du club-house', now() + interval '3 days', 'Rue des Écoles 1, devant le portail', 'Thomas Dubois', 'fourni_par_conducteur', 'Appeler Nicolas en cas de souci', null) as v1 \gset
select propose_trip_request_terms(:'req', 'Accueil du club-house', now() + interval '3 days', 'Rue des Écoles 1, devant le portail', 'Thomas Dubois', 'fourni_par_conducteur', 'Appeler Nicolas en cas de souci', 'Départ 5 min plus tard') as v2 \gset
-- 6. Le parent approuve v1 : refusé (version dépassée), puis v2 : réservé
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated')::text, true);
savepoint s; select approve_trip_request_proposal(:'v1'); rollback to s;
select 'accord_v2=' || approve_trip_request_proposal(:'v2');
reset role;
select 'statut_final=' || status from trip_requests where id = :'req';
select 'places=' || :'places_avant' || '->' || seats_available from trips where id = :'trip';
select 'enfant_a_bord=' || count(*) from trip_children tc join trip_requests r on r.child_id = tc.child_id and r.trip_id = tc.trip_id where r.id = :'req';
select 'notifs=' || string_agg(kind, ',' order by kind) from (select distinct kind from notifications where request_id = :'req') k;
rollback;

-- 7. Plus de place au moment du second accord (planche 37)
begin;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'conducteur', 'role', 'authenticated')::text, true);
select open_trip_request_discussion(:'req');
select propose_trip_request_terms(:'req', 'Accueil du club-house', now() + interval '3 days', 'Rue des Écoles 1', 'Thomas Dubois', 'non_requis', 'Appeler Nicolas', null) as v \gset
reset role;
update trips set seats_available = 0 where id = :'trip';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated')::text, true);
savepoint s; select approve_trip_request_proposal(:'v'); rollback to s;
select 'apres_conflit=' || status from trip_requests where id = :'req';
-- 8. Échéance dépassée : la demande expire, rien n'est bloqué
reset role;
update trip_requests set expires_at = now() - interval '1 minute' where id = :'req';
select 'expirees=' || expire_trip_requests();
select 'statut_expire=' || status from trip_requests where id = :'req';
rollback;
