-- Test 0051 : seules les alertes importantes passent en file e-mail, le
-- parent peut couper ses e-mails (pour lui seul), rien ne bloque une
-- notification. Erreurs attendues : 0. Tout est annulé.
begin;
select u.id as u1 from auth.users u where u.email = 'demo01@mooveee.test' \gset
select u.id as u2 from auth.users u where u.email = 'demo02@mooveee.test' \gset
update app_settings set value = 'null'::jsonb where key = 'email_function_url';

\echo 'Attendu : une demande reçue passe en file → en_file'
select notify(:'u1', 'demande_recue', null, null, 'Une famille demande une place', 'Corps', 'test-mail-1');
select email_status from notifications where dedup_key = 'test-mail-1';

\echo 'Attendu : un simple message reste hors e-mail → non_envoye'
select notify(:'u1', 'message', null, null, 'Nouveau message', 'Corps', 'test-mail-2');
select email_status from notifications where dedup_key = 'test-mail-2';

\echo 'Attendu : demo01 coupe ses e-mails, demo02 pas touché → f, t'
select set_config('request.jwt.claims', json_build_object('sub', :'u1', 'role', 'authenticated')::text, true);
set local role authenticated;
select changer_alertes_email(false);
reset role;
select (select alertes_email from users where id = :'u1') as demo01,
       (select alertes_email from users where id = :'u2') as demo02;

\echo 'Attendu : après coupure, une demande reçue reste créée mais hors file → 1, non_envoye'
select notify(:'u1', 'demande_recue', null, null, 'Une autre demande', 'Corps', 'test-mail-3');
select count(*) as creee, max(email_status) as statut from notifications where dedup_key = 'test-mail-3';

\echo 'Attendu : anon ne peut pas changer une préférence → f ; trigger non appelable → f'
select has_function_privilege('anon', 'changer_alertes_email(boolean)', 'execute') as anon_peut,
       has_function_privilege('authenticated', 'notification_email()', 'execute') as auth_trigger;
rollback;
