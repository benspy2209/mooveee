-- 0045 — Document unique de Stéphane (23/12), étape 1 : « Cercle de
-- confiance » remplace « hub » partout à l'écran. Les noms dans le code et
-- en base restent (hubs, hub_members…).
--
-- - Notifications d'adhésion (0041) réécrites avec le nouveau mot.
-- - notify (0044), point d'entrée unique, remplace encore « hub » dans le
--   titre et le texte, pour tout message qui l'emploierait.
-- - Les notifications déjà reçues sont corrigées.
--
-- Idempotente.

create or replace function texte_cercle(p text)
returns text language sql immutable as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(p,
    'Pacte de Hub', 'Pacte du cercle', 'g'),
    '\mHubs\M', 'Cercles', 'g'),
    '\mHub\M', 'Cercle', 'g'),
    '\mhub(s?)\M', 'cercle\1', 'g')
$$;

revoke execute on function texte_cercle(text) from public, anon, authenticated;

create or replace function notify(
  p_user uuid, p_kind text, p_trip uuid, p_request uuid,
  p_title text, p_body text, p_dedup text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_prevu timestamptz;
  v_montre timestamptz;
  v_body text := p_body;
begin
  if p_trip is not null then
    select scheduled_at into v_prevu from trips where id = p_trip;
    v_montre := trip_time_for_user(p_trip, p_user);
    if v_prevu is not null and v_montre is not null and v_montre <> v_prevu then
      v_body := replace(v_body, brussels_label(v_prevu), brussels_label(v_montre));
    end if;
  end if;
  insert into notifications (user_id, kind, trip_id, request_id, title, body, dedup_key)
  values (p_user, p_kind, p_trip, p_request, texte_cercle(p_title), texte_cercle(v_body), p_dedup)
  on conflict (dedup_key) do nothing;
end
$$;

revoke execute on function notify(uuid, text, uuid, uuid, text, text, text) from public, anon, authenticated;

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
        'Une famille demande à rejoindre votre cercle',
        format('%s demande à rejoindre « %s ». Ouvrez le cercle pour valider ou refuser la demande.',
          coalesce(v_qui, 'Un parent'), coalesce(v_hub, 'votre cercle')),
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
        coalesce(v_hub, 'ce cercle')),
      format('adhesion-ok:%s', new.id))
    on conflict (dedup_key) do nothing;
  end if;
  return new;
end $$;

revoke execute on function notify_hub_membership() from public, anon, authenticated;

update notifications set title = texte_cercle(title), body = texte_cercle(body)
 where title ~* '\mhubs?\M' or body ~* '\mhubs?\M';
