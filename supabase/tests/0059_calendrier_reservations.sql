-- Test 0059 : la famille 2 voit sa réservation sur le trajet de la
-- famille 1 (prénom du conducteur, cercle) ; la famille 1 ne la voit pas
-- dans cette liste (c'est son propre trajet). Erreurs attendues : 0.
begin;
select u.id as u1 from auth.users u where u.email = 'demo01@mooveee.test' \gset
select u.id as u2 from auth.users u where u.email = 'demo02@mooveee.test' \gset
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
\echo 'Attendu : au moins 1 ligne, avec un prénom de conducteur et un cercle'
select count(*) > 0 as vu, bool_and(driver_first_name is not null and hub_name is not null) as complet
  from my_child_reservations(now() - interval '1 day', now() + interval '60 days');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
\echo 'Attendu : 0 pour le conducteur'
select count(*) from my_child_reservations(now() - interval '1 day', now() + interval '60 days');
rollback;
