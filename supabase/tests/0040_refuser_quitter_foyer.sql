-- Test de 0040 sur la base locale (seed.sql).
-- psql postgresql://postgres:postgres@127.0.0.1:55322/postgres -f supabase/tests/0040_refuser_quitter_foyer.sql
\set ON_ERROR_STOP 0
-- Foyer A : un responsable (admin). Julie : un adulte d'un autre foyer, sans trajet à conduire.
select m.household_id as foyer, m.user_id as admin from household_members m where m.is_admin limit 1 \gset
select u.id as julie from users u
 join household_members m on m.user_id = u.id
 where m.household_id <> :'foyer'
   and not exists (select 1 from trips t where t.driver_id = u.id and t.scheduled_at > now() and t.status <> 'annule')
 limit 1 \gset
select a.email as mail_julie from auth.users a where a.id = :'julie' \gset

begin;
\echo ATTENDU : f f (anon ne peut rien executer)
select has_function_privilege('anon', 'decline_household_invitation(text)', 'execute'),
       has_function_privilege('anon', 'leave_household(uuid)', 'execute');

-- Refuser une invitation
insert into household_invitations (household_id, email, invited_by, token)
values (:'foyer', :'mail_julie', :'admin', 'jeton-test-0040');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'admin', 'role', 'authenticated')::text, true);
\echo ATTENDU : refus (ce n est pas l invite)
savepoint s; select decline_household_invitation('jeton-test-0040'); rollback to s;
select set_config('request.jwt.claims', json_build_object('sub', :'julie', 'role', 'authenticated')::text, true);
select decline_household_invitation('jeton-test-0040');
reset role;
\echo ATTENDU : refusee
select status from household_invitations where token = 'jeton-test-0040';

-- Quitter : Julie entre dans le foyer A (superutilisateur), puis tente de partir
delete from household_members where user_id = :'julie';
insert into household_members (household_id, user_id, role, is_admin) values (:'foyer', :'julie', 'parent', false);
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'admin', 'role', 'authenticated')::text, true);
\echo ATTENDU : refus (seul responsable)
savepoint s; select leave_household(:'foyer'); rollback to s;
select set_config('request.jwt.claims', json_build_object('sub', :'julie', 'role', 'authenticated')::text, true);
\echo ATTENDU : refus (Julie conduit un trajet a venir)
savepoint s;
reset role;
update trips set driver_id = :'julie' where id = (select id from trips where household_id = :'foyer' and scheduled_at > now() and status <> 'annule' limit 1);
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'julie', 'role', 'authenticated')::text, true);
select leave_household(:'foyer');
rollback to s;
\echo ATTENDU : Julie part, 0 ligne ensuite
select leave_household(:'foyer');
reset role;
select count(*) from household_members where household_id = :'foyer' and user_id = :'julie';
\echo ATTENDU : refus (dernier membre)
delete from household_members where household_id = :'foyer' and user_id <> :'admin';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'admin', 'role', 'authenticated')::text, true);
savepoint s; select leave_household(:'foyer'); rollback to s;
rollback;
