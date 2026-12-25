-- 0048 — Document unique de Stéphane (23/12), étape 1, lot 9 :
-- « invité par » enregistré à chaque entrée dans un cercle.
--
-- Fixé par la base, jamais par le client (un client pourrait sinon
-- s'attribuer n'importe quel parrain) :
--   - créateur du cercle (bootstrap owner)         → 'creation', personne ;
--   - venu par un lien de partage ouvert (0038)    → 'lien', auteur du lien ;
--   - sinon, code d'adhésion saisi ou reçu         → 'code', personne.
-- Lecture : la ligne hub_members, déjà lisible par le foyer et les
-- responsables du cercle (aucune policy nouvelle).
--
-- Idempotente.

alter table hub_members add column if not exists invited_by uuid
  references users(id) on delete set null;
alter table hub_members add column if not exists invited_via text
  check (invited_via is null or invited_via in ('creation', 'lien', 'code'));

create or replace function hub_members_set_invited_by()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_parrain uuid;
begin
  if exists (select 1 from hubs where id = new.hub_id and owner_id = new.user_id) then
    new.invited_via := 'creation';
    new.invited_by := null;
    return new;
  end if;
  select l.created_by into v_parrain
    from share_link_events e join share_links l on l.id = e.link_id
   where e.user_id = new.user_id and l.hub_id = new.hub_id
     and e.kind = 'lien_ouvert'
   order by e.created_at desc
   limit 1;
  new.invited_by := v_parrain;
  new.invited_via := case when v_parrain is null then 'code' else 'lien' end;
  return new;
end $$;

revoke execute on function hub_members_set_invited_by() from public, anon, authenticated;

drop trigger if exists trg_hub_members_invited_by on hub_members;
create trigger trg_hub_members_invited_by
  before insert on hub_members
  for each row execute function hub_members_set_invited_by();

-- Une mise à jour ne peut pas réécrire ces colonnes.
create or replace function hub_members_keep_invited_by()
returns trigger language plpgsql set search_path = public as $$
begin
  new.invited_by := old.invited_by;
  new.invited_via := old.invited_via;
  return new;
end $$;

revoke execute on function hub_members_keep_invited_by() from public, anon, authenticated;

drop trigger if exists trg_hub_members_keep_invited_by on hub_members;
create trigger trg_hub_members_keep_invited_by
  before update of invited_by, invited_via on hub_members
  for each row execute function hub_members_keep_invited_by();
