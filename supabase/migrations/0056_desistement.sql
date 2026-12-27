-- 0056 — Lot 6 (étape 2) : désistement de dernière minute.
--
-- Dossier étape 2, lot 6 :
-- - un bouton « Je ne peux plus » (fiche du trajet et calendrier) ;
-- - la famille de chaque enfant réservé est prévenue tout de suite par une
--   alerte de sécurité, jamais coupée (même si les e-mails sont décochés) ;
-- - la recherche d'un remplaçant repart d'office : d'abord le foyer du
--   conducteur, puis (15 min sans remplaçant, ou foyer sans autre adulte)
--   les cercles. Le « chemin » viendra avec le lot 15 ;
-- - le parent voit d'un coup d'œil où en est la recherche ;
-- - un désistement, répété ou non, n'est JAMAIS affiché publiquement :
--   aucune vue, aucun compte n'est exposé au cercle (interdit 5).
--
-- Rien n'est assigné : un remplaçant se désigne lui-même (interdit 4).
-- Idempotente.

-- --- 1. Nouveau type de notification, importante et jamais coupée ----------
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'demande_recue', 'demande_acceptee', 'demande_refusee', 'demande_annulee',
  'trajet_annule', 'trajet_bientot', 'discussion_ouverte', 'proposition',
  'message', 'demande_expiree', 'evenement_trajet',
  'adhesion_hub_demandee', 'adhesion_hub_validee', 'conducteur_manquant',
  'desistement'));

create or replace function notification_importante(p_kind text)
returns boolean language sql immutable as $$
  select p_kind in ('demande_recue', 'demande_acceptee', 'demande_annulee',
                    'trajet_annule', 'conducteur_manquant', 'proposition',
                    'desistement')
$$;
revoke execute on function notification_importante(text) from public, anon, authenticated;

create or replace function notification_email()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_url text;
begin
  if not notification_importante(new.kind) then return new; end if;
  -- Une alerte de sécurité (désistement) n'est jamais coupée.
  if new.kind <> 'desistement'
     and not exists (select 1 from users where id = new.user_id and alertes_email) then
    return new;
  end if;

  update notifications set email_status = 'en_file'
   where id = new.id and email_status = 'non_envoye';

  select value #>> '{}' into v_url from app_settings where key = 'email_function_url';
  if v_url is null or v_url = '' then return new; end if;

  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json'));
  return new;
exception when others then
  return new;
end $$;
revoke execute on function notification_email() from public, anon, authenticated;

-- --- 2. Le journal des désistements (jamais public) --------------------------
create table if not exists trip_withdrawals (
  id          uuid primary key default gen_random_uuid(),
  trip_id     uuid not null references trips(id) on delete cascade,
  driver_id   uuid references users(id) on delete set null,
  reason      text,
  stage       text not null default 'foyer'
              check (stage in ('foyer', 'cercles', 'remplace', 'clos')),
  created_at  timestamptz not null default now(),
  escalated_at timestamptz,
  closed_at   timestamptz
);
create index if not exists trip_withdrawals_trip_idx on trip_withdrawals (trip_id);

alter table trip_withdrawals enable row level security;
revoke all on trip_withdrawals from anon, authenticated;
-- Aucune policy : la table est muette côté client, volontairement. Les
-- participants lisent l'état par trip_replacement_status (sans motif ni
-- historique), personne ne peut compter les désistements d'un parent.

create or replace function trip_replacement_status(p_trip uuid)
returns table (stage text, since timestamptz)
language sql stable security definer set search_path = public as $$
  select w.stage, coalesce(w.closed_at, w.escalated_at, w.created_at)
    from trip_withdrawals w
   where w.trip_id = p_trip and is_trip_participant(p_trip)
   order by w.created_at desc limit 1
$$;
revoke execute on function trip_replacement_status(uuid) from public, anon;
grant execute on function trip_replacement_status(uuid) to authenticated;

