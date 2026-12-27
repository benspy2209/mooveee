-- 0061 — Lot 13 (étape 2) : récapitulatif de la semaine.
-- - Le foyer choisit le jour et deux heures (notification, puis rappel) :
--   dimanche 18 h et 20 h par défaut. Si la semaine suivante a encore un
--   trajet à couvrir (sans conducteur, non annulé, non publié aux
--   cercles), seuls les adultes qui n'ont pas répondu sont prévenus. Une
--   semaine complète ne déclenche RIEN.
-- - Le lundi à 7 h, chaque adulte qui conduit reçoit son programme, avec
--   un message ludique ; la veille de chaque trajet à 19 h, un rappel.
-- - « Suspendre mes trajets du … au … » : pendant la période, l'adulte ne
--   reçoit ni récapitulatif, ni programme, ni rappel. Ses trajets ne sont
--   pas modifiés.
-- weekly_recap_tick(p_now) est testable à une heure donnée ; le cron
-- tourne toutes les 15 min, les clés de déduplication évitent les doublons.
-- Idempotente.

alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'demande_recue', 'demande_acceptee', 'demande_refusee', 'demande_annulee',
  'trajet_annule', 'trajet_bientot', 'discussion_ouverte', 'proposition',
  'message', 'demande_expiree', 'evenement_trajet',
  'adhesion_hub_demandee', 'adhesion_hub_validee', 'conducteur_manquant',
  'desistement', 'demande_foyer', 'rappel_semaine'));

alter table households add column if not exists recap_jour smallint not null default 0;
alter table households add column if not exists recap_heure smallint not null default 18;
alter table households add column if not exists rappel_heure smallint not null default 20;
alter table households drop constraint if exists households_recap_check;
alter table households add constraint households_recap_check check (
  recap_jour between 0 and 6 and recap_heure between 0 and 23
  and rappel_heure between 0 and 23);

create table if not exists household_week_responses (
  household_id uuid not null references households(id) on delete cascade,
  week_start date not null,
  user_id uuid not null references users(id) on delete cascade,
  responded_at timestamptz not null default now(),
  primary key (household_id, week_start, user_id)
);
alter table household_week_responses enable row level security;
drop policy if exists household_week_responses_select on household_week_responses;
create policy household_week_responses_select on household_week_responses
  for select to authenticated using (household_id in (select auth_household_ids()));
grant select on household_week_responses to authenticated;

create table if not exists user_suspensions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  date_from date not null,
  date_to date not null,
  created_at timestamptz not null default now(),
  check (date_to >= date_from)
);
alter table user_suspensions enable row level security;
drop policy if exists user_suspensions_self_select on user_suspensions;
create policy user_suspensions_self_select on user_suspensions
  for select to authenticated using (user_id = auth.uid());
drop policy if exists user_suspensions_self_insert on user_suspensions;
create policy user_suspensions_self_insert on user_suspensions
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists user_suspensions_self_delete on user_suspensions;
create policy user_suspensions_self_delete on user_suspensions
  for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on user_suspensions to authenticated;

create or replace function set_household_recap(p_household uuid, p_jour smallint,
  p_heure smallint, p_rappel smallint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_household not in (select auth_household_ids()) then
    raise exception 'Foyer introuvable';
  end if;
  update households set recap_jour = p_jour, recap_heure = p_heure,
         rappel_heure = p_rappel, updated_at = now()
   where id = p_household;
end $$;
revoke execute on function set_household_recap(uuid, smallint, smallint, smallint) from public, anon;
grant execute on function set_household_recap(uuid, smallint, smallint, smallint) to authenticated;

create or replace function mark_week_filled(p_household uuid, p_week_start date)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_household not in (select auth_household_ids()) then
    raise exception 'Foyer introuvable';
  end if;
  insert into household_week_responses (household_id, week_start, user_id)
  values (p_household, p_week_start, auth.uid())
  on conflict do nothing;
end $$;
revoke execute on function mark_week_filled(uuid, date) from public, anon;
grant execute on function mark_week_filled(uuid, date) to authenticated;

create or replace function user_suspended(p_user uuid, p_from date, p_to date)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_suspensions
                  where user_id = p_user and date_from <= p_to and date_to >= p_from)
