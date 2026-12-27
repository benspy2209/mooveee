-- 0051 — L'e-mail des alertes importantes (étape 2, paquet 1 ; Brevo)
--
-- Décision de Stéphane (26/12, point a) : Brevo, plan gratuit. Compte
-- contact@mooveee.app, domaine authentifié le 27/12, expéditeur
-- alertes@mooveee.app.
--
-- Principe : la notification reste dans l'application et part sur le
-- téléphone (0050). Seules les alertes importantes partent EN PLUS par
-- e-mail, pour un parent qui n'a pas ouvert l'app ou n'a pas activé les
-- alertes du téléphone. La file existe depuis 0031 (email_status).
--
-- Règles tenues :
-- - le texte d'une notification ne contient jamais de prénom d'enfant
--   (0031) : rien d'enfant ne part chez Brevo ;
-- - le parent peut couper ces e-mails (users.alertes_email), jamais pour
--   un autre que lui ;
-- - aucune action n'est validée par un e-mail : il informe et renvoie à
--   l'application ;
-- - une panne d'envoi ne fait jamais échouer l'action du parent ;
-- - la fonction Edge n'envoie qu'une notification réelle, récente, en
--   file, une seule fois (même logique que send-push).
--
-- Idempotente.

-- --- 1. Préférence du parent ------------------------------------------------
alter table users add column if not exists alertes_email boolean not null default true;

comment on column users.alertes_email is
  'Le parent reçoit par e-mail les alertes importantes (0051). Modifiable par lui seul, via changer_alertes_email.';

create or replace function changer_alertes_email(p_actif boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Connexion requise.';
  end if;
  update users set alertes_email = coalesce(p_actif, true) where id = auth.uid();
end
$$;

revoke execute on function changer_alertes_email(boolean) from public, anon;
grant execute on function changer_alertes_email(boolean) to authenticated;

-- --- 2. Quelles notifications sont « importantes » -------------------------
-- Une famille demande une place, une place est réservée ou annulée, un
-- trajet est annulé, un trajet n'a plus de conducteur, une proposition
-- attend un accord.
create or replace function notification_importante(p_kind text)
returns boolean language sql immutable as $$
  select p_kind in ('demande_recue', 'demande_acceptee', 'demande_annulee',
                    'trajet_annule', 'conducteur_manquant', 'proposition')
$$;

revoke execute on function notification_importante(text) from public, anon, authenticated;

-- --- 3. Mise en file et appel de la fonction Edge ---------------------------
insert into app_settings (key, value, description)
values ('email_function_url', 'null'::jsonb,
        'URL de la fonction Edge send-email (Brevo). Nulle = aucun envoi (local).')
on conflict (key) do nothing;

create or replace function notification_email()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_url text;
begin
  if not notification_importante(new.kind) then return new; end if;
  if not exists (select 1 from users where id = new.user_id and alertes_email) then
    return new;
  end if;

  update notifications set email_status = 'en_file'
   where id = new.id and email_status = 'non_envoye';

  select value #>> '{}' into v_url from app_settings where key = 'email_function_url';
  if v_url is null or v_url = '' then return new; end if;

  -- Appel asynchrone : n'attend rien, ne bloque jamais l'insertion.
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json'));
  return new;
exception when others then
  return new;
end
$$;

revoke execute on function notification_email() from public, anon, authenticated;

drop trigger if exists notifications_email on notifications;
create trigger notifications_email after insert on notifications
  for each row execute function notification_email();
