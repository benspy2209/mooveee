-- 0032 — Invitation de l'autre adulte du foyer, de bout en bout
--
-- Avant : l'invitation créait une ligne, n'envoyait rien et n'avait pas
-- d'écran d'acceptation (docs/09, « existe à moitié »). Priorité validée
-- par le porteur le 30/10 ; planches 3 et 5.
--
-- Fonctionnement, sans service d'e-mail :
-- - chaque invitation porte un jeton aléatoire et expire après 7 jours ;
-- - l'administrateur partage le lien lui-même (WhatsApp, SMS) ;
-- - l'invité se connecte AVEC L'ADRESSE INVITÉE et accepte : c'est son
--   geste, jamais celui de l'administrateur (règle « l'entrée dans un
--   foyer est un acte volontaire ») ;
-- - un lien transféré à quelqu'un d'autre ne sert à rien : l'adresse de
--   la personne connectée doit être celle de l'invitation.
--
-- Idempotente.

alter table household_invitations
  add column if not exists token text not null
    default replace(gen_random_uuid()::text, '-', ''),
  add column if not exists expires_at timestamptz not null
    default now() + interval '7 days',
  add column if not exists accepted_at timestamptz;

create unique index if not exists household_invitations_token_unique
  on household_invitations (token);

-- L'administrateur peut retirer une invitation en attente.
drop policy if exists hi_admin_delete on household_invitations;
create policy hi_admin_delete on household_invitations for delete
  using (household_id in (select auth_admin_household_ids()));

-- L'invitation naît en attente : l'administrateur ne peut pas la créer
-- déjà « acceptée » (règle : l'insert verrouille les colonnes d'état).
drop policy if exists hi_admin_insert on household_invitations;
create policy hi_admin_insert on household_invitations for insert
  with check (
    household_id in (select auth_admin_household_ids())
    and invited_by = auth.uid()
    and status = 'en_attente'
    and accepted_at is null
  );

-- --- Aperçu de l'invitation, pour l'invité seulement -------------------
-- Ne renvoie rien si l'adresse connectée n'est pas l'adresse invitée :
-- un jeton intercepté ne révèle ni le nom du foyer ni l'invitant.
create or replace function household_invitation_preview(p_token text)
returns table (household_name text, inviter_first_name text,
               expired boolean, already_in_household boolean)
language sql stable security definer set search_path = public as $$
  select h.name, u.first_name,
         i.expires_at < now(),
         exists (select 1 from household_members where user_id = auth.uid())
  from household_invitations i
  join households h on h.id = i.household_id
  left join users u on u.id = i.invited_by
  where i.token = p_token
    and i.status = 'en_attente'
    and lower(i.email) = lower((select email from auth.users where id = auth.uid()))
$$;

-- --- Acceptation : le geste de l'invité ----------------------------------
create or replace function accept_household_invitation(p_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  inv household_invitations%rowtype;
  v_email text;
begin
  if auth.uid() is null then
    raise exception 'Connectez-vous pour accepter cette invitation.';
  end if;
  select email into v_email from auth.users where id = auth.uid();

  select * into inv from household_invitations
  where token = p_token and status = 'en_attente'
  for update;
  if not found or lower(inv.email) <> lower(v_email) then
    raise exception 'Invitation introuvable pour ce compte. Connectez-vous avec l’adresse qui a été invitée.';
  end if;
  if inv.expires_at < now() then
    raise exception 'Cette invitation a expiré. Demandez un nouveau lien.';
  end if;
  if exists (select 1 from household_members where user_id = auth.uid()) then
    raise exception 'Vous faites déjà partie d’un foyer.';
  end if;
  if not exists (select 1 from users where id = auth.uid()) then
    raise exception 'Terminez d’abord votre profil.';
  end if;

  insert into household_members (household_id, user_id, role, is_admin)
  values (inv.household_id, auth.uid(), inv.role, false)
  on conflict do nothing;

  update household_invitations
     set status = 'acceptee', accepted_at = now()
   where id = inv.id;

  return inv.household_id;
end
$$;

revoke execute on function household_invitation_preview(text) from public, anon;
revoke execute on function accept_household_invitation(text) from public, anon;
grant execute on function household_invitation_preview(text) to authenticated;
grant execute on function accept_household_invitation(text) to authenticated;
