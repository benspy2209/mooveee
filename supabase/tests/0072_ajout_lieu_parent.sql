-- Test 0072 : ajout d'un lieu par un parent. Attendu : « erreurs: 0 ».
begin;
select id as u1 from auth.users where email = 'demo01@mooveee.test' \gset
select id as u2 from auth.users where email = 'demo02@mooveee.test' \gset
select household_id as h1 from household_members where user_id = :'u1' limit 1 \gset

create temp table r (k text, v text) on commit drop;
grant all on r to authenticated;
create temp table ids (k text, id uuid) on commit drop;
grant all on ids to authenticated;

-- Foyer 1 : ajoute « Nausicaa » (piscine) à un endroit sans autre lieu.
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into ids select 'p', (add_parent_place('Nausicaa test72', array['Piscine de Waterloo test72', 'NAUSICAA test72'],
  'piscine', 'Rue Théophile Delbar, Waterloo', 49.9001, 3.9001, 'https://www.nausicaa.example',
  false, 'Waterloo', '1410') ->> 'id')::uuid;
insert into r select 'insert', label || '|' || visibility || '|' || array_to_string(aliases, ',') || '|' || place_type
  from places where id = (select id from ids where k = 'p');
insert into r select 'favori_auto', count(*)::text from household_places
  where household_id = :'h1' and place_id = (select id from ids where k = 'p');
insert into r select 'cherche_foyer', (select label from rechercher_annuaire('piscine waterloo test72', 49.9, 3.9) limit 1);
do $$ begin
  perform add_parent_place('Club', '{}', 'club_sport', 'rue des Lilas 12, Waterloo', 49.95, 3.95, null);
  insert into r values ('numero', 'accepte');
exception when check_violation then insert into r values ('numero', 'refuse'); end $$;
do $$ begin
  perform add_parent_place('Club test72', '{}', 'club_sport', 'Rue des Lilas, Waterloo', 49.95, 3.95, 'http://site.example');
  insert into r values ('http', 'accepte');
exception when invalid_parameter_value then insert into r values ('http', 'refuse'); end $$;
reset role;

-- Foyer 2 : ne voit pas le lieu privé.
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'invisible_recherche', count(*)::text from rechercher_annuaire('Nausicaa test72', 49.9, 3.9);
insert into r select 'invisible_select', count(*)::text from places where id = (select id from ids where k = 'p');
-- Ajoute le même lieu à 40 m : doublon détecté, rien n'est créé.
insert into r select 'doublon', (x ->> 'doublon') || '|' || (x ->> 'label') || '|' || ((x ->> 'id')::uuid = (select id from ids where k = 'p'))::text
  from (select add_parent_place('Piscine communale test72', '{}', 'piscine', 'Rue Théophile Delbar, Waterloo',
          49.90046, 3.9001, null) as x) s;
-- « Oui, c'est ce lieu » : le foyer 2 le choisit, il devient visible par tous.
insert into household_places (household_id, place_id)
  select household_id, (select id from ids where k = 'p') from household_members where user_id = :'u2' limit 1;
insert into r select 'visible_apres_choix', count(*)::text from rechercher_annuaire('Nausicaa test72', 49.9, 3.9);
-- « Non, c'est un autre lieu » : création forcée.
insert into r select 'force', (add_parent_place('Piscine communale test72', '{}', 'piscine', 'Rue Théophile Delbar, Waterloo',
  49.90046, 3.9001, null, true) ->> 'doublon');
reset role;

insert into r select 'public', visibility from places where id = (select id from ids where k = 'p');
insert into r select 'site_non_valide', coalesce(website_validated_at::text, 'null') from places where id = (select id from ids where k = 'p');
insert into r select 'anon', has_function_privilege('anon',
    'add_parent_place(text,text[],text,text,double precision,double precision,text,boolean,text,text,uuid)', 'execute')::text
  || has_function_privilege('anon', 'rechercher_annuaire(text,numeric,numeric)', 'execute')::text
  || has_function_privilege('authenticated', 'places_choix_deuxieme_famille()', 'execute')::text;

create temp view attendu as
select k, v,
  case k
    when 'insert' then v = 'Nausicaa test72|household|Piscine de Waterloo test72|piscine'
    when 'favori_auto' then v = '1'
    when 'cherche_foyer' then v = 'Nausicaa test72'
    when 'numero' then v = 'refuse'
    when 'http' then v = 'refuse'
    when 'invisible_recherche' then v = '0'
    when 'invisible_select' then v = '0'
    when 'doublon' then v = 'true|Nausicaa test72|true'
    when 'visible_apres_choix' then v = '1'
    when 'force' then v = 'false'
    when 'public' then v = 'public'
    when 'site_non_valide' then v = 'null'
    when 'anon' then v = 'falsefalsefalse'
  end as ok
from r;
select * from attendu order by k;
select 'erreurs: ' || (count(*) filter (where ok is not true)
  + 13 - count(*)) from attendu;
rollback;
