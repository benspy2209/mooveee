-- Test de 0037 sur la base locale (seed.sql).
-- psql postgresql://postgres:postgres@127.0.0.1:55322/postgres -f supabase/tests/0037_rgpd_categories_purges_export.sql
-- Chaque ligne « ATTENDU … » doit être suivie du résultat annoncé.
\set ON_ERROR_STOP 0
select t.id as trip, t.driver_id as conducteur, c.id as enfant
  from trips t join trip_children tc on tc.trip_id = t.id join children c on c.id = tc.child_id
 where t.driver_id is not null limit 1 \gset
select id as parent from users limit 1 \gset

begin;
-- 1. Motif d'absence fermé
\echo ATTENDU : refus (violates check constraint trip_events_absence_motif)
savepoint s; insert into trip_events (trip_id, child_id, kind, actor_id, note)
  values (:'trip', :'enfant', 'absence', :'conducteur', 'Emma est malade'); rollback to s;
\echo ATTENDU : INSERT 0 1
insert into trip_events (trip_id, child_id, kind, actor_id, note)
  values (:'trip', :'enfant', 'absence', :'conducteur', 'Enfant indisponible');
\echo ATTENDU : INSERT 0 1 (un incident reste en texte libre)
insert into trip_events (trip_id, child_id, kind, actor_id, note)
  values (:'trip', :'enfant', 'incident', :'conducteur', 'Pneu crevé, attente du dépanneur');

-- 2. Signalement fermé et borné
\echo ATTENDU : refus (reports_category_fermee)
savepoint s; insert into reports (reporter_id, category, body) values (:'parent', 'inventee', 'x'); rollback to s;
\echo ATTENDU : refus (reports_body_longueur)
savepoint s; insert into reports (reporter_id, category, body) values (:'parent', 'autre', repeat('a', 1001)); rollback to s;
\echo ATTENDU : INSERT 0 1
insert into reports (reporter_id, category, body) values (:'parent', 'autre', 'Faits décrits');
rollback;

-- 3. Purges : droits, puis effet
begin;
\echo ATTENDU : f f f (aucun rôle client ne peut lancer la purge)
select has_function_privilege('anon', 'purge_donnees_expirees()', 'execute'),
       has_function_privilege('authenticated', 'purge_donnees_expirees()', 'execute'),
       has_function_privilege('public', 'purge_donnees_expirees()', 'execute');
-- Une demande non aboutie (expirée) sur un trajet d'il y a 100 jours
select id as vieille from trip_requests where status = 'expire' limit 1 \gset
-- (statut expire : non aboutie)
update trips set scheduled_at = now() - interval '100 days'
 where id = (select trip_id from trip_requests where id = :'vieille');
select count(*) as refusees_anciennes_avant from trip_requests r join trips t on t.id = r.trip_id
 where r.status in ('refuse','annule','expire') and t.scheduled_at < now() - interval '90 days' \gset
select count(*) as acceptees_avant from trip_requests where status = 'accepte' \gset
select purge_donnees_expirees() as purge;
\echo ATTENDU : 0 demande non aboutie ancienne restante
select count(*) from trip_requests r join trips t on t.id = r.trip_id
 where r.status in ('refuse','annule','expire') and t.scheduled_at < now() - interval '90 days';
\echo ATTENDU : acceptées inchangées
select :acceptees_avant as avant, count(*) as apres from trip_requests where status = 'accepte';
rollback;

-- 4. Export : sous la RLS de l'appelant
begin;
\echo ATTENDU : f (anon ne peut pas exporter)
select has_function_privilege('anon', 'export_mes_donnees()', 'execute');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated')::text, true);
\echo ATTENDU : le profil exporté est celui de l'appelant, et aucun enfant d'un autre foyer
select (export_mes_donnees() -> 'profil' ->> 'id') = :'parent' as mon_profil;
select count(*) as enfants_hors_foyer
  from jsonb_array_elements(export_mes_donnees() -> 'enfants') e
 where (e ->> 'household_id')::uuid not in (select auth_household_ids());
reset role;
\echo ATTENDU : export vide sans session (aucune ligne visible)
set local role authenticated;
select set_config('request.jwt.claims', '{}', true);
select export_mes_donnees() -> 'enfants' as enfants_sans_session;
rollback;
