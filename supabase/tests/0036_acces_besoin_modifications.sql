-- Test de 0036 sur la base locale (seed.sql).
-- psql postgresql://postgres:postgres@127.0.0.1:55322/postgres -f supabase/tests/0036_acces_besoin_modifications.sql
\set ON_ERROR_STOP 0
select r.id as req, r.trip_id as trip, r.requester_id as parent, t.driver_id as conducteur,
       r.requester_household_id as foyer_parent, t.household_id as foyer_conducteur, t.hub_id as hub
  from trip_requests r join trips t on t.id = r.trip_id
 where r.status = 'en_attente' and t.scheduled_at > now() + interval '2 days' limit 1 \gset

begin;
set local role authenticated;
-- E55-57 : réservation, puis modification ; l'ancien plan reste en vigueur
select set_config('request.jwt.claims', json_build_object('sub', :'conducteur', 'role', 'authenticated')::text, true);
select open_trip_request_discussion(:'req');
select propose_trip_request_terms(:'req', 'Accueil du club', now() + interval '3 days', 'Rue des Écoles 1', 'Thomas', 'non_requis', 'Appeler Nicolas') as v1 \gset
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated')::text, true);
select 'v1=' || approve_trip_request_proposal(:'v1');
-- B15 : relais incomplet refusé, relais complet accepté
select set_config('request.jwt.claims', json_build_object('sub', :'conducteur', 'role', 'authenticated')::text, true);
savepoint s; select propose_trip_request_terms(:'req', 'Accueil du club', now() + interval '3 days', 'Rue des Écoles 1', 'Thomas', 'non_requis', 'Appeler Nicolas', null, 'Gare', null, null); rollback to s;
select propose_trip_request_terms(:'req', 'Accueil du club', now() + interval '3 days', 'Rue des Écoles 1', 'Thomas', 'non_requis', 'Appeler Nicolas', null, 'Gare de Waterloo, quai 1', now() + interval '3 days 20 minutes', 'Mamie Jeanne') as v2 \gset
reset role;
select 'statut_pendant_modif=' || status from trip_requests where id = :'req';
select 'plan_en_vigueur=v' || max(p.version) from trip_request_proposals p
 where p.request_id = :'req' and p.rejected_at is null
   and (select count(*) from trip_request_approvals a where a.proposal_id = p.id) >= 2;
set local role authenticated;
-- Refus de la modification : v1 reste le plan
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated')::text, true);
select reject_trip_request_proposal(:'v2');
savepoint s; select approve_trip_request_proposal(:'v2'); rollback to s;
-- Nouvelle modification acceptée par les deux
select set_config('request.jwt.claims', json_build_object('sub', :'conducteur', 'role', 'authenticated')::text, true);
select propose_trip_request_terms(:'req', 'Accueil du club', now() + interval '3 days', 'Rue des Écoles 3', 'Thomas', 'non_requis', 'Appeler Nicolas') as v3 \gset
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated')::text, true);
select 'v3=' || approve_trip_request_proposal(:'v3');
reset role;
select 'places_inchangees=' || (select count(*) from trip_children where trip_id = :'trip');
set local role authenticated;
-- E59-61 : lien proposé par le parent, accepté par le conducteur ; puis blocage
select propose_family_link(:'req');
savepoint s; select accept_family_link(id) from family_links; rollback to s;
select set_config('request.jwt.claims', json_build_object('sub', :'conducteur', 'role', 'authenticated')::text, true);
select accept_family_link(id) from family_links;
select 'liens=' || string_agg(kind || ':' || status, ',') from my_family_relations();
select block_household_from_request(:'req');
select 'apres_blocage=' || string_agg(kind || ':' || status, ',') from my_family_relations();
-- Le foyer bloqué ne voit pas le blocage et ne peut plus demander
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated')::text, true);
select 'bloque_voit=' || count(*) from family_blocks;
savepoint s;
insert into trip_requests (trip_id, requester_id, requester_household_id, child_id)
select t.id, :'parent', :'foyer_parent', (select id from children where household_id = :'foyer_parent' limit 1)
  from trips t where t.household_id = :'foyer_conducteur' and t.published_to_hub
   and t.id <> :'trip' and t.scheduled_at > now() limit 1;
rollback to s;
rollback;

-- A05 : adultes autorisés, seulement par la famille de l'enfant
begin; set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated')::text, true);
insert into child_authorized_adults (child_id, name, relation, can_receive, created_by)
select id, 'Mamie Jeanne', 'grand-mère', true, :'parent' from children where household_id = :'foyer_parent' limit 1;
select 'autorises_parent=' || count(*) from child_authorized_adults;
select set_config('request.jwt.claims', json_build_object('sub', :'conducteur', 'role', 'authenticated')::text, true);
select 'autorises_vus_par_autre=' || count(*) from child_authorized_adults;
savepoint s;
insert into child_authorized_adults (child_id, name, created_by)
select id, 'Intrus', :'conducteur' from children where household_id = :'foyer_parent' limit 1;
rollback to s;
rollback;

-- A06 / E69 : journal et suspension
begin;
reset role;
select user_id as membre from hub_members where hub_id = :'hub' and not is_admin limit 1 \gset
insert into hub_member_suspensions (hub_id, user_id, suspended_by) values (:'hub', :'membre', null);
select 'journal_suspension=' || count(*) from hub_membership_log where hub_id = :'hub' and action = 'suspension';
select hm.user_id as simple_membre from hub_members hm where hm.hub_id = :'hub' and not hm.is_admin and hm.user_id <> :'membre' limit 1 \gset
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'simple_membre', 'role', 'authenticated')::text, true);
select 'membre_voit_suspensions=' || count(*) from hub_member_suspensions;
rollback;

-- E64-65 : déplacer une date libre, refuser si une autre famille est concernée
begin; set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'conducteur', 'role', 'authenticated')::text, true);
savepoint s; select move_trip_occurrence(:'trip', now() + interval '4 days'); rollback to s;
select id as libre from trips where household_id = :'foyer_conducteur' and scheduled_at > now()
   and not exists (select 1 from trip_requests r where r.trip_id = trips.id) limit 1 \gset
select move_trip_occurrence(:'libre', now() + interval '5 days');
select 'deplace=' || (moved_from is not null) from trips where id = :'libre';
select activity_id as act from trips where id = :'trip' \gset
select 'arret=' || annules || ' annules, ' || conserves || ' conserves' from stop_activity_series(:'act', (now() at time zone 'Europe/Brussels')::date + 1);
rollback;
\set ON_ERROR_STOP 0
select r.id as req, r.requester_id as parent, r.requester_household_id as fp, t.household_id as fc, t.hub_id as hub
  from trip_requests r join trips t on t.id = r.trip_id
 where r.status = 'en_attente' and t.scheduled_at > now() + interval '2 days' limit 1 \gset
select t.id as autre from trips t where t.household_id = :'fc' and t.published_to_hub and t.scheduled_at > now()
  and t.hub_id in (select hub_id from hub_members where household_id = :'fp') limit 1 \gset

begin;
insert into family_blocks (blocker_household, blocked_household, created_by) select :'fc', :'fp', :'parent';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated')::text, true);
insert into trip_requests (trip_id, requester_id, requester_household_id, child_id)
values (:'autre', :'parent', :'fp', (select id from children where household_id = :'fp' order by created_at limit 1));
rollback;
