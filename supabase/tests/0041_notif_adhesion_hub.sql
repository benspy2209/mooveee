-- Test 0041 : notification aux responsables à la demande d'adhésion,
-- au parent à la validation. Tout est annulé en fin de test.
begin;
with h as (select hm.hub_id from hub_members hm join auth.users u on u.id = hm.user_id
            where u.email = 'demo01@mooveee.test' and hm.is_admin limit 1),
     c as (select u.id uid, m.household_id from auth.users u
             join household_members m on m.user_id = u.id
            where u.email like 'demo%@mooveee.test'
              and u.id not in (select user_id from hub_members where hub_id = (select hub_id from h))
            limit 1)
insert into hub_members (hub_id, user_id, household_id)
select (select hub_id from h), uid, household_id from c;

\echo 'Attendu : au moins 1 notification adhesion_hub_demandee pour demo01'
select count(*) as demandees from notifications n join auth.users u on u.id = n.user_id
 where n.kind = 'adhesion_hub_demandee' and u.email = 'demo01@mooveee.test';

update hub_members set validated_at = now()
 where id = (select id from hub_members where validated_at is null order by joined_at desc limit 1);

\echo 'Attendu : 1 notification adhesion_hub_validee'
select count(*) as validees from notifications where kind = 'adhesion_hub_validee';
rollback;
