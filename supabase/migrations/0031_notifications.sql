-- 0031 — Moteur de notifications (P0, porteur 30/10 ; planches 29, 49, 74)
--
-- Constat du 30/10 : « l'application ne prévient personne de rien ».
-- Cette migration crée la file des notifications et les événements qui
-- la remplissent. La boîte de notifications de l'application la lit.
-- L'envoi par e-mail viendra la VIDER plus tard (Brevo ou Resend, choix
-- de l'avocate en attente) : la colonne email_status est prête, rien
-- n'est envoyé hors de l'application tant que ce choix n'est pas fait.
--
-- Règles tenues :
-- - aucun prénom d'enfant dans le texte d'une notification : elle peut
--   finir dans un e-mail, chez un prestataire ;
-- - aucune notification ne vaut accord (planche 74) : elle informe ;
-- - personne ne peut écrire dans la table depuis le client. Seuls les
--   triggers et la tâche planifiée écrivent ; « vue » passe par une
--   fonction qui ne touche que seen_at, et seulement pour soi ;
-- - toutes les fonctions sont révoquées pour les rôles clients, sauf
--   mark_notifications_seen qui vérifie elle-même l'appelant ;
-- - dédoublonnage par clé unique : un trigger rejoué ou un double clic
--   ne produit jamais deux notifications.
--
-- Idempotente.

create table if not exists notifications (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete cascade,
  kind          text not null check (kind in (
                  'demande_recue', 'demande_acceptee', 'demande_refusee',
                  'demande_annulee', 'trajet_annule', 'trajet_bientot')),
  trip_id       uuid references trips(id) on delete cascade,
  request_id    uuid references trip_requests(id) on delete cascade,
  title         text not null,
  body          text not null,
  created_at    timestamptz not null default now(),
  seen_at       timestamptz,
  email_status  text not null default 'non_envoye' check (email_status in (
                  'non_envoye', 'en_file', 'envoye', 'echec', 'ignore')),
  email_sent_at timestamptz,
  dedup_key     text not null unique
);

create index if not exists notifications_user_recent
  on notifications (user_id, created_at desc);

alter table notifications enable row level security;

drop policy if exists notifications_self_select on notifications;
create policy notifications_self_select on notifications for select
  using (user_id = auth.uid());
-- Aucune policy insert / update / delete : deny by default.

grant select on notifications to authenticated;
grant all on notifications to service_role;
revoke all on notifications from anon;

-- --- Libellé d'heure bruxelloise, en français, sans dépendre de lc_time
create or replace function brussels_label(ts timestamptz)
returns text language sql immutable as $$
  select (array['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'])
           [extract(isodow from ts at time zone 'Europe/Brussels')::int]
    || ' ' || extract(day from ts at time zone 'Europe/Brussels')::int
    || ' ' || (array['janvier','février','mars','avril','mai','juin','juillet',
                     'août','septembre','octobre','novembre','décembre'])
           [extract(month from ts at time zone 'Europe/Brussels')::int]
    || ' à ' || to_char(ts at time zone 'Europe/Brussels', 'HH24"h"MI')
$$;

-- --- Écriture : le seul point d'entrée, interne -----------------------
create or replace function notify(
  p_user uuid, p_kind text, p_trip uuid, p_request uuid,
  p_title text, p_body text, p_dedup text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, kind, trip_id, request_id, title, body, dedup_key)
  values (p_user, p_kind, p_trip, p_request, p_title, p_body, p_dedup)
  on conflict (dedup_key) do nothing;
end
$$;

-- --- Demandes de place : reçue, acceptée, refusée, annulée -------------
create or replace function notify_trip_request()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  t      trips%rowtype;
  quand  text;
  sens   text;
  m      record;
  qui    text;
begin
  select * into t from trips where id = new.trip_id;
  quand := brussels_label(t.scheduled_at);
  sens := case when t.direction = 'aller' then 'l’aller' else 'le retour' end;

  if tg_op = 'INSERT' then
    select first_name into qui from users where id = new.requester_id;
    for m in select user_id from household_members where household_id = t.household_id loop
      perform notify(m.user_id, 'demande_recue', t.id, new.id,
        'Une famille demande une place',
        format('%s demande une place pour un enfant sur %s du %s. À vous de répondre : rien n’est réservé tant que vous n’avez pas accepté.',
          coalesce(qui, 'Un parent du hub'), sens, quand),
        format('recue:%s:%s', new.id, m.user_id));
    end loop;
    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status in ('accepte', 'refuse') then
      for m in select user_id from household_members where household_id = new.requester_household_id loop
        perform notify(m.user_id,
          case when new.status = 'accepte' then 'demande_acceptee' else 'demande_refusee' end,
          t.id, new.id,
          case when new.status = 'accepte' then 'Place acceptée' else 'Demande non retenue' end,
          case when new.status = 'accepte'
            then format('Votre demande pour %s du %s est acceptée. Vérifiez le point de rendez-vous dans « Demandes ».', sens, quand)
            else format('Votre demande pour %s du %s n’a pas été retenue. Votre besoin reste ouvert : vous pouvez chercher une autre place.', sens, quand)
          end,
          format('%s:%s:%s', new.status, new.id, m.user_id));
      end loop;
    elsif new.status = 'annule' then
      for m in select user_id from household_members where household_id = t.household_id loop
        perform notify(m.user_id, 'demande_annulee', t.id, new.id,
          'Demande retirée',
          format('Une famille a retiré sa demande pour %s du %s.', sens, quand),
          format('annule:%s:%s', new.id, m.user_id));
      end loop;
    end if;
  end if;
  return new;
