-- 0060 — Lot 12 (étape 2) : un trajet sans conducteur est d'abord demandé
-- aux adultes du foyer, puis aux cercles avec l'accord du parent.
-- - ask_household(trip) : un adulte du foyer demande aux autres adultes.
--   Échéance : 24 h, jamais plus tard que 3 h avant le départ, jamais
--   moins de 30 min. Notification « demande_foyer » (importante, e-mail).
-- - Cron « household-asks » : rappel à mi-délai aux adultes qui n'ont
--   pas répondu ; à l'échéance, le demandeur reçoit « C'est sûr que
--   personne ne peut ? ». RIEN n'est publié automatiquement : la demande
--   ne passe aux cercles que si le parent publie lui-même le trajet
--   (interdit 4 et vérification du lot : jamais avant, jamais sans lui).
-- - Un adulte qui se désigne conducteur ferme la demande ; le demandeur
--   est prévenu. Une publication aux cercles la ferme aussi.
-- Idempotente.

alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'demande_recue', 'demande_acceptee', 'demande_refusee', 'demande_annulee',
  'trajet_annule', 'trajet_bientot', 'discussion_ouverte', 'proposition',
  'message', 'demande_expiree', 'evenement_trajet',
  'adhesion_hub_demandee', 'adhesion_hub_validee', 'conducteur_manquant',
  'desistement', 'demande_foyer'));

create or replace function notification_importante(p_kind text)
returns boolean language sql immutable as $$
  select p_kind in ('demande_recue', 'demande_acceptee', 'demande_annulee',
                    'trajet_annule', 'conducteur_manquant', 'proposition',
                    'desistement', 'demande_foyer')
$$;

create table if not exists trip_household_asks (
  trip_id uuid primary key references trips(id) on delete cascade,
  household_id uuid not null references households(id) on delete cascade,
  asked_by uuid references users(id) on delete set null,
  asked_at timestamptz not null default now(),
  deadline timestamptz not null,
  reminded_at timestamptz,
  expired_at timestamptz,
  stage text not null default 'foyer'
    check (stage in ('foyer', 'couvert', 'cercles', 'annule')),
  closed_at timestamptz
);
alter table trip_household_asks enable row level security;
drop policy if exists trip_household_asks_select on trip_household_asks;
create policy trip_household_asks_select on trip_household_asks
  for select to authenticated
  using (household_id in (select auth_household_ids()));
grant select on trip_household_asks to authenticated;
-- Aucune policy d'écriture : tout passe par les fonctions ci-dessous.

create or replace function ask_household(p_trip uuid)
returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  t trips%rowtype;
  v_deadline timestamptz;
  v_moi text;
  v_quand text;
  m record;
begin
  select * into t from trips where id = p_trip;
  if not found or t.household_id not in (select auth_household_ids()) then
    raise exception 'Trajet introuvable';
  end if;
  if t.driver_id is not null or t.status = 'annule' or t.scheduled_at <= now() then
    raise exception 'Ce trajet n''a pas besoin d''être demandé';
  end if;
  v_deadline := greatest(now() + interval '30 minutes',
                         least(now() + interval '24 hours',
                               t.scheduled_at - interval '3 hours'));
  if v_deadline >= t.scheduled_at then
    v_deadline := t.scheduled_at - interval '5 minutes';
  end if;
  insert into trip_household_asks (trip_id, household_id, asked_by, deadline)
  values (t.id, t.household_id, auth.uid(), v_deadline)
  on conflict (trip_id) do update
    set asked_by = excluded.asked_by, asked_at = now(),
        deadline = excluded.deadline, reminded_at = null,
        expired_at = null, stage = 'foyer', closed_at = null
    where trip_household_asks.stage <> 'foyer';
  select first_name into v_moi from users where id = auth.uid();
  v_quand := to_char(t.scheduled_at at time zone 'Europe/Brussels', 'DD/MM à HH24:MI');
  for m in
    select user_id from household_members
     where household_id = t.household_id and user_id <> auth.uid()
  loop
    perform notify(m.user_id, 'demande_foyer', t.id, null,
      'Qui peut conduire ?',
      format('%s demande qui peut faire le trajet %s du %s.',
        coalesce(v_moi, 'Un adulte du foyer'),
        case when t.direction = 'aller' then 'aller' else 'retour' end, v_quand),
      'demande_foyer:' || t.id || ':' || extract(epoch from now())::bigint);
  end loop;
  return v_deadline;
