-- Test 0060 : demande au foyer puis aux cercles. Le seed n'a pas de foyer
-- à deux adultes : on ajoute demo03 au foyer de demo01 dans la
-- transaction. Erreurs attendues : 1 (écriture directe refusée).
begin;
select id as u1 from auth.users where email = 'demo01@mooveee.test' \gset
select id as u3 from auth.users where email = 'demo03@mooveee.test' \gset
select household_id as h1 from household_members where user_id = :'u1' limit 1 \gset
insert into household_members (household_id, user_id, role, is_admin)
values (:'h1', :'u3', 'parent', false) on conflict do nothing;
select t.id as trip from trips t
 where t.household_id = :'h1' and t.driver_id is null and t.status <> 'annule'
   and t.scheduled_at > now() + interval '2 days' and not t.published_to_hub
 order by t.scheduled_at limit 1 \gset

select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
select ask_household(:'trip') > now() as echeance_future;
\echo 'Attendu : erreur (aucune écriture directe)'
savepoint avant_ecriture;
update trip_household_asks set deadline = now() where trip_id = :'trip';
rollback to savepoint avant_ecriture;
reset role;

\echo 'Attendu : 1 notification Qui peut conduire ? pour demo03'
select count(*) from notifications where user_id = :'u3' and trip_id = :'trip' and title = 'Qui peut conduire ?';

-- Mi-délai
update trip_household_asks set asked_at = now() - interval '13 hours', deadline = now() + interval '11 hours' where trip_id = :'trip';
select process_household_asks();
\echo 'Attendu : 1 rappel, aucune notification d''échéance, trajet non publié'
select (select count(*) from notifications where user_id = :'u3' and trip_id = :'trip' and title like 'Rappel%') as rappels,
       (select count(*) from notifications where user_id = :'u1' and trip_id = :'trip' and title like 'C''est sûr%') as echues,
       (select published_to_hub from trips where id = :'trip') as publie;

-- Échéance
update trip_household_asks set deadline = now() - interval '1 minute' where trip_id = :'trip';
select process_household_asks();
select process_household_asks();
\echo 'Attendu : 1 « C''est sûr », toujours pas publié, stage foyer'
select (select count(*) from notifications where user_id = :'u1' and trip_id = :'trip' and title like 'C''est sûr%') as echues,
       (select published_to_hub from trips where id = :'trip') as publie,
       (select stage from trip_household_asks where trip_id = :'trip') as stage;

-- demo03 se désigne
update trips set driver_id = :'u3', status = 'couvert' where id = :'trip';
\echo 'Attendu : stage couvert, demo01 prévenu'
select (select stage from trip_household_asks where trip_id = :'trip') as stage,
       (select count(*) from notifications where user_id = :'u1' and trip_id = :'trip' and title = 'Le trajet est couvert') as prevenu;

-- Lecture par le foyer
select set_config('request.jwt.claims', json_build_object('sub', :'u3', 'role', 'authenticated')::text, true);
set local role authenticated;
\echo 'Attendu : 1 ligne visible pour demo03'
select count(*) from trip_household_asks where trip_id = :'trip';
rollback;
