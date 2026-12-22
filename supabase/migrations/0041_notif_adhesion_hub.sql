-- 0041 — Retour de Stéphane du 22/12 (bug 3)
--
-- Une famille qui demande à rejoindre un hub n'apparaissait que dans la
-- page du hub : si aucun responsable n'allait voir, le parent attendait
-- sans réponse. Désormais :
-- - chaque responsable validé du hub reçoit une notification à la
--   demande (insertion d'une adhésion non validée) ;
-- - le parent reçoit une notification quand sa demande est validée.
--
-- La notification ne porte que le prénom du demandeur et le nom du hub :
-- aucun téléphone, aucun enfant (interdit 9). La validation reste un
-- geste humain du responsable : rien n'est accepté automatiquement.
--
-- Idempotente.

alter table notifications add column if not exists hub_id uuid
  references hubs(id) on delete cascade;

alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'demande_recue', 'demande_acceptee', 'demande_refusee', 'demande_annulee',
  'trajet_annule', 'trajet_bientot', 'discussion_ouverte', 'proposition',
  'message', 'demande_expiree', 'evenement_trajet',
  'adhesion_hub_demandee', 'adhesion_hub_validee'));

create or replace function notify_hub_membership()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_hub   text;
  v_qui   text;
  m       record;
begin
  select name into v_hub from hubs where id = new.hub_id;

  if tg_op = 'INSERT' and new.validated_at is null then
    select first_name into v_qui from users where id = new.user_id;
    for m in
      select user_id from hub_members
       where hub_id = new.hub_id and is_admin and validated_at is not null
         and user_id <> new.user_id
    loop
      insert into notifications (user_id, kind, hub_id, title, body, dedup_key)
      values (m.user_id, 'adhesion_hub_demandee', new.hub_id,
        'Une famille demande à rejoindre votre hub',
        format('%s demande à rejoindre « %s ». Ouvrez le hub pour valider ou refuser la demande.',
          coalesce(v_qui, 'Un parent'), coalesce(v_hub, 'votre hub')),
        format('adhesion:%s:%s', new.id, m.user_id))
      on conflict (dedup_key) do nothing;
    end loop;
    return new;
  end if;

  if tg_op = 'UPDATE' and old.validated_at is null and new.validated_at is not null
     and not new.is_admin then
    insert into notifications (user_id, kind, hub_id, title, body, dedup_key)
    values (new.user_id, 'adhesion_hub_validee', new.hub_id,
      'Votre demande est acceptée',
      format('Vous faites maintenant partie de « %s ». Vous pouvez y publier vos trajets et demander des places.',
        coalesce(v_hub, 'ce hub')),
      format('adhesion-ok:%s', new.id))
    on conflict (dedup_key) do nothing;
  end if;
  return new;
end $$;

revoke execute on function notify_hub_membership() from public, anon, authenticated;

drop trigger if exists hub_members_notify on hub_members;
create trigger hub_members_notify
  after insert or update of validated_at on hub_members
  for each row execute function notify_hub_membership();