end $$;
revoke execute on function ask_household(uuid) from public, anon;
grant execute on function ask_household(uuid) to authenticated;

create or replace function process_household_asks()
returns integer
language plpgsql security definer set search_path = public as $$
declare
  a record;
  m record;
  n integer := 0;
begin
  -- Rappel à mi-délai.
  for a in
    select ha.*, t.direction from trip_household_asks ha join trips t on t.id = ha.trip_id
     where ha.stage = 'foyer' and ha.reminded_at is null
       and now() >= ha.asked_at + (ha.deadline - ha.asked_at) / 2
  loop
    update trip_household_asks set reminded_at = now() where trip_id = a.trip_id;
    for m in
      select user_id from household_members
       where household_id = a.household_id and user_id is distinct from a.asked_by
    loop
      perform notify(m.user_id, 'demande_foyer', a.trip_id, null,
        'Rappel : qui peut conduire ?',
        format('Le trajet %s cherche encore un conducteur dans le foyer.',
          case when a.direction = 'aller' then 'aller' else 'retour' end),
        'demande_foyer_rappel:' || a.trip_id);
    end loop;
    n := n + 1;
  end loop;
  -- Échéance : on demande au parent, on ne publie rien.
  for a in
    select ha.* from trip_household_asks ha
     where ha.stage = 'foyer' and ha.expired_at is null and now() >= ha.deadline
  loop
    update trip_household_asks set expired_at = now() where trip_id = a.trip_id;
    if a.asked_by is not null then
      perform notify(a.asked_by, 'demande_foyer', a.trip_id, null,
        'C''est sûr que personne ne peut ?',
        'Personne du foyer ne s''est proposé. Vous pouvez demander aux cercles depuis le calendrier.',
        'demande_foyer_echue:' || a.trip_id);
    end if;
    n := n + 1;
  end loop;
  -- Trajets passés ou annulés : on ferme.
  update trip_household_asks ha set stage = 'annule', closed_at = now()
    from trips t
   where t.id = ha.trip_id and ha.stage = 'foyer'
     and (t.scheduled_at < now() or t.status = 'annule');
  return n;
end $$;
revoke execute on function process_household_asks() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'household-asks';
    perform cron.schedule('household-asks', '* * * * *', 'select process_household_asks()');
  end if;
end $$;

create or replace function trips_household_ask_closed()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  a trip_household_asks%rowtype;
  v_qui text;
begin
  if new.driver_id is not null and old.driver_id is null then
    update trip_household_asks set stage = 'couvert', closed_at = now()
     where trip_id = new.id and stage = 'foyer'
     returning * into a;
    if found and a.asked_by is not null and a.asked_by <> new.driver_id then
      select first_name into v_qui from users where id = new.driver_id;
      perform notify(a.asked_by, 'demande_foyer', new.id, null,
        'Le trajet est couvert',
        format('%s conduit le trajet %s.', coalesce(v_qui, 'Un adulte du foyer'),
          case when new.direction = 'aller' then 'aller' else 'retour' end),
        'demande_foyer_couvert:' || new.id);
    end if;
  elsif new.published_to_hub and not old.published_to_hub then
    update trip_household_asks set stage = 'cercles', closed_at = now()
     where trip_id = new.id and stage = 'foyer';
  end if;
  return new;
end $$;
revoke execute on function trips_household_ask_closed() from public, anon, authenticated;

drop trigger if exists trg_trips_household_ask_closed on trips;
create trigger trg_trips_household_ask_closed
  after update of driver_id, published_to_hub on trips
  for each row execute function trips_household_ask_closed();
