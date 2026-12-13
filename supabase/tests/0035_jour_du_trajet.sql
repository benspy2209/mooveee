-- Test de 0035 sur la base locale (seed.sql) : un trajet avec une place
-- réservée par une autre famille.
-- psql postgresql://postgres:postgres@127.0.0.1:55322/postgres -f supabase/tests/0035_jour_du_trajet.sql
\set ON_ERROR_STOP 0
select r.trip_id as trip, r.child_id as enfant, t.driver_id as conducteur,
       r.requester_id as parent
  from trip_requests r join trips t on t.id = r.trip_id
 where r.status = 'accepte' and t.driver_id is not null
   and t.scheduled_at < now() + interval '2 hours'
 order by t.scheduled_at desc limit 1 \gset
select u.id as intrus from auth.users u
 where u.email = 'demo18@mooveee.test' \gset

-- 0. Trop tôt : un trajet futur refuse la prise en charge
select r.trip_id as trip_futur, r.child_id as enfant_futur, t.driver_id as conducteur_futur
  from trip_requests r join trips t on t.id = r.trip_id
 where r.status = 'accepte' and t.scheduled_at > now() + interval '1 day' limit 1 \gset
begin; set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'conducteur_futur', 'role', 'authenticated')::text, true);
select declare_trip_event(:'trip_futur', 'prise_en_charge', :'enfant_futur');
rollback;

begin;
set local role authenticated;
-- 1. Intrus : ni fiche ni journal
select set_config('request.jwt.claims', json_build_object('sub', :'intrus', 'role', 'authenticated')::text, true);
savepoint s; select trip_day_sheet(:'trip'); rollback to s;
select 'intrus_evenements=' || count(*) from trip_events where trip_id = :'trip';
-- 2. Conducteur : remise avant prise en charge refusée
select set_config('request.jwt.claims', json_build_object('sub', :'conducteur', 'role', 'authenticated')::text, true);
savepoint s; select declare_trip_event(:'trip', 'remise_declaree', :'enfant', null, null, null); rollback to s;
-- 3. Arrivée au rendez-vous : ne change pas le responsable
select declare_trip_event(:'trip', 'arrive_rdv', null, null, null, null);
select 'apres_rdv=' || (trip_day_sheet(:'trip')->'children'->0->>'custody');
-- 4. Prise en charge, puis annulation impossible
select declare_trip_event(:'trip', 'prise_en_charge', :'enfant', null, null, null) as pec \gset
reset role;
select 'responsable=' || trip_child_custody(:'trip', :'enfant');
savepoint s; update trips set status = 'annule' where id = :'trip'; rollback to s;
set local role authenticated;
-- 5. Retard sans heure refusé, avec heure accepté
savepoint s; select declare_trip_event(:'trip', 'retard', null, null, null, null); rollback to s;
select declare_trip_event(:'trip', 'retard', null, now() + interval '20 minutes', 'bouchon', null) is not null as retard_ok;
-- 6. Remise : le conducteur ne peut pas la confirmer lui-même
select declare_trip_event(:'trip', 'remise_declaree', :'enfant', null, null, null) is not null as remise_declaree_ok;
reset role;
select 'apres_remise_declaree=' || trip_child_custody(:'trip', :'enfant');
set local role authenticated;
savepoint s; select declare_trip_event(:'trip', 'remise_confirmee', :'enfant', null, null, null); rollback to s;
-- 7. La famille confirme
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated')::text, true);
select declare_trip_event(:'trip', 'remise_confirmee', :'enfant', null, null, null) is not null as remise_confirmee_ok;
select 'fiche_parent_prenoms=' || string_agg(coalesce(x->>'first_name', '(masqué)'), ',')
  from jsonb_array_elements(trip_day_sheet(:'trip')->'children') x;
-- 8. Journal en ajout seul : ni modification ni suppression
savepoint s; update trip_events set note = 'falsifié' where trip_id = :'trip'; rollback to s;
savepoint s; delete from trip_events where trip_id = :'trip'; rollback to s;
select 'journal=' || count(*) from trip_events where trip_id = :'trip';
-- 9. Correction tracée : la prise en charge corrigée ne compte plus
select declare_trip_event(:'trip', 'correction', null, null, 'Prise en charge déclarée par erreur', :'pec') is not null as correction_ok;
reset role;
select 'apres_correction=' || trip_child_custody(:'trip', :'enfant');
select 'notifs_evenements=' || count(*) from notifications where trip_id = :'trip' and kind = 'evenement_trajet';
rollback;
