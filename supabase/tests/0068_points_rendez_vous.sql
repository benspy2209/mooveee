-- Test 0068 : points de rendez-vous (club et quartier), numéro de maison,
-- doublon à moins de 100 m, suggestion après un deuxième foyer.
-- Attendu : « erreurs: 0 ».
begin;
select id as u1 from auth.users where email = 'demo01@mooveee.test' \gset
select id as u2 from auth.users where email = 'demo02@mooveee.test' \gset
select id as u3 from auth.users where email = 'demo03@mooveee.test' \gset
select household_id as h1 from household_members where user_id = :'u1' limit 1 \gset
select household_id as h2 from household_members where user_id = :'u2' limit 1 \gset
select household_id as h3 from household_members where user_id = :'u3' limit 1 \gset
select id as tennis from hubs where join_code = 'DEMOTENNIS' \gset

-- Un quartier de test : demo01 responsable, demo02 et demo03 membres.
insert into hubs (name, kind, join_code, place_label, municipality, owner_id)
values ('Quartier test', 'quartier', 'TESTQUART68', 'Quartier des Lilas', 'Waterloo', :'u1')
returning id as quartier \gset
insert into hub_members (hub_id, user_id, household_id, is_admin, validated_at) values
  (:'quartier', :'u1', :'h1', true, now()),
  (:'quartier', :'u2', :'h2', false, now()),
  (:'quartier', :'u3', :'h3', false, now());
update users set zone_lat = 50.715, zone_lng = 4.399 where id in (:'u2', :'u3');

create temp table r (k text, v jsonb) on commit drop;
grant all on r to authenticated;

-- demo02 (membre) propose un point dans le quartier.
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'q1', propose_meeting_point(:'quartier', 'Parking de l''école', null, 50.7170, 4.4000);
-- Doublon à ~30 m : renvoie l'existant.
insert into r select 'q_doublon', propose_meeting_point(:'quartier', 'Parking école bis', null, 50.7172, 4.4002);
-- Numéro de maison : refusé.
do $$ begin
  perform propose_meeting_point((select id from hubs where join_code = 'TESTQUART68'), 'rue des Lilas 12', null, 50.72, 4.41);
  insert into r values ('numero_accepte', 'true');
exception when others then null; end $$;
-- Club : proposition de demo02 en attente.
insert into r select 'c1', propose_meeting_point(:'tennis', 'Parking du club', null, 50.70, 4.38);
reset role;

-- demo03 : le point du quartier n'est pas encore suggéré.
select set_config('request.jwt.claims', json_build_object('sub', :'u3', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'vu_avant', to_jsonb(count(*)) from hub_meeting_points_for_me(:'quartier');
insert into r select 'club_vu_par_autre', to_jsonb(count(*)) from hub_meeting_points_for_me(:'tennis') where statut = 'propose';
reset role;

-- demo03 l'utilise pour un trajet : deuxième foyer, il devient suggéré.
insert into trips (household_id, hub_id, direction, status, scheduled_at, origin_label,
                   destination_label, seats_total, seats_available, meeting_point_id)
values (:'h3', :'quartier', 'aller', 'non_couvert', now() + interval '3 days', 'Domicile',
        'École', 0, 0, ((select v->>'id' from r where k = 'q1'))::uuid);

select set_config('request.jwt.claims', json_build_object('sub', :'u3', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'vu_apres', to_jsonb(count(*)) from hub_meeting_points_for_me(:'quartier') where suggere;
reset role;

-- demo01 (responsable du tennis) voit et valide la proposition du club.
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'admin_voit', to_jsonb(count(*)) from hub_meeting_points_for_me(:'tennis') where statut = 'propose';
select validate_meeting_point(((select v->>'id' from r where k = 'c1'))::uuid);
reset role;

-- Un membre ne peut pas valider ; insertion directe avec numéro refusée.
do $$
declare
  errs int := 0;
  q1 jsonb := (select v from r where k = 'q1');
  dbl jsonb := (select v from r where k = 'q_doublon');
begin
  if q1->>'statut' <> 'cree' or q1->>'etat' <> 'propose' then errs := errs+1; raise notice 'KO q1 %', q1; end if;
  if dbl->>'statut' <> 'existant' or dbl->>'id' <> q1->>'id' then errs := errs+1; raise notice 'KO doublon %', dbl; end if;
  if exists (select 1 from r where k = 'numero_accepte') then errs := errs+1; raise notice 'KO numéro accepté'; end if;
  if (select v from r where k = 'vu_avant')::int <> 0 then errs := errs+1; raise notice 'KO vu avant'; end if;
  if (select v from r where k = 'club_vu_par_autre')::int <> 0 then errs := errs+1; raise notice 'KO club vu par autre'; end if;
  if (select v from r where k = 'vu_apres')::int <> 1 then errs := errs+1; raise notice 'KO vu après'; end if;
  if (select v from r where k = 'admin_voit')::int <> 1 then errs := errs+1; raise notice 'KO admin voit'; end if;
  if (select statut from meeting_points where id = ((select v->>'id' from r where k = 'c1'))::uuid) <> 'valide' then
    errs := errs+1; raise notice 'KO validation'; end if;
  begin
    insert into meeting_points (hub_id, label) values ((select id from hubs where join_code='DEMOTENNIS'), 'Kerkstraat 14');
    errs := errs+1; raise notice 'KO trigger numéro';
  exception when check_violation then null; end;
  if has_function_privilege('authenticated', 'trips_note_choix_point()', 'execute') then errs := errs+1; raise notice 'KO revoke trigger'; end if;
  if has_function_privilege('anon', 'propose_meeting_point(uuid,text,text,numeric,numeric,uuid,boolean)', 'execute') then errs := errs+1; raise notice 'KO anon'; end if;
  raise notice 'erreurs: %', errs;
end $$;

-- Un membre simple ne valide pas.
select set_config('request.jwt.claims', json_build_object('sub', :'u3', 'role', 'authenticated')::text, true);
set local role authenticated;
\echo 'Attendu : erreur « Seul un responsable… »'
savepoint a;
select validate_meeting_point(((select v->>'id' from r where k = 'q1'))::uuid);
rollback to savepoint a;
reset role;
rollback;