$$;
revoke execute on function user_suspended(uuid, date, date) from public, anon, authenticated;

create or replace function weekly_recap_tick(p_now timestamptz default now())
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_local timestamp := p_now at time zone 'Europe/Brussels';
  v_jour int := extract(dow from v_local);
  v_heure int := extract(hour from v_local);
  v_lundi date := date_trunc('week', v_local)::date;
  v_suivant date := v_lundi + 7;
  h record;
  m record;
  v_etape text;
  n integer := 0;
  v_msgs text[] := array[
    'En piste ! Voici votre semaine au volant.',
    'Ceinture bouclée ? Votre programme de la semaine est prêt.',
    'Les enfants comptent sur leur chauffeur préféré cette semaine.',
    'Une semaine bien organisée, ça roule tout seul.'];
begin
  -- 1. Récapitulatif et rappel, seulement si la semaine suivante est incomplète.
  for h in
    select hh.* from households hh
     where hh.recap_jour = v_jour and v_heure in (hh.recap_heure, hh.rappel_heure)
       and exists (select 1 from trips t
                    where t.household_id = hh.id and t.status <> 'annule'
                      and t.driver_id is null and not t.published_to_hub
                      and (t.scheduled_at at time zone 'Europe/Brussels')::date
                          between v_suivant and v_suivant + 6)
  loop
    v_etape := case when v_heure = h.recap_heure then 'recap' else 'rappel' end;
    for m in
      select hm.user_id from household_members hm
       where hm.household_id = h.id
         and not exists (select 1 from household_week_responses r
                          where r.household_id = h.id and r.week_start = v_suivant
                            and r.user_id = hm.user_id)
         and not user_suspended(hm.user_id, v_suivant, v_suivant + 6)
    loop
      perform notify(m.user_id, 'rappel_semaine', null, null,
        case when v_etape = 'recap' then 'La semaine prochaine se prépare'
             else 'Rappel : la semaine prochaine' end,
        'Il reste des trajets sans conducteur la semaine prochaine. Indiquez ceux que vous pouvez faire dans le calendrier.',
        format('%s:%s:%s:%s', v_etape, h.id, v_suivant, m.user_id));
      n := n + 1;
    end loop;
  end loop;

  -- 2. Programme personnel du lundi, 7 h.
  if v_jour = 1 and v_heure = 7 then
    for m in
      select t.driver_id as user_id, count(*) as nb, min(t.scheduled_at) as premier
        from trips t
       where t.driver_id is not null and t.status <> 'annule'
         and (t.scheduled_at at time zone 'Europe/Brussels')::date between v_lundi and v_lundi + 6
       group by t.driver_id
    loop
      continue when user_suspended(m.user_id, v_lundi, v_lundi + 6);
      perform notify(m.user_id, 'rappel_semaine', null, null,
        v_msgs[1 + (extract(week from v_local)::int % array_length(v_msgs, 1))],
        format('Vous conduisez %s trajet%s cette semaine. Premier départ : %s.',
          m.nb, case when m.nb > 1 then 's' else '' end, brussels_label(m.premier)),
        format('programme:%s:%s', m.user_id, v_lundi));
      n := n + 1;
    end loop;
  end if;

  -- 3. Rappel la veille de chaque trajet, 19 h.
  if v_heure = 19 then
    for m in
      select t.id, t.driver_id, t.direction, t.scheduled_at from trips t
       where t.driver_id is not null and t.status <> 'annule'
         and (t.scheduled_at at time zone 'Europe/Brussels')::date = v_local::date + 1
    loop
      continue when user_suspended(m.driver_id, v_local::date + 1, v_local::date + 1);
      perform notify(m.driver_id, 'rappel_semaine', m.id, null,
        'Demain, vous conduisez',
        format('Trajet %s du %s.',
          case when m.direction = 'aller' then 'aller' else 'retour' end,
          brussels_label(m.scheduled_at)),
        format('veille:%s:%s', m.id, m.driver_id));
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;
revoke execute on function weekly_recap_tick(timestamptz) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'weekly-recap';
    perform cron.schedule('weekly-recap', '*/15 * * * *', 'select weekly_recap_tick()');
  end if;
end $$;
