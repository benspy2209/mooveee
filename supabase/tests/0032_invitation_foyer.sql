-- Test de 0032 sur la base locale (données de seed.sql).
-- psql postgresql://postgres:postgres@127.0.0.1:55322/postgres -f supabase/tests/0032_invitation_foyer.sql
-- Attendu : apercu vide et refus pour un autre compte ; apercu et
-- acceptation pour l'invite ; deuxieme acceptation refusee ; jeton
-- d'invitation non lisible par l'invite avant d'etre membre.
\set ON_ERROR_STOP 0
select id as intrus from auth.users where email = 'demo02@mooveee.test' \gset
select id as invite from auth.users where email = 'demo19@mooveee.test' \gset
begin; set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'intrus', 'role', 'authenticated')::text, true);
select 'apercu_intrus=' || count(*) from household_invitation_preview('demoinvitationfoyer');
select accept_household_invitation('demoinvitationfoyer');
rollback;
begin; set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :'invite', 'role', 'authenticated')::text, true);
select 'lit_invitations_avant=' || count(*) from household_invitations;
select 'apercu_invite=' || household_name || ' par ' || inviter_first_name from household_invitation_preview('demoinvitationfoyer');
select 'accepte=' || (accept_household_invitation('demoinvitationfoyer') is not null);
select 'membre=' || count(*) from household_members where user_id = :'invite';
select 'admin=' || bool_or(is_admin) from household_members where user_id = :'invite';
select accept_household_invitation('demoinvitationfoyer');
rollback;
