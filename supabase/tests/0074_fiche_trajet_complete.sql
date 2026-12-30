-- Test 0074 : fiche du trajet complète. Attendu : « erreurs: 0 ».
-- Le téléphone n'apparaît qu'entre les familles d'un trajet confirmé.
begin;
select id as u1 from auth.users where email = 'demo01@mooveee.test' \gset
select id as u2 from auth.users where email = 'demo02@mooveee.test' \gset
select id as u3 from auth.users where email = 'demo03@mooveee.test' \gset
select household_id as h1 from household_members where user_id = :'u1' limit 1 \gset
select id as c1 from children where household_id = :'h1' limit 1 \gset
update users set phone = '+32 470 00 00 01' where id = :'u1';
update users set phone = '+32 470 00 00 02' where id = :'u2';
update users set phone = '+32 470 00 00 03' where id = :'u3';

insert into trips (household_id, direction, status, scheduled_at, origin_label, destination_label)
values (:'h1', 'aller', 'non_couvert', now() + interval '2 days', 'Domicile', 'Tennis Club des Étangs')
returning id as t \gset
insert into trip_children (trip_id, child_id) values (:'t', :'c1');

create temp table r (k text, v text) on commit drop;
grant all on r to authenticated;

-- Avant accord : la fiche du parent ne montre aucun contact.
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'avant_accord', jsonb_array_length(trip_day_sheet(:'t')->'contacts')::text;
select publish_need(:'t') as n \gset
reset role;

select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
select offer_for_need(:'n');
reset role;
select id as o from trip_need_offers where need_id = :'n' \gset

select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
select accept_need_offer(:'o');
reset role;
select covered_by_trip_id as td from trips where id = :'t' \gset

-- Le parent : lien vers le trajet du conducteur, et le téléphone du conducteur.
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'lien_conducteur', (trip_day_sheet(:'t')->>'covered_by_trip_id' = :'td')::text;
insert into r select 'parent_voit', trip_day_sheet(:'td')->'contacts'->0->>'phone';
insert into r select 'parent_un_seul', jsonb_array_length(trip_day_sheet(:'td')->'contacts')::text;
reset role;

-- Le conducteur : le téléphone du parent de l'enfant à bord.
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'conducteur_voit',
  (exists (select 1 from jsonb_array_elements(trip_day_sheet(:'td')->'contacts') c
            where c->>'phone' = '+32 470 00 00 01'))::text;
reset role;

-- Une autre famille du cercle : refusée, aucun numéro.
select set_config('x.td', :'td', true);
select set_config('request.jwt.claims', json_build_object('sub', :'u3', 'role', 'authenticated')::text, true);
set local role authenticated;
do $$ begin
  perform trip_day_sheet(current_setting('x.td')::uuid);
  insert into r values ('etranger', 'lu');
exception when others then
  insert into r values ('etranger', 'refuse');
end $$;
reset role;

insert into r select 'anon', (has_function_privilege('anon', 'trip_day_sheet(uuid)', 'execute')
  or has_function_privilege('authenticated', 'trip_day_sheet_base(uuid)', 'execute'))::text;

create temp table attendu on commit drop as
select k, v, case k
  when 'avant_accord' then v = '0'
  when 'lien_conducteur' then v = 'true'
  when 'parent_voit' then v = '+32 470 00 00 02'
  when 'parent_un_seul' then v = '1'
  when 'conducteur_voit' then v = 'true'
  when 'etranger' then v = 'refuse'
  when 'anon' then v = 'false'
end as ok from r;
select * from attendu order by k;
select 'erreurs: ' || count(*) filter (where ok is not true) from attendu;
rollback;