end
$$;

drop trigger if exists trg_notify_trip_request on trip_requests;
create trigger trg_notify_trip_request
  after insert or update of status on trip_requests
  for each row execute function notify_trip_request();

-- --- Trajet annulé alors que d'autres familles y ont une place ---------
create or replace function notify_trip_cancelled()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  m record;
begin
  if new.status = 'annule' and old.status is distinct from 'annule' then
    for m in
      select distinct hm.user_id, r.id as request_id
      from trip_requests r
      join household_members hm on hm.household_id = r.requester_household_id
      where r.trip_id = new.id and r.status in ('accepte', 'en_attente')
    loop
      perform notify(m.user_id, 'trajet_annule', new.id, m.request_id,
        'Trajet annulé',
        format('Le trajet %s du %s est annulé par la famille qui conduit. Votre besoin reste ouvert : cherchez une autre place.',
          case when new.direction = 'aller' then 'aller' else 'retour' end,
          brussels_label(new.scheduled_at)),
        format('trajet_annule:%s:%s:%s', new.id, m.user_id, new.updated_at));
    end loop;
  end if;
  return new;
end
$$;

drop trigger if exists trg_notify_trip_cancelled on trips;
create trigger trg_notify_trip_cancelled
  after update of status on trips
  for each row execute function notify_trip_cancelled();

-- --- Rappel avant le trajet (tâche planifiée, toutes les heures) --------
-- Fenêtre : app_settings.concierge_trip_reminder_hours (24 par défaut).
-- Destinataires : le conducteur, et tous les adultes des foyers dont un
-- enfant est à bord. Une seule fois par trajet et par adulte.
create or replace function notify_upcoming_trips()
returns integer language plpgsql security definer set search_path = public as $$
declare
  fenetre interval;
  m record;
  n integer := 0;
begin
  select make_interval(hours => coalesce(value::text::int, 24)) into fenetre
  from app_settings where key = 'concierge_trip_reminder_hours';
  fenetre := coalesce(fenetre, interval '24 hours');

  for m in
    select t.id as trip_id, t.scheduled_at, t.direction, u.user_id,
           (u.user_id = t.driver_id) as conduit
    from trips t
    cross join lateral (
      select t.driver_id as user_id where t.driver_id is not null
      union
      select hm.user_id from trip_children tc
      join children c on c.id = tc.child_id
      join household_members hm on hm.household_id = c.household_id
      where tc.trip_id = t.id
    ) u
    where t.status <> 'annule'
      and t.scheduled_at > now()
      and t.scheduled_at <= now() + fenetre
  loop
    perform notify(m.user_id, 'trajet_bientot', m.trip_id, null,
      case when m.conduit then 'Vous conduisez bientôt' else 'Trajet bientôt' end,
      format('Trajet %s du %s. %s',
        case when m.direction = 'aller' then 'aller' else 'retour' end,
        brussels_label(m.scheduled_at),
        case when m.conduit
          then 'Pensez à confirmer chaque dépôt une fois le trajet fait.'
          else 'Le détail et le point de rendez-vous sont dans l’application.' end),
      format('bientot:%s:%s', m.trip_id, m.user_id));
    n := n + 1;
  end loop;
  return n;
end
$$;

-- --- Lecture : marquer comme vues, pour soi seulement ------------------
create or replace function mark_notifications_seen(p_ids uuid[])
returns void language sql security definer set search_path = public as $$
  update notifications set seen_at = now()
  where id = any(p_ids) and user_id = auth.uid() and seen_at is null
$$;

-- --- Droits d'exécution ---------------------------------------------------
revoke execute on function brussels_label(timestamptz) from public, anon, authenticated;
revoke execute on function notify(uuid, text, uuid, uuid, text, text, text) from public, anon, authenticated;
revoke execute on function notify_trip_request() from public, anon, authenticated;
revoke execute on function notify_trip_cancelled() from public, anon, authenticated;
revoke execute on function notify_upcoming_trips() from public, anon, authenticated;
revoke execute on function mark_notifications_seen(uuid[]) from public, anon;
grant execute on function mark_notifications_seen(uuid[]) to authenticated;

-- --- Tâche planifiée --------------------------------------------------
select cron.unschedule('notify-upcoming-trips')
where exists (select 1 from cron.job where jobname = 'notify-upcoming-trips');
select cron.schedule('notify-upcoming-trips', '5 * * * *', 'select notify_upcoming_trips()');
