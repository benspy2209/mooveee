-- Test de 0039 sur la base locale (seed.sql).
-- psql postgresql://postgres:postgres@127.0.0.1:55322/postgres -f supabase/tests/0039_marge_appel_tente.sql
\set ON_ERROR_STOP 0
select t.id as trip, m.user_id as parent from trips t
  join household_members m on m.household_id = t.household_id
 where t.activity_id is not null and t.scheduled_at > now()
   -- Un trajet avec un enfant d'un autre foyer à bord : il y a quelqu'un à prévenir.
   and exists (select 1 from trip_children tc join children c on c.id = tc.child_id
                where tc.trip_id = t.id and c.household_id <> t.household_id)
 limit 1 \gset
select u.id as etranger from users u
 where not exists (select 1 from household_members m join trips t on t.household_id = m.household_id
                    where t.id = :'trip' and m.user_id = u.id)
   and not exists (select 1 from trip_requests r where r.trip_id = :'trip' and r.requester_id = u.id)
 limit 1 \gset

begin;
\echo ATTENDU : f f (anon ne peut rien executer)
select has_function_privilege('anon', 'trip_arrival_margin(uuid)', 'execute'),
       has_function_privilege('anon', 'note_call_attempt(uuid,text)', 'execute');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated')::text, true);
\echo ATTENDU : la marge de l activite (entier ou vide)
select trip_arrival_margin(:'trip') as marge;
\echo ATTENDU : refus (resultat en texte libre)
savepoint s; select note_call_attempt(:'trip', 'Julie dit que Emma est malade'); rollback to s;
\echo ATTENDU : un identifiant
select note_call_attempt(:'trip', 'Pas de réponse') is not null as note;
\echo ATTENDU : refus (insertion directe d un resultat libre)
savepoint s; insert into trip_events (trip_id, kind, actor_id, note) values (:'trip', 'appel_tente', :'parent', 'libre'); rollback to s;
select set_config('request.jwt.claims', json_build_object('sub', :'etranger', 'role', 'authenticated')::text, true);
\echo ATTENDU : refus x2 (non participant)
savepoint s; select trip_arrival_margin(:'trip'); rollback to s;
savepoint s; select note_call_attempt(:'trip', 'Pas de réponse'); rollback to s;
reset role;
\echo ATTENDU : au moins 1 notification Appel tente
select count(*) >= 1 from notifications where title = 'Appel tenté' and trip_id = :'trip';
rollback;
