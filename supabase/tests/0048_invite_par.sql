-- Test 0048 : « invité par » posé par la base. Tout est annulé.
begin;
select 'aae623d3-88fc-42e8-964a-b0125e54309d' as hub \gset
select u.id as u1 from auth.users u where u.email = 'demo01@mooveee.test' \gset
select u.id as u3, m.household_id as h3 from auth.users u join household_members m on m.user_id = u.id where u.email = 'demo11@mooveee.test' \gset
select u.id as u4, m.household_id as h4 from auth.users u join household_members m on m.user_id = u.id where u.email = 'demo13@mooveee.test' \gset

-- demo01 crée un lien, demo11 l'ouvre puis demande à entrer.
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
select create_share_link(:'hub', null, 'whatsapp') as jeton \gset
select set_config('request.jwt.claims', json_build_object('sub', :'u3', 'role', 'authenticated')::text, true);
select record_share_link_event(:'jeton', 'lien_ouvert');
insert into hub_members (hub_id, user_id, household_id) values (:'hub', :'u3', :'h3');
-- demo13 entre par le code et tente de se donner un parrain.
select set_config('request.jwt.claims', json_build_object('sub', :'u4', 'role', 'authenticated')::text, true);
insert into hub_members (hub_id, user_id, household_id, invited_by, invited_via) values (:'hub', :'u4', :'h4', :'u3', 'lien');
reset role;

\echo 'Attendu : demo11 → lien par demo01 (t) ; demo13 → code, personne'
select (select email from auth.users where id = m.user_id) as qui, m.invited_via,
       m.invited_by = :'u1' as par_demo01, m.invited_by is null as sans_parrain
  from hub_members m where m.hub_id = :'hub' and m.user_id in (:'u3', :'u4') order by 1;
rollback;
