-- Test 0065 : tour de rôle à deux familles sur 10 semaines (une semaine
-- sur deux), puis une absence remplacée sans renégocier l'accord.
-- Erreurs attendues : 1 (un tiers ne peut pas accepter à la place).
begin;
select id as u2 from auth.users where email = 'demo02@mooveee.test' \gset
select id as u3 from auth.users where email = 'demo03@mooveee.test' \gset
select id as u5 from auth.users where email = 'demo05@mooveee.test' \gset
select household_id as h2 from household_members where user_id = :'u2' limit 1 \gset
select household_id as h3 from household_members where user_id = :'u3' limit 1 \gset
select id as tennis from hubs where join_code = 'DEMOTENNIS' \gset
select id as act3 from activities where household_id = :'h3' limit 1 \gset
select t.id as base from trips t where t.household_id = :'h2' and t.direction = 'aller'
   and t.activity_id is not null and t.scheduled_at > now() + interval '1 day'
 order by t.scheduled_at limit 1 \gset
select count(*) as demandes_avant from notifications where kind = 'demande_recue' \gset
-- Les trajets de l'activité de demo03 (générés côté application en vrai).
insert into trips (household_id, activity_id, hub_id, direction, status, scheduled_at,
                   origin_label, destination_label, seats_total, seats_available, departure_zone)
select :'h3', :'act3', :'tennis', t.direction, 'non_couvert', t.scheduled_at,
       t.origin_label, t.destination_label, 0, 0, 'Waterloo'
  from trips t where t.household_id = :'h2' and t.activity_id = (select activity_id from trips where id = :'base')
   and t.scheduled_at > now() and t.status <> 'annule'
on conflict do nothing;

select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
select propose_rotation(:'base', :'tennis', array[:'h3']::uuid[], 'semaines', null, current_date + 71) as accord \gset
\echo 'Attendu : propose, 1 famille en attente'
select status, waiting_count from rotation_overview() where agreement_id = :'accord';
reset role;

select set_config('request.jwt.claims', json_build_object('sub', :'u5', 'role', 'authenticated')::text, true);
set local role authenticated;
savepoint a;
\echo 'Attendu : erreur, demo05 ne fait pas partie de l''accord'
select accept_rotation(:'accord', :'act3');
rollback to savepoint a;
reset role;

select set_config('request.jwt.claims', json_build_object('sub', :'u3', 'role', 'authenticated')::text, true);
set local role authenticated;
\echo 'Attendu : actif'
select accept_rotation(:'accord', :'act3');
reset role;

\echo 'Attendu : 10 dates, 5 par famille, alternance semaine par semaine'
select count(*) as dates,
       count(*) filter (where driver_household_id = :'h2') as foyer2,
       count(*) filter (where driver_household_id = :'h3') as foyer3,
       bool_and(driver_household_id = case when ((on_date - (select starts_on from rotation_agreements where id = :'accord')) / 7) % 2 = 0 then :'h2'::uuid else :'h3'::uuid end) as alterne
  from rotation_occurrences where agreement_id = :'accord';
\echo 'Attendu : toutes posées ; chaque trajet conducteur a l''enfant de l''autre famille'
select state, count(*) from rotation_occurrences where agreement_id = :'accord' group by state;
select count(*) as demandes_rotation from trip_requests where rotation_agreement_id = :'accord' and status = 'accepte';
\echo 'Attendu : aucune notification « une famille demande à vous contacter »'
select count(*) - :demandes_avant as nouvelles_demandes_recues from notifications where kind = 'demande_recue';
\echo 'Attendu : rejouer ne change rien (idempotent)'
select rotation_apply(:'accord');
select count(*) from trip_requests where rotation_agreement_id = :'accord';

-- Absence : demo03 se désiste de son premier jour ; demo02 le reprend.
select driver_trip_id as jour3, on_date as date3 from rotation_occurrences
 where agreement_id = :'accord' and driver_household_id = :'h3' order by on_date limit 1 \gset
select driver_id as conducteur3 from trips where id = :'jour3' \gset
select set_config('request.jwt.claims', json_build_object('sub', :'conducteur3', 'role', 'authenticated')::text, true);
set local role authenticated;
select driver_withdraw(:'jour3', 'Malade');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
\echo 'Attendu : le jour apparaît sans conducteur'
select sans_conducteur from rotation_upcoming(:'accord') where trip_id = :'jour3';
select rotation_take_over(:'jour3');
reset role;
\echo 'Attendu : demo02 conduit, son enfant est à bord, le reste de l''accord intact (10 dates)'
select driver_id = :'u2' as reprend from trips where id = :'jour3';
select count(*) from trip_requests where trip_id = :'jour3' and requester_household_id = :'h2' and status = 'accepte';
select count(*), count(*) filter (where driver_household_id = :'h2') from rotation_occurrences where agreement_id = :'accord';
set local role authenticated;
\echo 'Équilibre (mots seulement)'
select balance, my_days from rotation_overview() where agreement_id = :'accord';
\echo 'Renouveler : attendu fin repoussée jusqu''aux prochaines vacances (0067 : 26/04/2027 si on part de fin décembre 2026), au plus de la durée de l''accord'
select renew_rotation(:'accord') - (current_date + 71) as jours_ajoutes;
reset role;
rollback;
