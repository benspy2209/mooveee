-- Test 0070 : « Trouver quelqu'un ». Attendu : « erreurs: 0 ».
begin;
select id as u1 from auth.users where email = 'demo01@mooveee.test' \gset
select id as u2 from auth.users where email = 'demo02@mooveee.test' \gset
select id as u3 from auth.users where email = 'demo03@mooveee.test' \gset
select household_id as h1 from household_members where user_id = :'u1' limit 1 \gset
select household_id as h2 from household_members where user_id = :'u2' limit 1 \gset
select id as c1 from children where household_id = :'h1' limit 1 \gset
select first_name as p2 from users where id = :'u2' \gset

insert into trips (household_id, direction, status, scheduled_at, origin_label, destination_label)
values (:'h1', 'aller', 'non_couvert', now() + interval '2 days', 'Domicile', 'Tennis Club des Étangs')
returning id as t \gset
insert into trip_children (trip_id, child_id) values (:'t', :'c1');

create temp table r (k text, v text) on commit drop;
grant all on r to authenticated;

-- Le parent publie son besoin ; un double appui ne crée rien de plus.
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
select publish_need(:'t') as n \gset
insert into r select 'double_appui', (publish_need(:'t') = :'n')::text;
reset role;
insert into r select 'notif_cercle', (count(*) > 0)::text from notifications
 where kind = 'besoin_cercle' and user_id = :'u2';
insert into r select 'pas_notif_foyer', (count(*) = 0)::text from notifications
 where kind = 'besoin_cercle' and user_id = :'u1';
insert into r select 'pas_de_prenom', (count(*) = 0)::text from notifications n
 where kind = 'besoin_cercle' and body like '%' || (select first_name from children where id = :'c1') || '%';

-- Une famille du cercle voit la demande, sans prénom d'enfant ni domicile.
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'visible', (count(*) = 1)::text from needs_for_me() where need_id = :'n';
insert into r select 'lieu_public', place_label from needs_for_me() where need_id = :'n';
insert into r select 'select_direct', (count(*) = 0)::text from trip_needs where id = :'n';
select offer_for_need(:'n');
insert into r select 'mon_offre', my_offer_status from needs_for_me() where need_id = :'n';
reset role;
insert into r select 'statut_trouve', status from trip_needs where id = :'n';
insert into r select 'notif_parent', (count(*) > 0)::text from notifications
 where kind = 'besoin_reponse' and user_id = :'u1';

-- Une deuxième famille répond aussi.
select set_config('request.jwt.claims', json_build_object('sub', :'u3', 'role', 'authenticated')::text, true);
set local role authenticated;
select offer_for_need(:'n');
reset role;

-- Rien n'est confirmé : aucun conducteur posé.
insert into r select 'rien_avant_accord', (driver_id is null and covered_by_trip_id is null)::text from trips where id = :'t';

-- Le parent voit les réponses et accepte la première.
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into r select 'reponses', count(*)::text from need_offers_for_trip(:'t');
select offer_id as o from need_offers_for_trip(:'t') where driver_first_name = :'p2' \gset
select accept_need_offer(:'o') as dt \gset
reset role;

insert into r select 'trajet_parent', status || '|' || (covered_by_trip_id = :'dt')::text from trips where id = :'t';
insert into r select 'trajet_conducteur', (household_id = :'h2' and driver_id = :'u2' and status = 'couvert')::text from trips where id = :'dt';
insert into r select 'enfant_rattache', (count(*) = 1)::text from trip_children where trip_id = :'dt' and child_id = :'c1';
insert into r select 'besoin_confirme', status from trip_needs where id = :'n';
insert into r select 'autre_offre_fermee', status from trip_need_offers
 where need_id = :'n' and driver_id = :'u3';
insert into r select 'resa_parent', (count(*) = 1)::text from trip_requests
 where trip_id = :'dt' and child_id = :'c1' and status = 'accepte';

-- Le conducteur se désiste : le trajet du parent redevient à organiser.
update trips set driver_id = null, status = 'non_couvert' where id = :'dt';
insert into r select 'rouvert', status || '|' || (covered_by_trip_id is null)::text from trips where id = :'t';
insert into r select 'recherche_rouverte', status from trip_needs where id = :'n';

-- Un étranger au cercle ne peut pas répondre.
select id as u_hors from auth.users u where not exists (
  select 1 from hub_members hm join household_members m on m.user_id = hm.user_id
   where m.user_id = u.id and hm.hub_id in (
     select hm2.hub_id from hub_members hm2 join household_members m2 on m2.user_id = hm2.user_id
      where m2.household_id = :'h1'))
  and exists (select 1 from household_members where user_id = u.id) limit 1 \gset
select set_config('request.jwt.claims', json_build_object('sub', :'u_hors', 'role', 'authenticated')::text, true);
set local role authenticated;
do $$ begin
  perform offer_for_need((select id from trip_needs order by created_at desc limit 1));
  insert into r values ('etranger', 'accepte');
exception when others then insert into r values ('etranger', 'refuse'); end $$;
insert into r select 'etranger_voit', count(*)::text from needs_for_me();
reset role;

insert into r select 'anon', (has_function_privilege('anon', 'publish_need(uuid)', 'execute')
  or has_function_privilege('anon', 'needs_for_me()', 'execute')
  or has_function_privilege('anon', 'offer_for_need(uuid)', 'execute')
  or has_function_privilege('anon', 'accept_need_offer(uuid)', 'execute')
  or has_function_privilege('anon', 'need_offers_for_trip(uuid)', 'execute')
  or has_function_privilege('authenticated', 'households_common_hub(uuid,uuid)', 'execute')
  or has_function_privilege('authenticated', 'trips_need_sync()', 'execute'))::text;

create temp view attendu as
select k, v, case k
  when 'double_appui' then v = 'true'
  when 'notif_cercle' then v = 'true'
  when 'pas_notif_foyer' then v = 'true'
  when 'pas_de_prenom' then v = 'true'
  when 'visible' then v = 'true'
  when 'lieu_public' then v = 'Tennis Club des Étangs'
  when 'select_direct' then v = 'true'
  when 'mon_offre' then v = 'propose'
  when 'statut_trouve' then v = 'trouve'
  when 'notif_parent' then v = 'true'
  when 'rien_avant_accord' then v = 'true'
  when 'reponses' then v = '2'
  when 'trajet_parent' then v = 'couvert|true'
  when 'trajet_conducteur' then v = 'true'
  when 'enfant_rattache' then v = 'true'
  when 'besoin_confirme' then v = 'confirme'
  when 'autre_offre_fermee' then v = 'ferme'
  when 'resa_parent' then v = 'true'
  when 'rouvert' then v = 'non_couvert|true'
  when 'recherche_rouverte' then v = 'recherche'
  when 'etranger' then v = 'refuse'
  when 'etranger_voit' then v = '0'
  when 'anon' then v = 'false'
end as ok from r;
select * from attendu order by k;
select 'erreurs: ' || count(*) filter (where ok is not true) from attendu;
rollback;
