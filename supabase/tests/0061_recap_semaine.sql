-- Test 0061 : récapitulatif de la semaine. Heures simulées autour du
-- dimanche 03/01/2027 (semaine suivante : 04 au 10/01). Erreurs attendues : 0.
begin;
select id as u2 from auth.users where email = 'demo02@mooveee.test' \gset
select household_id as h2 from household_members where user_id = :'u2' limit 1 \gset
delete from notifications where kind = 'rappel_semaine';
update trips set published_to_hub = false
 where household_id = :'h2' and (scheduled_at at time zone 'Europe/Brussels')::date between '2027-01-04' and '2027-01-10';
\echo 'Trajets à couvrir la semaine du 04/01 (attendu > 0)'
select count(*) from trips where household_id = :'h2' and driver_id is null and status <> 'annule'
   and (scheduled_at at time zone 'Europe/Brussels')::date between '2027-01-04' and '2027-01-10';

select weekly_recap_tick('2027-01-03 18:05 Europe/Brussels');
\echo 'Attendu : 1 récapitulatif pour demo02'
select count(*) from notifications where user_id = :'u2' and dedup_key like 'recap:%';

select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
select mark_week_filled(:'h2', '2027-01-04');
reset role;
select weekly_recap_tick('2027-01-03 20:05 Europe/Brussels');
\echo 'Attendu : 0 rappel (demo02 a répondu)'
select count(*) from notifications where user_id = :'u2' and dedup_key like 'rappel:%';

-- Semaine complète : plus de réponse enregistrée, mais tout est couvert.
delete from household_week_responses where household_id = :'h2';
update trips set driver_id = :'u2', status = 'couvert'
 where household_id = :'h2' and status <> 'annule' and driver_id is null
   and (scheduled_at at time zone 'Europe/Brussels')::date between '2027-01-04' and '2027-01-10';
select weekly_recap_tick('2027-01-03 20:05 Europe/Brussels');
\echo 'Attendu : 0 rappel (semaine complète)'
select count(*) from notifications where user_id = :'u2' and dedup_key like 'rappel:%';

select weekly_recap_tick('2027-01-04 07:05 Europe/Brussels');
\echo 'Attendu : 1 programme du lundi'
select count(*) from notifications where user_id = :'u2' and dedup_key like 'programme:%';

select (scheduled_at at time zone 'Europe/Brussels')::date as jour_trajet from trips
 where driver_id = :'u2' and status <> 'annule'
   and (scheduled_at at time zone 'Europe/Brussels')::date between '2027-01-05' and '2027-01-10'
 order by scheduled_at limit 1 \gset
select (:'jour_trajet'::date - 1 + time '19:05') at time zone 'Europe/Brussels' as veille \gset
select weekly_recap_tick(:'veille');
\echo 'Attendu : au moins 1 rappel la veille'
select count(*) > 0 from notifications where user_id = :'u2' and dedup_key like 'veille:%';

delete from notifications where user_id = :'u2' and dedup_key like 'veille:%';
insert into user_suspensions (user_id, date_from, date_to) values (:'u2', :'jour_trajet', :'jour_trajet');
select weekly_recap_tick(:'veille');
\echo 'Attendu : 0 rappel la veille (suspendu)'
select count(*) from notifications where user_id = :'u2' and dedup_key like 'veille:%';
rollback;
