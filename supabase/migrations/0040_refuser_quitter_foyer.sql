-- 0040 — Deck V3, planche 03 (comparaison docs/15)
--
-- « Un co-responsable n'est jamais ajouté sans son accord » : il peut donc
-- aussi REFUSER l'invitation, et QUITTER un foyer qu'il a rejoint.
--
-- Quitter est refusé, avec une explication, dans deux cas où partir
-- laisserait quelqu'un dans l'embarras :
-- - la personne conduit un trajet à venir non annulé (des familles
--   comptent sur elle) : elle se retire d'abord de ces trajets ;
-- - elle est le seul responsable d'un foyer qui garde d'autres membres :
--   elle nomme d'abord un autre responsable.
-- Le dernier membre d'un foyer ne « quitte » pas : c'est une suppression
-- de compte, faite par l'opérateur (erase_user, 0021).
--
-- En partant, la personne quitte aussi les hubs où elle représentait ce
-- foyer. Enfants, activités, trajets et historique d'entraide restent au
-- foyer : rien n'est effacé.
--
-- Idempotente.

alter table household_invitations drop constraint if exists household_invitations_status_check;
alter table household_invitations add constraint household_invitations_status_check
  check (status in ('en_attente', 'acceptee', 'revoquee', 'refusee'));

create or replace function decline_household_invitation(p_token text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_email text;
begin
  if auth.uid() is null then
    raise exception 'Connectez-vous pour répondre à cette invitation.';
  end if;
  select email into v_email from auth.users where id = auth.uid();
  update household_invitations
     set status = 'refusee'
   where token = p_token and status = 'en_attente'
     and lower(email) = lower(v_email);
  if not found then
    raise exception 'Invitation introuvable pour ce compte.';
  end if;
end $$;

revoke execute on function decline_household_invitation(text) from public, anon;
grant execute on function decline_household_invitation(text) to authenticated;

create or replace function leave_household(p_household uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me household_members%rowtype;
  v_autres int;
  v_autres_admins int;
begin
  select * into v_me from household_members
   where household_id = p_household and user_id = auth.uid();
  if not found then
    raise exception 'Vous ne faites pas partie de ce foyer.';
  end if;

  select count(*), count(*) filter (where is_admin)
    into v_autres, v_autres_admins
    from household_members
   where household_id = p_household and user_id <> auth.uid();

  if v_autres = 0 then
    raise exception 'Vous êtes le dernier membre de ce foyer. Pour partir, demandez la suppression de votre compte depuis « Signaler un problème ».';
  end if;
  if v_me.is_admin and v_autres_admins = 0 then
    raise exception 'Nommez d’abord un autre responsable du foyer.';
  end if;
  if exists (
    select 1 from trips
     where driver_id = auth.uid() and status <> 'annule' and scheduled_at > now()) then
    raise exception 'Vous conduisez encore des trajets à venir : retirez-vous d’abord de ces trajets.';
  end if;

  delete from hub_members
   where user_id = auth.uid() and household_id = p_household;
  delete from household_members
   where household_id = p_household and user_id = auth.uid();
end $$;

revoke execute on function leave_household(uuid) from public, anon;
grant execute on function leave_household(uuid) to authenticated;
