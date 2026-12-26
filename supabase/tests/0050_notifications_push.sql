-- Test 0050 : abonnements push isolés par compte, endpoint qui change de
-- propriétaire sans doublon, trigger qui n'empêche jamais une notification.
-- Erreurs attendues : 1 (insertion au nom d'un autre compte). Tout est annulé.
begin;
select u.id as u1 from auth.users u where u.email = 'demo01@mooveee.test' \gset
select u.id as u2 from auth.users u where u.email = 'demo02@mooveee.test' \gset

\echo 'Attendu : demo01 enregistre son téléphone → 1'
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
select enregistrer_appareil_push('https://push.example/abc', 'cle', 'secret');
select count(*) as mes_appareils from push_subscriptions;

\echo 'Attendu : demo02 ne voit pas l’appareil de demo01 → 0'
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
select count(*) as vus_par_demo02 from push_subscriptions;

\echo 'Attendu : ERREUR, insertion au nom de demo01 refusée par la RLS'
savepoint s1;
insert into push_subscriptions (user_id, endpoint, p256dh, auth) values (:'u1', 'https://push.example/x', 'k', 'a');
rollback to s1;

\echo 'Attendu : le même navigateur, réabonné par demo02, change de propriétaire → demo02 1, total 1'
select enregistrer_appareil_push('https://push.example/abc', 'cle2', 'secret2');
select count(*) as appareils_demo02 from push_subscriptions;
reset role;
select count(*) as total_endpoint from push_subscriptions where endpoint = 'https://push.example/abc';

\echo 'Attendu : endpoint non https refusé'
select set_config('request.jwt.claims', json_build_object('sub', :'u2', 'role', 'authenticated')::text, true);
set local role authenticated;
savepoint s2;
do $$ begin perform enregistrer_appareil_push('http://x', 'k', 'a'); raise notice 'ECHEC : accepté'; exception when others then raise notice 'refusé : %', sqlerrm; end $$;
rollback to s2;
reset role;

\echo 'Attendu : sans URL configurée, la notification est créée et rien n’est mis en file → 1, 0'
select count(*) as file_avant from net.http_request_queue \gset
select notify(:'u2', 'message', null, null, 'Test', 'Corps', 'test-push-1');
select count(*) as notif_creee from notifications where dedup_key = 'test-push-1';
select count(*) - :'file_avant'::int as en_file from net.http_request_queue;

\echo 'Attendu : avec une URL, un appel est mis en file pour demo02 (abonné) et aucun pour demo01 (sans appareil) → 1, 0'
update app_settings set value = to_jsonb('https://fonction.example/send-push'::text) where key = 'push_function_url';
select count(*) as file_avant from net.http_request_queue \gset
select notify(:'u2', 'message', null, null, 'Test', 'Corps', 'test-push-2');
select count(*) - :'file_avant'::int as en_file_demo02 from net.http_request_queue;
select count(*) as file_avant from net.http_request_queue \gset
select notify(:'u1', 'message', null, null, 'Test', 'Corps', 'test-push-3');
select count(*) - :'file_avant'::int as en_file_demo01 from net.http_request_queue;

\echo 'Attendu : effacement du compte → appareils supprimés en cascade → 0'
select erase_user(:'u2');
select count(*) as apres_effacement from push_subscriptions where user_id = :'u2';

rollback;
