-- 0050 — Lot 0 de l'étape 2 : les notifications arrivent sur le téléphone
-- (Web Push), même application fermée.
--
-- 1. push_subscriptions : un abonnement par appareil, créé par le parent
--    lui-même depuis l'application (acte volontaire, retirable à tout
--    moment). Aucune donnée d'enfant ; l'adresse d'envoi (endpoint) et
--    les clés de chiffrement fournies par le navigateur, rien d'autre.
-- 2. Chaque notification insérée déclenche l'envoi par la fonction Edge
--    send-push, appelée par pg_net. Pas de secret partagé : la fonction
--    n'envoie qu'une notification réelle, récente (10 min), pas encore
--    poussée, et seulement aux appareils de son destinataire. L'appeler
--    à la main ne permet donc ni d'écrire un message ni de viser
--    quelqu'un d'autre. Le contenu est chiffré pour l'appareil : le
--    service de push d'Apple ou de Google ne le lit pas.
-- 3. L'URL de la fonction vit dans app_settings (push_function_url). En
--    local elle reste nulle : aucun appel, rien ne casse.
-- 4. RGPD : abonnements effacés avec l'utilisateur (cascade), inclus dans
--    l'export des données. Traitement à ajouter à l'AIPD.
--
-- Idempotente.

create extension if not exists pg_net;

-- --- 1. Abonnements par appareil ----------------------------------------
create table if not exists push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references users(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now(),
  last_success_at timestamptz
);

create index if not exists push_subscriptions_user on push_subscriptions (user_id);

alter table push_subscriptions enable row level security;

-- Les tables ne reçoivent plus de droits par défaut (0021) : explicites,
-- et jamais pour anon. Pas d'update.
revoke all on push_subscriptions from anon;
grant select, insert, delete on push_subscriptions to authenticated;
-- La fonction send-push (service_role) lit les appareils, note le dernier
-- envoi réussi et supprime les abonnements expirés.
grant select, update, delete on push_subscriptions to service_role;

drop policy if exists push_subscriptions_select on push_subscriptions;
create policy push_subscriptions_select on push_subscriptions
  for select to authenticated using (user_id = auth.uid());

-- Auto-insertion : user_id verrouillé sur l'appelant.
drop policy if exists push_subscriptions_insert on push_subscriptions;
create policy push_subscriptions_insert on push_subscriptions
  for insert to authenticated with check (user_id = auth.uid() and last_success_at is null);

drop policy if exists push_subscriptions_delete on push_subscriptions;
create policy push_subscriptions_delete on push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

-- Pas de policy update : un appareil se réabonne par suppression puis
-- insertion (voir enregistrer_appareil_push).

-- Un même navigateur peut avoir été abonné par un autre compte (téléphone
-- partagé dans le foyer) : l'endpoint change de propriétaire, jamais de
-- doublon. security definer car la ligne de l'autre compte est invisible.
create or replace function enregistrer_appareil_push(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Connectez-vous pour recevoir les alertes.';
  end if;
  if coalesce(p_endpoint, '') !~ '^https://' or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'Abonnement du navigateur incomplet.';
  end if;
  delete from push_subscriptions where endpoint = p_endpoint;
  insert into push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth);
end
$$;

revoke execute on function enregistrer_appareil_push(text, text, text) from public, anon;
grant execute on function enregistrer_appareil_push(text, text, text) to authenticated;

-- --- 2. Suivi de l'envoi sur la notification -----------------------------
alter table notifications add column if not exists push_sent_at timestamptz;

insert into app_settings (key, value, description)
values ('push_function_url', 'null'::jsonb,
        'URL de la fonction Edge send-push. Nulle = aucun envoi (local).')
on conflict (key) do nothing;

create or replace function notification_push()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_url text;
begin
  select value #>> '{}' into v_url from app_settings where key = 'push_function_url';
  if v_url is null or v_url = '' then return new; end if;
  if not exists (select 1 from push_subscriptions where user_id = new.user_id) then
    return new;
  end if;
  -- Appel asynchrone : n'attend rien, ne bloque jamais l'insertion.
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json'));
  return new;
exception when others then
  -- Une panne d'envoi ne doit jamais faire échouer l'action du parent.
  return new;
end
$$;

revoke execute on function notification_push() from public, anon, authenticated;

drop trigger if exists notifications_push on notifications;
create trigger notifications_push after insert on notifications
  for each row execute function notification_push();

-- --- 3. Export RGPD : les appareils abonnés en font partie -----------------
create or replace function export_mes_donnees()
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'genere_le', now(),
    'profil', (select to_jsonb(u) from users u where u.id = auth.uid()),
    'foyers', (select coalesce(jsonb_agg(to_jsonb(h)), '[]') from households h
                where h.id in (select auth_household_ids())),
    'membres_du_foyer', (select coalesce(jsonb_agg(to_jsonb(m)), '[]') from household_members m
                where m.household_id in (select auth_household_ids())),
    'enfants', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from children c
                where c.household_id in (select auth_household_ids())),
    'activites', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from activities a
                where a.household_id in (select auth_household_ids())),
    'trajets', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from trips t
                where t.household_id in (select auth_household_ids())),
    'demandes_de_place', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from trip_requests r
                where r.requester_household_id in (select auth_household_ids())),
    'hubs', (select coalesce(jsonb_agg(to_jsonb(hm)), '[]') from hub_members hm
                where hm.user_id = auth.uid()),
    'equilibre_entraide', (select coalesce(jsonb_agg(to_jsonb(l)), '[]') from mooves_ledger l
                where l.user_id = auth.uid()),
    'notifications', (select coalesce(jsonb_agg(to_jsonb(n)), '[]') from notifications n
                where n.user_id = auth.uid()),
    'appareils_alertes', (select coalesce(jsonb_agg(jsonb_build_object(
                  'inscrit_le', p.created_at, 'dernier_envoi', p.last_success_at)), '[]')
                from push_subscriptions p where p.user_id = auth.uid()),
    'signalements', (select coalesce(jsonb_agg(to_jsonb(s)), '[]') from reports s
                where s.reporter_id = auth.uid())
  )
$$;

revoke execute on function export_mes_donnees() from public, anon;
grant execute on function export_mes_donnees() to authenticated;
