-- Test de 0031 sur la base locale (données de seed.sql).
-- psql postgresql://postgres:postgres@127.0.0.1:55322/postgres -f supabase/tests/0031_notifications.sql
-- Attendu : insert refusé, lecture = seulement les siennes, marquer
-- comme vue n'agit que sur les siennes, fonctions internes refusées.
\set ON_ERROR_STOP 0
select id as u from auth.users where email = 'demo04@mooveee.test' \gset
select id as autre from notifications where user_id <> :'u' limit 1 \gset
select id as mienne from notifications where user_id = :'u' limit 1 \gset
begin; set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'u', 'role', 'authenticated')::text, true);
-- 1. Écriture directe : refusée
insert into notifications (user_id, kind, title, body, dedup_key) values (:'u', 'demande_recue', 'x', 'x', 'pirate');
rollback;
begin; set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'u', 'role', 'authenticated')::text, true);
-- 2. Lecture : uniquement les miennes
select 'lues_autrui=' || count(*) from notifications where user_id <> :'u';
select 'lues_miennes=' || count(*) from notifications;
-- 3. Marquer comme vues la mienne ET celle d'autrui
select mark_notifications_seen(array[:'mienne'::uuid, :'autre'::uuid]);
reset role;
select 'mienne_vue=' || (seen_at is not null) from notifications where id = :'mienne';
select 'autrui_vue=' || (seen_at is not null) from notifications where id = :'autre';
rollback;
begin; set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'u', 'role', 'authenticated')::text, true);
-- 4. Fonction interne : refusée
select notify(:'u', 'demande_recue', null, null, 'x', 'x', 'pirate2');
rollback;
