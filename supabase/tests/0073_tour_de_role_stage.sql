-- Test 0073 : tour de rôle « Stage ou vacances », allers/retours séparés,
-- et correctif « Aucune autre famille dans ce cercle ». Attendu : « erreurs: 0 ».
begin;
select id as u1 from auth.users where email = 'demo01@mooveee.test' \gset
select household_id as h1 from household_members where user_id = :'u1' limit 1 \gset
select m.hub_id as club from hub_members m where m.user_id = :'u1' and m.validated_at is not null limit 1 \gset
select t.id as trip from trips t where t.household_id = :'h1' and t.activity_id is not null limit 1 \gset

-- Reproduction du bug : un cercle « En démarrage » où u1 est seul, créé
-- après le club (cas réel de deux membres du TC Wimbledon).
insert into hubs (name, kind, join_code, place_label, municipality, owner_id)
values ('A cercle solo test', 'autre', 'TST0073X', 'Ici', 'Waterloo', :'u1') returning id as solo \gset
insert into hub_members (hub_id, user_id, household_id, validated_at) values (:'solo', :'u1', :'h1', now());

-- Deux autres familles du club, chacune avec une activité.
select x.household_id as hb from (select hm2.household_id from hub_members m join household_members hm2 on hm2.user_id = m.user_id
  where m.hub_id = :'club' and m.validated_at is not null and hm2.household_id <> :'h1'
    and exists (select 1 from activities a where a.household_id = hm2.household_id)
  group by 1 order by 1 limit 1) x \gset
select x.household_id as hc from (select hm2.household_id from hub_members m join household_members hm2 on hm2.user_id = m.user_id
  where m.hub_id = :'club' and m.validated_at is not null and hm2.household_id not in (:'h1', :'hb')
    and exists (select 1 from activities a where a.household_id = hm2.household_id)
  group by 1 order by 1 limit 1) x \gset
select user_id as ub from household_members where household_id = :'hb' limit 1 \gset
select user_id as uc from household_members where household_id = :'hc' limit 1 \gset
select id as ab from activities where household_id = :'hb' limit 1 \gset
select id as ac from activities where household_id = :'hc' limit 1 \gset

create temp table r (k text, v text) on commit drop;
grant all on r to authenticated;
create temp table ids (k text, id uuid) on commit drop;
grant all on ids to authenticated;

select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
-- Correctif : le premier cercle proposé est celui qui a d'autres familles.
insert into r select 'premier_cercle', (select (hub_id = :'club')::text || ':' || (other_families >= 2)::text from rotation_my_circles() limit 1);
insert into r select 'solo_compte_zero', (select other_families::text from rotation_my_circles() where hub_id = :'solo');
insert into r select 'familles_club', (select (count(*) >= 2)::text from rotation_candidate_families(:'club'));

-- Stage de 5 jours (week-end inclus), allers et retours séparés, 3 familles.
insert into ids select 'acc', propose_rotation_stage(:'trip', :'club', array[:'hb', :'hc']::uuid[], 'aller_retour',
  current_date + 10, current_date + 14, true);
reset role;

select id as acc from ids where k = 'acc' \gset
insert into r select 'cases', count(*)::text from rotation_occurrences where agreement_id = :'acc';
-- Équilibre : 10 cases pour 3 familles → 4/3/3.
insert into r select 'equilibre', (max(n) - min(n))::text from
  (select driver_household_id, count(*) n from rotation_occurrences where agreement_id = :'acc' group by 1) x;
insert into r select 'familles_tableau', count(distinct driver_household_id)::text from rotation_occurrences where agreement_id = :'acc';
-- Jamais l'aller et le retour du même jour pour la même famille.
insert into r select 'meme_jour', count(*)::text from (select on_date from rotation_occurrences where agreement_id = :'acc'
  group by on_date having count(distinct driver_household_id) < 2) x;

-- Famille B change une case avant d'accepter : l'accord de la famille qui
-- a proposé est remis à zéro.
select set_config('request.jwt.claims', json_build_object('sub', :'ub', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'tableau_visible_b', count(*)::text from rotation_upcoming(:'acc');
select rotation_swap_cell(:'acc', current_date + 10, 'aller', :'hb');
insert into r select 'case_changee', (select (driver_household_id = :'hb')::text from rotation_upcoming(:'acc')
  where on_date = current_date + 10 and direction = 'aller');
select accept_rotation(:'acc', :'ab');
reset role;
insert into r select 'accord_proposant_remis', (select (accepted_at is null)::text from rotation_members where agreement_id = :'acc' and household_id = :'h1');

-- Rien n'est posé tant que toutes n'ont pas accepté.
select set_config('request.jwt.claims', json_build_object('sub', :'uc', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'c_accepte', accept_rotation(:'acc', :'ac');
reset role;
insert into r select 'rien_pose', (select status from rotation_agreements where id = :'acc') || ':'
  || (select count(*) from trip_requests where rotation_agreement_id = :'acc')::text || ':'
  || (select count(*) from rotation_occurrences where agreement_id = :'acc' and state <> 'prevu')::text;

-- La famille qui a proposé accepte le nouveau tableau : accord actif.
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'dernier_accord', accept_rotation(:'acc', (select activity_id from trips where id = :'trip'));
do $$ begin
  perform rotation_swap_cell((select id from ids where k = 'acc'), current_date + 11, 'aller',
    (select household_id from household_members where user_id = auth.uid() limit 1));
  insert into r values ('echange_apres', 'accepte');
exception when others then insert into r values ('echange_apres', 'refuse'); end $$;
reset role;
insert into r select 'cases_traitees', count(*)::text from rotation_occurrences where agreement_id = :'acc' and state = 'prevu';

insert into r select 'anon', has_function_privilege('anon', 'rotation_my_circles()', 'execute')::text
  || has_function_privilege('anon', 'propose_rotation_stage(uuid,uuid,uuid[],text,date,date,boolean)', 'execute')::text
  || has_function_privilege('anon', 'rotation_swap_cell(uuid,date,trip_direction,uuid)', 'execute')::text
  || has_function_privilege('anon', 'rotation_families(uuid)', 'execute')::text
  || has_function_privilege('anon', 'rotation_upcoming(uuid)', 'execute')::text
  || has_function_privilege('anon', 'rotation_overview()', 'execute')::text
  || has_function_privilege('authenticated', 'rotation_stage_table(uuid)', 'execute')::text;

create temp view attendu as select k, v,
  case k
    when 'premier_cercle' then v = 'true:true'
    when 'solo_compte_zero' then v = '0'
    when 'familles_club' then v = 'true'
    when 'cases' then v = '10'
    when 'equilibre' then v = '1'
    when 'familles_tableau' then v = '3'
    when 'meme_jour' then v = '0'
    when 'tableau_visible_b' then v = '10'
    when 'case_changee' then v = 'true'
    when 'accord_proposant_remis' then v = 'true'
    when 'c_accepte' then v = 'en_attente'
    when 'rien_pose' then v = 'propose:0:0'
    when 'dernier_accord' then v = 'actif'
    when 'echange_apres' then v = 'refuse'
    when 'cases_traitees' then v = '0'
    when 'anon' then v = 'falsefalsefalsefalsefalsefalsefalse'
  end as ok from r;
select * from attendu order by k;
select 'erreurs: ' || (count(*) filter (where not ok or ok is null) + greatest(0, 16 - count(*))) from attendu;
rollback;