-- --- 3. « Je ne peux plus » ----------------------------------------------------
create or replace function driver_withdraw(p_trip uuid, p_reason text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  t trips%rowtype;
  v_qui text;
  v_stage text;
  v_autres int;
  m record;
begin
  select * into t from trips where id = p_trip for update;
  if t.id is null or t.driver_id is distinct from auth.uid() then
    raise exception 'Seul le conducteur de ce trajet peut se désister.';
  end if;
  if t.status = 'annule' or t.scheduled_at < now() - interval '1 hour' then
    raise exception 'Ce trajet n’est plus à venir.';
  end if;
  if exists (select 1 from trip_events e where e.trip_id = p_trip
              and e.kind = 'prise_en_charge' and trip_event_active(e.id)) then
    raise exception 'Un enfant est déjà à bord : appelez sa famille et convenez d’un lieu sûr.';
  end if;

  select count(*) into v_autres from household_members
   where household_id = t.household_id and user_id <> auth.uid();
  v_stage := case when v_autres > 0 then 'foyer' else 'cercles' end;

  update trips set driver_id = null, status = 'non_couvert',
         published_to_hub = false, updated_at = now()
   where id = p_trip;
  delete from trip_offers where trip_id = p_trip;

  insert into trip_withdrawals (trip_id, driver_id, reason, stage, escalated_at)
  values (p_trip, auth.uid(), nullif(trim(coalesce(p_reason, '')), ''), v_stage,
          case when v_stage = 'cercles' then now() end);

  select first_name into v_qui from users where id = auth.uid();

  -- Alerte de sécurité : chaque famille d'un enfant à bord (hors foyer du
  -- conducteur). Jamais de prénom d'enfant (0031).
  for m in
    select distinct hm.user_id from trip_children tc
      join children c on c.id = tc.child_id
      join household_members hm on hm.household_id = c.household_id
     where tc.trip_id = p_trip and c.household_id <> t.household_id
  loop
    perform notify(m.user_id, 'desistement', p_trip, null,
      'Le conducteur ne peut plus assurer le trajet',
      format('%s ne peut plus conduire le trajet %s du %s. Mooveee cherche un remplaçant ; ouvrez le trajet pour suivre la recherche.',
        coalesce(v_qui, 'Le conducteur'),
        case when t.direction = 'aller' then 'aller' else 'retour' end,
        brussels_label(t.scheduled_at)),
      format('desist:%s:%s:%s', p_trip, m.user_id, extract(epoch from now())::bigint));
  end loop;

  -- Recherche : d'abord le foyer du conducteur.
  for m in select user_id from household_members
            where household_id = t.household_id and user_id <> auth.uid() loop
    perform notify(m.user_id, 'conducteur_manquant', p_trip, null,
      'Pouvez-vous conduire à sa place ?',
      format('%s ne peut plus conduire le trajet %s du %s. Ouvrez le calendrier pour le prendre.',
        coalesce(v_qui, 'Un adulte du foyer'),
        case when t.direction = 'aller' then 'aller' else 'retour' end,
        brussels_label(t.scheduled_at)),
      format('desist-foyer:%s:%s:%s', p_trip, m.user_id, extract(epoch from now())::bigint));
  end loop;
  return v_stage;
end $$;
revoke execute on function driver_withdraw(uuid, text) from public, anon;
grant execute on function driver_withdraw(uuid, text) to authenticated;

-- --- 4. Élargir aux cercles après 15 minutes sans remplaçant -----------------
create or replace function escalate_withdrawals()
returns integer language plpgsql security definer set search_path = public as $$
declare
  w record;
  m record;
  n integer := 0;
begin
  for w in
    select tw.id, tw.trip_id, t.direction, t.scheduled_at
      from trip_withdrawals tw join trips t on t.id = tw.trip_id
     where tw.stage = 'foyer' and tw.created_at < now() - interval '15 minutes'
       and t.driver_id is null and t.status <> 'annule' and t.scheduled_at > now()
  loop
    update trip_withdrawals set stage = 'cercles', escalated_at = now() where id = w.id;
    n := n + 1;
    -- Les familles concernées (enfants à bord, foyer compris) cherchent
    -- dans leurs cercles : lien direct vers la recherche de ce trajet.
    for m in
      select distinct hm.user_id from trip_participant_households(w.trip_id) h
        join household_members hm on hm.household_id = h
    loop
      perform notify(m.user_id, 'conducteur_manquant', w.trip_id, null,
        'Toujours pas de remplaçant',
        format('Personne du foyer n’a repris le trajet %s du %s : cherchez une place dans vos cercles depuis le trajet.',
          case when w.direction = 'aller' then 'aller' else 'retour' end,
          brussels_label(w.scheduled_at)),
        format('desist-cercles:%s:%s', w.id, m.user_id));
    end loop;
  end loop;
  -- Trajets passés sans remplaçant : la recherche est close.
  update trip_withdrawals tw set stage = 'clos', closed_at = now()
    from trips t
   where t.id = tw.trip_id and tw.stage in ('foyer', 'cercles')
     and (t.scheduled_at < now() or t.status = 'annule');
  return n;
end $$;
revoke execute on function escalate_withdrawals() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'escalate-withdrawals';
    perform cron.schedule('escalate-withdrawals', '* * * * *', 'select escalate_withdrawals()');
  end if;
end $$;

-- --- 5. Un remplaçant se désigne : la recherche s'arrête, la famille le sait -
create or replace function trips_withdrawal_replaced()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_qui text;
  m record;
begin
  if new.driver_id is null or old.driver_id is not null then
    return new;
  end if;
  update trip_withdrawals set stage = 'remplace', closed_at = now()
   where trip_id = new.id and stage in ('foyer', 'cercles');
  if not found then
    return new;
  end if;
  select first_name into v_qui from users where id = new.driver_id;
  for m in
    select distinct hm.user_id from trip_children tc
      join children c on c.id = tc.child_id
      join household_members hm on hm.household_id = c.household_id
     where tc.trip_id = new.id and c.household_id <> new.household_id
  loop
    perform notify(m.user_id, 'desistement', new.id, null,
      'Un remplaçant conduit le trajet',
      format('%s conduit désormais le trajet %s du %s.',
        coalesce(v_qui, 'Un adulte du foyer'),
        case when new.direction = 'aller' then 'aller' else 'retour' end,
        brussels_label(new.scheduled_at)),
      format('remplace:%s:%s:%s', new.id, m.user_id, extract(epoch from now())::bigint));
  end loop;
  return new;
end $$;
revoke execute on function trips_withdrawal_replaced() from public, anon, authenticated;

drop trigger if exists trg_trips_withdrawal_replaced on trips;
create trigger trg_trips_withdrawal_replaced
  after update of driver_id on trips
  for each row execute function trips_withdrawal_replaced();
