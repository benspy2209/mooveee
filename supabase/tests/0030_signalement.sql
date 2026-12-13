-- Test de 0030 sur la base locale (données de seed.sql).
-- psql postgresql://postgres:postgres@127.0.0.1:55322/postgres -f supabase/tests/0030_signalement.sql
-- Attendu : deux refus RLS (statut forcé, hub d'autrui), puis « ok ».
\set ON_ERROR_STOP 0
select id as u from auth.users where email = 'demo02@mooveee.test' \gset
select id as h from hubs where name like 'Hockey%' \gset
begin; set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'u', 'role', 'authenticated')::text, true);
insert into reports (reporter_id, category, body, status) values (:'u', 'autre', 'statut forcé', 'resolu');
rollback;
begin; set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'u', 'role', 'authenticated')::text, true);
insert into reports (reporter_id, hub_id, category, body) values (:'u', :'h', 'autre', 'hub d''autrui');
rollback;
begin; set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'u', 'role', 'authenticated')::text, true);
insert into reports (reporter_id, category, body) values (:'u', 'autre', 'normal') returning 'ok';
rollback;
