-- Test 0062 : zone de départ. Erreurs attendues : 3 (rayon trop petit en
-- ville, écriture directe sous le minimum, compteur appelé par un client).
begin;
select id as u2 from auth.users where email = 'demo02@mooveee.test' \gset
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
savepoint a;
\echo 'Attendu : erreur, 1 km en ville'
select set_departure_zone('Waterloo', 50.7153, 4.3991, 'ville', 1);
rollback to savepoint a;
select set_departure_zone('Waterloo', 50.7153, 4.3991, 'ville', 3);
\echo 'Attendu : Waterloo, 50.72, 4.40, 3.0, consentement daté'
select zone_commune, zone_lat, zone_lng, zone_rayon_km, zone_consent_at is not null as accord from users where id = :'u2';
savepoint b;
\echo 'Attendu : erreur, écriture directe sous le minimum de campagne'
update users set zone_type = 'campagne', zone_rayon_km = 3 where id = :'u2';
rollback to savepoint b;
savepoint c;
\echo 'Attendu : erreur, le compteur n''est pas appelable par un client'
select record_api_call('google_routes');
rollback to savepoint c;
select set_departure_zone(null, null, null, null, null);
\echo 'Attendu : zone retirée, accord effacé'
select zone_commune is null and zone_consent_at is null as retire from users where id = :'u2';
reset role;
select record_api_call('google_routes'), record_api_call('google_routes');
\echo 'Attendu : 2 appels ce mois'
select calls from api_calls_monthly where service = 'google_routes' and month = date_trunc('month', now())::date;
rollback;
