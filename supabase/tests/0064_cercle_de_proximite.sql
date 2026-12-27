-- Test 0064 : élargissement par un intermédiaire. demo12 (Hockey) n'a
-- aucun cercle commun avec demo02 (Tennis) ; demo10, membre des deux, a
-- invité demo12 au Hockey. Erreurs attendues : 1 (rayon hors bornes).
begin;
select id as u2 from auth.users where email = 'demo02@mooveee.test' \gset
select id as u10 from auth.users where email = 'demo10@mooveee.test' \gset
select id as u12 from auth.users where email = 'demo12@mooveee.test' \gset
select household_id as h2 from household_members where user_id = :'u2' limit 1 \gset
select household_id as h12 from household_members where user_id = :'u12' limit 1 \gset
select id as hockey from hubs where join_code = 'DEMOHOCKEY' \gset
select t.id as besoin, t.scheduled_at as quand, t.direction as sens from trips t
 where t.household_id = :'h2' and t.driver_id is null and t.status <> 'annule'
   and t.scheduled_at > now() + interval '1 day' order by t.scheduled_at limit 1 \gset

update users set zone_lat = 50.72, zone_lng = 4.40, zone_type = 'ville', zone_rayon_km = 3,
                 zone_commune = 'Waterloo', zone_consent_at = now() where id = :'u2';
update users set zone_lat = 50.75, zone_lng = 4.33, zone_type = 'ville', zone_rayon_km = 3,
                 zone_commune = 'Rhode-Saint-Genèse', zone_consent_at = now() where id = :'u12';
alter table hub_members disable trigger trg_hub_members_keep_invited_by;
update hub_members set invited_by = :'u10', invited_via = 'code' where user_id = :'u12' and hub_id = :'hockey';
alter table hub_members enable trigger trg_hub_members_keep_invited_by;

insert into trips (household_id, hub_id, direction, status, driver_id, scheduled_at,
                   origin_label, destination_label, seats_total, seats_available,
                   published_to_hub, departure_zone)
values (:'h12', :'hockey', :'sens', 'couvert_ouvert', :'u12', :'quand'::timestamptz + interval '5 minutes',
        'Domicile', 'Collège Saint-Pierre', 2, 2, true, 'Rhode-Saint-Genèse')
returning id as offre \gset

select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
\echo 'Attendu : 1 ligne, conducteur demo12 à ~6 km, intermédiaire demo10, a_invite'
select driver_first_name, distance_km, rayon_km, intermediary_first_name, common_hub_name, sens
  from proximity_widened_trips(:'besoin') where id = :'offre';
\echo 'Attendu : t (demande de place possible)'
select trip_open_in_my_hubs(:'offre');
select write_to_intermediary(:'offre', 'Tu connais bien cette famille ?');
savepoint a;
\echo 'Attendu : erreur, rayon 12 km'
select set_proximity_settings(12, false);
rollback to savepoint a;
\echo 'Rayon 2 km : attendu 0 ligne (6 km > 2 × 2)'
select set_proximity_settings(2, false);
select count(*) from proximity_widened_trips(:'besoin') where id = :'offre';
select set_proximity_settings(3, false);
reset role;

\echo 'Attendu : 1 notification « message » pour demo10'
select count(*) from notifications where user_id = :'u10' and kind = 'message' and title like '%vous écrit%';

\echo 'Refus réciproque côté demo12 : attendu 0 et f'
update users set proximite_refus = true where id = :'u12';
set local role authenticated;
select count(*) from proximity_widened_trips(:'besoin') where id = :'offre';
select trip_open_in_my_hubs(:'offre');
reset role;
update users set proximite_refus = false where id = :'u12';

\echo 'demo10 quitte le Hockey : le lien tombe, attendu 0'
update hub_members set validated_at = null where user_id = :'u10' and hub_id = :'hockey';
set local role authenticated;
select count(*) from proximity_widened_trips(:'besoin') where id = :'offre';
reset role;
rollback;
