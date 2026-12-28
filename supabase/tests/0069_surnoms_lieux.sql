-- Test 0069 : surnoms de lieux. Attendu : « erreurs: 0 ».
begin;
select id as u1 from auth.users where email = 'demo01@mooveee.test' \gset
select id as u2 from auth.users where email = 'demo02@mooveee.test' \gset
select household_id as h1 from household_members where user_id = :'u1' limit 1 \gset

insert into places (label, external_place_id, lat, lng, municipality, created_by)
values ('Royal Waterloo Hockey Club', 'test:watducks69', 50.70, 4.40, 'Waterloo', :'u1')
returning id as p \gset
insert into household_places (household_id, place_id) values (:'h1', :'p');

create temp table r (k text, v text) on commit drop;
grant all on r to authenticated;

select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'ajout', array_to_string(add_place_alias(:'p', '  Watducks '), ',');
insert into r select 'doublon', array_to_string(add_place_alias(:'p', 'WAT-DUCKS'), ',');
insert into r select 'cherche_deux_mots', (select label || '|' || coalesce(surnom,'') from rechercher_annuaire('wat ducks', 50.7, 4.4) where external_place_id = 'test:watducks69');
insert into r select 'cherche_nom', (select coalesce(surnom,'-') from rechercher_annuaire('Hockey Club', 50.7, 4.4) where external_place_id = 'test:watducks69');
do $$ begin
  perform add_place_alias((select id from places where external_place_id='test:watducks69'), 'rue des Lilas 12');
  insert into r values ('numero', 'accepte');
exception when check_violation then insert into r values ('numero', 'refuse'); end $$;
reset role;

select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
do $$ begin
  perform add_place_alias((select id from places where external_place_id='test:watducks69'), 'Les canards');
  insert into r values ('etranger', 'accepte');
exception when insufficient_privilege then insert into r values ('etranger', 'refuse'); end $$;
reset role;

insert into r select 'anon', has_function_privilege('anon', 'add_place_alias(uuid,text)', 'execute')::text
  || has_function_privilege('anon', 'rechercher_annuaire(text,numeric,numeric)', 'execute')::text;

select k, v,
  case k
    when 'ajout' then v = 'Watducks'
    when 'doublon' then v = 'Watducks'
    when 'cherche_deux_mots' then v = 'Royal Waterloo Hockey Club|Watducks'
    when 'cherche_nom' then v = '-'
    when 'numero' then v = 'refuse'
    when 'etranger' then v = 'refuse'
    when 'anon' then v = 'falsefalse'
  end as ok
from r order by k;
select 'erreurs: ' || count(*) filter (where not ok) from (
  select case k
    when 'ajout' then v = 'Watducks'
    when 'doublon' then v = 'Watducks'
    when 'cherche_deux_mots' then v = 'Royal Waterloo Hockey Club|Watducks'
    when 'cherche_nom' then v = '-'
    when 'numero' then v = 'refuse'
    when 'etranger' then v = 'refuse'
    when 'anon' then v = 'falsefalse'
  end as ok from r) x;
rollback;
