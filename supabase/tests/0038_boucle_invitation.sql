-- Test de 0038 sur la base locale (seed.sql).
-- psql postgresql://postgres:postgres@127.0.0.1:55322/postgres -f supabase/tests/0038_boucle_invitation.sql
-- Chaque ligne « ATTENDU … » doit être suivie du résultat annoncé.
\set ON_ERROR_STOP 0
-- Julie : membre validée d'un hub, avec un trajet à venir de son foyer.
select hm.user_id as julie, hm.hub_id as hub, t.id as trajet
  from hub_members hm
  join household_members fm on fm.user_id = hm.user_id
  join trips t on t.household_id = fm.household_id and t.scheduled_at > now()
 where hm.validated_at is not null limit 1 \gset
-- Un trajet d'un autre foyer
select t.id as trajet_autre from trips t
 where t.household_id not in (select household_id from household_members where user_id = :'julie')
   and t.scheduled_at > now() limit 1 \gset
-- Antoine : un utilisateur qui n'est pas membre de ce hub
select u.id as antoine from users u
 where u.id not in (select user_id from hub_members where hub_id = :'hub') limit 1 \gset
select household_id as foyer_antoine from household_members where user_id = :'antoine' limit 1 \gset

begin;
\echo ATTENDU : f f (anon ne peut rien executer)
select has_function_privilege('anon', 'create_share_link(uuid,uuid,text)', 'execute'),
       has_function_privilege('anon', 'record_share_link_event(text,text)', 'execute');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'julie', 'role', 'authenticated')::text, true);
\echo ATTENDU : refus (trajet d un autre foyer)
savepoint s; select create_share_link(:'hub', :'trajet_autre', 'whatsapp'); rollback to s;
\echo ATTENDU : refus (canal inconnu)
savepoint s; select create_share_link(:'hub', :'trajet', 'pigeon'); rollback to s;
\echo ATTENDU : refus (insertion directe interdite)
savepoint s; insert into share_links (hub_id, created_by, expires_at) values (:'hub', :'julie', now() + interval '1 day'); rollback to s;
select create_share_link(:'hub', :'trajet', 'partage_natif') as jeton \gset
\echo ATTENDU : 32 caractères, expire au plus tard à la date du trajet
select length(:'jeton'), l.expires_at <= t.scheduled_at as borne
  from share_links l join trips t on t.id = l.trip_id where l.token = :'jeton';
\echo ATTENDU : refus (permission denied : aucun parent ne lit la mesure)
savepoint s; select count(*) from share_link_events; rollback to s;

-- Antoine ouvre le lien puis demande à rejoindre
select set_config('request.jwt.claims', json_build_object('sub', :'antoine', 'role', 'authenticated')::text, true);
\echo ATTENDU : 0 (Antoine ne voit pas le lien de Julie)
select count(*) from share_links;
select record_share_link_event(:'jeton', 'lien_ouvert');
select record_share_link_event(:'jeton', 'lien_ouvert');
select record_share_link_event(:'jeton', 'adhesion_demandee');
\echo ATTENDU : refus (événement réservé à la base)
savepoint s; select record_share_link_event(:'jeton', 'adhesion_validee'); rollback to s;
\echo ATTENDU : jeton inconnu ignoré sans erreur
select record_share_link_event('inconnu', 'lien_ouvert');
reset role;
-- Adhésion en attente (le parcours Pacte + insertion est testé en 0008).
insert into hub_members (hub_id, user_id, household_id) values (:'hub', :'antoine', :'foyer_antoine')
  on conflict do nothing;

-- Le responsable valide (simulé en superutilisateur)
update hub_members set validated_at = now() where hub_id = :'hub' and user_id = :'antoine';
\echo ATTENDU : partage_lance 1, lien_ouvert 1, adhesion_demandee 1, adhesion_validee 1
select kind, count(*) from share_link_events e join share_links l on l.id = e.link_id
 where l.token = :'jeton' group by kind order by kind;

\echo ATTENDU : lien perime ignore (0)
update share_links set expires_at = now() - interval '1 minute' where token = :'jeton';
delete from share_link_events where kind = 'lien_ouvert';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'antoine', 'role', 'authenticated')::text, true);
select record_share_link_event(:'jeton', 'lien_ouvert');
reset role;
select count(*) as lien_ouvert_apres_peremption from share_link_events where kind = 'lien_ouvert';
rollback;
