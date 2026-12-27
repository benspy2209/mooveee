-- 0065 — Lot 17 (étape 2) : tour de rôle (accord de saison).
-- Décision 23 : de 2 à 4 familles par accord ; durée par défaut jusqu'aux
-- prochaines vacances scolaires (app_settings.vacances_scolaires, à
-- remplir ; à défaut 10 semaines), renouvelable en un appui.
-- - Une famille propose, depuis un de ses trajets réguliers, à 1 à 3
--   familles d'un cercle commun : « je fais le mardi, tu fais le jeudi »
--   (jours) ou une semaine sur deux (semaines).
-- - Chaque famille accepte explicitement, en choisissant SON activité.
--   Rien ne s'applique avant l'accord de toutes : c'est l'action humaine
--   que l'interdit 4 exige. Personne n'est assigné par un calcul.
-- - À l'accord complet, Mooveee pose les trajets : le trajet de la
--   famille qui conduit ce jour-là reçoit les enfants des autres (demande
--   acceptée, comme une réservation ordinaire, Mooves au dépôt).
-- - Exceptions : une absence passe par le désistement du lot 6 ; une
--   autre famille de l'accord peut reprendre le jour (« Je le fais »)
--   sans renégocier l'accord.
-- - Équilibre : chaque famille ne voit que le sien, en mots (interdit 5).
-- Aucune instruction destructive. Idempotente.

insert into app_settings (key, value, description)
values ('vacances_scolaires', 'null'::jsonb,
        'Dates de début des prochaines vacances scolaires (tableau de dates ISO). Fin par défaut d''un tour de rôle. À remplir.')
on conflict (key) do nothing;

create table if not exists rotation_agreements (
  id uuid primary key default gen_random_uuid(),
  hub_id uuid not null references hubs(id) on delete cascade,
  created_by uuid references users(id) on delete set null,
  direction trip_direction not null,
  label text not null check (length(trim(label)) between 1 and 80),
  pattern text not null check (pattern in ('jours', 'semaines')),
  starts_on date not null,
  ends_on date not null,
  status text not null default 'propose' check (status in ('propose', 'actif', 'termine')),
  created_at timestamptz not null default now(),
  check (ends_on > starts_on and ends_on <= starts_on + 200)
);

create table if not exists rotation_members (
  agreement_id uuid not null references rotation_agreements(id) on delete cascade,
  household_id uuid not null references households(id) on delete cascade,
  activity_id uuid references activities(id) on delete set null,
  accepted_by uuid references users(id) on delete set null,
  accepted_at timestamptz,
  position smallint not null check (position between 0 and 3),
  primary key (agreement_id, household_id)
);

create table if not exists rotation_slots (
  agreement_id uuid not null references rotation_agreements(id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  driver_household_id uuid not null references households(id) on delete cascade,
  primary key (agreement_id, weekday)
);

create table if not exists rotation_occurrences (
  agreement_id uuid not null references rotation_agreements(id) on delete cascade,
  on_date date not null,
  planned_household_id uuid references households(id) on delete set null,
  driver_household_id uuid references households(id) on delete set null,
  driver_trip_id uuid references trips(id) on delete set null,
  state text not null default 'prevu' check (state in ('prevu', 'applique', 'a_completer')),
  primary key (agreement_id, on_date)
);

alter table trip_requests add column if not exists rotation_agreement_id uuid
  references rotation_agreements(id) on delete set null;

create or replace function auth_rotation_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select agreement_id from rotation_members where household_id in (select auth_household_ids())
$$;
revoke execute on function auth_rotation_ids() from public, anon;
grant execute on function auth_rotation_ids() to authenticated;

alter table rotation_agreements enable row level security;
alter table rotation_members enable row level security;
alter table rotation_slots enable row level security;
alter table rotation_occurrences enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'rotation_agreements' and policyname = 'rotation_agreements_select') then
    create policy rotation_agreements_select on rotation_agreements for select to authenticated
  using (id in (select auth_rotation_ids()));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'rotation_slots' and policyname = 'rotation_slots_select') then
    create policy rotation_slots_select on rotation_slots for select to authenticated
  using (agreement_id in (select auth_rotation_ids()));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'rotation_occurrences' and policyname = 'rotation_occurrences_select') then
    create policy rotation_occurrences_select on rotation_occurrences for select to authenticated
  using (agreement_id in (select auth_rotation_ids()));
  end if;
end $$;
-- rotation_members : lisible seulement pour sa propre ligne ; les autres
-- familles passent par rotation_overview (colonnes choisies).
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'rotation_members' and policyname = 'rotation_members_select') then
    create policy rotation_members_select on rotation_members for select to authenticated
  using (household_id in (select auth_household_ids()));
  end if;
end $$;
grant select on rotation_agreements, rotation_members, rotation_slots, rotation_occurrences to authenticated;

create or replace function next_school_holiday(p_from date)
returns date language sql stable security definer set search_path = public as $$
  select min(d::date) from app_settings s,
         jsonb_array_elements_text(case when jsonb_typeof(s.value) = 'array' then s.value else '[]'::jsonb end) d
   where s.key = 'vacances_scolaires' and d::date > p_from
$$;
revoke execute on function next_school_holiday(date) from public, anon;
grant execute on function next_school_holiday(date) to authenticated;

create or replace function default_rotation_end(p_from date)
returns date language sql stable security definer set search_path = public as $$
  select coalesce(least(next_school_holiday(p_from), p_from + 200), p_from + 70)
$$;
revoke execute on function default_rotation_end(date) from public, anon;
grant execute on function default_rotation_end(date) to authenticated;

-- Familles d'un cercle que l'on peut inviter : un prénom d'adulte par
-- foyer, rien d'autre.
create or replace function rotation_candidate_families(p_hub uuid)
returns table (household_id uuid, label text)
language sql stable security definer set search_path = public as $$
  select hm2.household_id, 'Famille de ' || min(u.first_name)
    from hub_members m
    join household_members hm2 on hm2.user_id = m.user_id
    join users u on u.id = m.user_id
   where m.hub_id = p_hub and m.validated_at is not null
     and p_hub in (select auth_hub_ids())
     and hm2.household_id not in (select auth_household_ids())
   group by hm2.household_id
   order by 2
$$;
revoke execute on function rotation_candidate_families(uuid) from public, anon;
grant execute on function rotation_candidate_families(uuid) to authenticated;

create or replace function rotation_household_in_hub(p_household uuid, p_hub uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from hub_members m join household_members h on h.user_id = m.user_id
                  where m.hub_id = p_hub and h.household_id = p_household and m.validated_at is not null)
$$;
revoke execute on function rotation_household_in_hub(uuid, uuid) from public, anon, authenticated;

create or replace function propose_rotation(
  p_trip uuid, p_hub uuid, p_households uuid[], p_pattern text,
  p_slots jsonb, p_ends_on date)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  t trips%rowtype;
  v_id uuid;
  v_start date := current_date + 1;
  v_end date;
  v_hh uuid;
  v_pos smallint := 0;
  v_slot jsonb;
  v_me text;
  m record;
begin
  select * into t from trips where id = p_trip;
  if t.id is null or t.household_id not in (select auth_household_ids()) or t.activity_id is null then
    raise exception 'Choisissez un trajet régulier de votre foyer';
  end if;
  if p_hub not in (select auth_hub_ids()) then
    raise exception 'Choisissez un de vos cercles';
  end if;
  if p_households is null or cardinality(p_households) < 1 or cardinality(p_households) > 3
     or (select count(distinct x) from unnest(p_households) x) <> cardinality(p_households)
     or t.household_id = any(p_households) then
    raise exception 'Un tour de rôle réunit de 2 à 4 familles';
  end if;
  foreach v_hh in array p_households loop
    if not rotation_household_in_hub(v_hh, p_hub) then
      raise exception 'Chaque famille doit faire partie du cercle';
    end if;
  end loop;
  if p_pattern not in ('jours', 'semaines') then
    raise exception 'Choisissez « par jour » ou « une semaine sur deux »';
  end if;
  v_end := coalesce(p_ends_on, default_rotation_end(v_start));
  if v_end <= v_start or v_end > v_start + 200 then
    raise exception 'La fin de l’accord doit tomber dans les 200 prochains jours';
  end if;

  insert into rotation_agreements (hub_id, created_by, direction, label, pattern, starts_on, ends_on)
  values (p_hub, auth.uid(), t.direction,
          coalesce((select label from activities where id = t.activity_id), 'Trajet régulier'),
          p_pattern, v_start, v_end)
  returning id into v_id;

  insert into rotation_members (agreement_id, household_id, activity_id, accepted_by, accepted_at, position)
  values (v_id, t.household_id, t.activity_id, auth.uid(), now(), 0);
  foreach v_hh in array p_households loop
    v_pos := v_pos + 1;
    insert into rotation_members (agreement_id, household_id, position) values (v_id, v_hh, v_pos);
  end loop;

  if p_pattern = 'jours' then
    if p_slots is null or jsonb_typeof(p_slots) <> 'array' or jsonb_array_length(p_slots) = 0 then
      raise exception 'Indiquez qui conduit chaque jour';
    end if;
    for v_slot in select * from jsonb_array_elements(p_slots) loop
      if (v_slot->>'household_id')::uuid not in (t.household_id) and not ((v_slot->>'household_id')::uuid = any(p_households)) then
        raise exception 'Chaque jour revient à une famille de l’accord';
      end if;
      insert into rotation_slots (agreement_id, weekday, driver_household_id)
      values (v_id, (v_slot->>'weekday')::smallint, (v_slot->>'household_id')::uuid)
      on conflict (agreement_id, weekday) do update set driver_household_id = excluded.driver_household_id;
    end loop;
  end if;

  select first_name into v_me from users where id = auth.uid();
  for m in select hm.user_id from household_members hm where hm.household_id = any(p_households) loop
    perform notify(m.user_id, 'message', null, null,
      'Un tour de rôle vous est proposé',
      format('%s propose un tour de rôle pour « %s » jusqu’au %s. Ouvrez Mon foyer pour choisir votre activité et accepter, ou refuser.',
        coalesce(v_me, 'Une famille'),
        (select label from rotation_agreements where id = v_id), to_char(v_end, 'DD/MM/YYYY')),
      'rotation:propose:' || v_id || ':' || m.user_id);
  end loop;
  return v_id;
end $$;
revoke execute on function propose_rotation(uuid, uuid, uuid[], text, jsonb, date) from public, anon;
grant execute on function propose_rotation(uuid, uuid, uuid[], text, jsonb, date) to authenticated;

-- Calendrier : les jours où la famille qui a proposé fait ce trajet.
create or replace function rotation_plan(p_agreement uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  a rotation_agreements%rowtype;
  n integer;
  r record;
  v_planned uuid;
begin
  select * into a from rotation_agreements where id = p_agreement;
  select count(*) into n from rotation_members where agreement_id = p_agreement;
  for r in
    select distinct (t.scheduled_at at time zone 'Europe/Brussels')::date as d
      from trips t join rotation_members m0 on m0.agreement_id = p_agreement and m0.position = 0
     where t.household_id = m0.household_id and t.activity_id = m0.activity_id
       and t.direction = a.direction and t.status <> 'annule'
       and (t.scheduled_at at time zone 'Europe/Brussels')::date between a.starts_on and a.ends_on
  loop
    if a.pattern = 'jours' then
      select driver_household_id into v_planned from rotation_slots
       where agreement_id = p_agreement and weekday = extract(isodow from r.d);
    else
      select household_id into v_planned from rotation_members
       where agreement_id = p_agreement
         and position = (((r.d - a.starts_on) / 7) % n);
    end if;
    if v_planned is not null then
      insert into rotation_occurrences (agreement_id, on_date, planned_household_id, driver_household_id)
      values (p_agreement, r.d, v_planned, v_planned)
      on conflict (agreement_id, on_date) do nothing;
    end if;
  end loop;
end $$;
revoke execute on function rotation_plan(uuid) from public, anon, authenticated;

-- Pose les trajets à venir. Idempotente : une date déjà posée n'est pas
-- retouchée ; un trajet déjà conduit par quelqu'un d'autre est laissé
-- tel quel (« à compléter »).
create or replace function rotation_apply(p_agreement uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  a rotation_agreements%rowtype;
  o record;
  d rotation_members%rowtype;
  t trips%rowtype;
  m record;
  v_child uuid;
  v_mp uuid;
  v_req uuid;
begin
  select * into a from rotation_agreements where id = p_agreement;
  if a.status <> 'actif' then return; end if;
  perform set_config('mooveee.rotation', '1', true);
  for o in select * from rotation_occurrences
            where agreement_id = p_agreement and state <> 'applique'
              and on_date >= current_date and driver_household_id is not null
  loop
    select * into d from rotation_members
     where agreement_id = p_agreement and household_id = o.driver_household_id;
    select * into t from trips
     where household_id = d.household_id and activity_id = d.activity_id
       and direction = a.direction and status <> 'annule'
       and (scheduled_at at time zone 'Europe/Brussels')::date = o.on_date
     order by scheduled_at limit 1;
    if t.id is null or (t.driver_id is not null and t.driver_id not in
         (select user_id from household_members where household_id = d.household_id)) then
      update rotation_occurrences set state = 'a_completer'
       where agreement_id = p_agreement and on_date = o.on_date;
      continue;
    end if;
    v_mp := t.meeting_point_id;
    if v_mp is null and nullif(trim(coalesce(t.departure_zone, '')), '') is null then
      select id into v_mp from meeting_points where hub_id = a.hub_id order by is_default desc, created_at limit 1;
      if v_mp is null then
        update rotation_occurrences set state = 'a_completer'
         where agreement_id = p_agreement and on_date = o.on_date;
        continue;
      end if;
    end if;
    update trips set driver_id = coalesce(driver_id, d.accepted_by), hub_id = a.hub_id,
           meeting_point_id = v_mp, published_to_hub = true, status = 'couvert', updated_at = now()
     where id = t.id;

    for m in select * from rotation_members
              where agreement_id = p_agreement and household_id <> d.household_id loop
      select child_id into v_child from activities where id = m.activity_id;
      if v_child is null then continue; end if;
      select id into v_req from trip_requests
       where trip_id = t.id and child_id = v_child and status = 'accepte';
      if v_req is null then
        insert into trip_requests (trip_id, requester_id, requester_household_id, child_id,
                                   status, message, responded_at, rotation_agreement_id)
        values (t.id, m.accepted_by, m.household_id, v_child, 'accepte',
                'Tour de rôle', now(), p_agreement);
      end if;
      insert into trip_children (trip_id, child_id) values (t.id, v_child)
      on conflict (trip_id, child_id) do nothing;
    end loop;
    update rotation_occurrences set state = 'applique', driver_trip_id = t.id
     where agreement_id = p_agreement and on_date = o.on_date;
  end loop;
  perform set_config('mooveee.rotation', '', true);
end $$;
revoke execute on function rotation_apply(uuid) from public, anon, authenticated;

create or replace function accept_rotation(p_agreement uuid, p_activity uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  a rotation_agreements%rowtype;
  v_hh uuid;
  v_dir_ok boolean;
  m record;
begin
  select * into a from rotation_agreements where id = p_agreement;
  if a.id is null or a.status <> 'propose' then
    raise exception 'Ce tour de rôle n’attend plus de réponse';
  end if;
  select household_id into v_hh from rotation_members
   where agreement_id = p_agreement and household_id in (select auth_household_ids())
     and accepted_at is null limit 1;
  if v_hh is null then
    raise exception 'Aucune réponse attendue de votre foyer';
  end if;
  select exists (select 1 from activities where id = p_activity and household_id = v_hh) into v_dir_ok;
  if not v_dir_ok then
    raise exception 'Choisissez une activité de votre foyer';
  end if;
  update rotation_members set activity_id = p_activity, accepted_by = auth.uid(), accepted_at = now()
   where agreement_id = p_agreement and household_id = v_hh;

  if not exists (select 1 from rotation_members where agreement_id = p_agreement and accepted_at is null) then
    update rotation_agreements set status = 'actif' where id = p_agreement;
    perform rotation_plan(p_agreement);
    perform rotation_apply(p_agreement);
    for m in select hm.user_id, rm.household_id from rotation_members rm
               join household_members hm on hm.household_id = rm.household_id
              where rm.agreement_id = p_agreement loop
      perform notify(m.user_id, 'message', null, null,
        'Tour de rôle en place',
        format('Toutes les familles ont accepté « %s ». Vos jours : %s. Un empêchement ? Désistez-vous sur le trajet : une autre famille de l’accord pourra le reprendre.',
          a.label,
          coalesce((select string_agg(to_char(o.on_date, 'DD/MM'), ', ' order by o.on_date)
                      from (select on_date from rotation_occurrences
                             where agreement_id = p_agreement and driver_household_id = m.household_id
                             order by on_date limit 6) o), 'aucun pour l’instant')),
        'rotation:actif:' || p_agreement || ':' || m.user_id);
    end loop;
    return 'actif';
  end if;
  return 'en_attente';
end $$;
revoke execute on function accept_rotation(uuid, uuid) from public, anon;
grant execute on function accept_rotation(uuid, uuid) to authenticated;

create or replace function decline_rotation(p_agreement uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  m record;
begin
  update rotation_agreements set status = 'termine'
   where id = p_agreement and status = 'propose'
     and id in (select auth_rotation_ids());
  if not found then
    raise exception 'Ce tour de rôle n’attend plus de réponse';
  end if;
  for m in select hm.user_id from rotation_members rm
             join household_members hm on hm.household_id = rm.household_id
            where rm.agreement_id = p_agreement and rm.household_id not in (select auth_household_ids()) loop
    perform notify(m.user_id, 'message', null, null, 'Tour de rôle non retenu',
      'Une famille a décliné le tour de rôle. Rien n’a été posé dans les calendriers.',
      'rotation:refus:' || p_agreement || ':' || m.user_id);
  end loop;
end $$;
revoke execute on function decline_rotation(uuid) from public, anon;
grant execute on function decline_rotation(uuid) to authenticated;

-- « Je le fais » : une famille de l'accord reprend un jour resté sans
-- conducteur après un désistement. L'enfant de la famille qui reprend
-- monte aussi (demande acceptée).
create or replace function rotation_take_over(p_trip uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  o rotation_occurrences%rowtype;
  t trips%rowtype;
  me rotation_members%rowtype;
  v_child uuid;
begin
  select * into o from rotation_occurrences where driver_trip_id = p_trip
    and agreement_id in (select auth_rotation_ids()) limit 1;
  select * into t from trips where id = p_trip for update;
  if o.agreement_id is null or t.id is null then
    raise exception 'Ce trajet ne fait pas partie de vos tours de rôle';
  end if;
  if t.driver_id is not null then
    raise exception 'Ce trajet a déjà un conducteur';
  end if;
  if t.status = 'annule' or t.scheduled_at < now() then
    raise exception 'Ce trajet n’est plus à venir';
  end if;
  select * into me from rotation_members where agreement_id = o.agreement_id
     and household_id in (select auth_household_ids()) limit 1;
  perform set_config('mooveee.rotation', '1', true);
  update trips set driver_id = auth.uid(), published_to_hub = true, status = 'couvert', updated_at = now()
   where id = p_trip;
  if me.household_id <> t.household_id then
    select child_id into v_child from activities where id = me.activity_id;
    if v_child is not null and not exists (select 1 from trip_requests
         where trip_id = p_trip and child_id = v_child and status = 'accepte') then
      insert into trip_requests (trip_id, requester_id, requester_household_id, child_id,
                                 status, message, responded_at, rotation_agreement_id)
      values (p_trip, auth.uid(), me.household_id, v_child, 'accepte', 'Tour de rôle', now(), o.agreement_id);
      insert into trip_children (trip_id, child_id) values (p_trip, v_child)
      on conflict (trip_id, child_id) do nothing;
    end if;
  end if;
  update rotation_occurrences set driver_household_id = me.household_id
   where agreement_id = o.agreement_id and on_date = o.on_date;
  perform set_config('mooveee.rotation', '', true);
end $$;
revoke execute on function rotation_take_over(uuid) from public, anon;
grant execute on function rotation_take_over(uuid) to authenticated;

create or replace function renew_rotation(p_agreement uuid)
returns date language plpgsql security definer set search_path = public as $$
declare
  a rotation_agreements%rowtype;
  v_end date;
begin
  select * into a from rotation_agreements where id = p_agreement and id in (select auth_rotation_ids());
  if a.id is null or a.status <> 'actif' then
    raise exception 'Seul un tour de rôle en cours se renouvelle';
  end if;
  v_end := coalesce(least(next_school_holiday(a.ends_on), a.ends_on + 200), a.ends_on + (a.ends_on - a.starts_on));
  if v_end > a.starts_on + 200 then
    update rotation_agreements set starts_on = a.ends_on, ends_on = v_end where id = p_agreement;
  else
    update rotation_agreements set ends_on = v_end where id = p_agreement;
  end if;
  perform rotation_plan(p_agreement);
  perform rotation_apply(p_agreement);
  return v_end;
end $$;
revoke execute on function renew_rotation(uuid) from public, anon;
grant execute on function renew_rotation(uuid) to authenticated;

-- Vue d'ensemble pour une famille de l'accord : les familles (libellé
-- seulement), le calendrier, et SON équilibre en mots. Jamais le compte
-- des autres familles.
create or replace function rotation_overview()
returns table (
  agreement_id uuid, label text, direction trip_direction, pattern text, status text,
  starts_on date, ends_on date, hub_name text, families text, my_household_id uuid,
  awaiting_me boolean, waiting_count integer, my_days integer, past_total integer,
  balance text)
language sql stable security definer set search_path = public as $$
  select a.id, a.label, a.direction, a.pattern, a.status, a.starts_on, a.ends_on,
         (select name from hubs where id = a.hub_id),
         (select string_agg(coalesce((select 'Famille de ' || min(u.first_name) from household_members hm
                                        join users u on u.id = hm.user_id where hm.household_id = rm.household_id), 'Une famille'),
                            ', ' order by rm.position)
            from rotation_members rm where rm.agreement_id = a.id),
         me.household_id,
         me.accepted_at is null,
         (select count(*)::integer from rotation_members where agreement_id = a.id and accepted_at is null),
         (select count(*)::integer from rotation_occurrences o where o.agreement_id = a.id
             and o.driver_household_id = me.household_id and o.on_date < current_date),
         (select count(*)::integer from rotation_occurrences o where o.agreement_id = a.id and o.on_date < current_date),
         case
           when (select count(*) from rotation_occurrences o where o.agreement_id = a.id and o.on_date < current_date) = 0
             then 'Pas encore de trajet passé'
           else (select case
                   when abs(mine - total::numeric / n) <= 1 then 'Équilibré'
                   when mine > total::numeric / n then 'Vous en faites un peu plus'
                   else 'Vous en faites un peu moins' end
                   from (select
                     (select count(*) from rotation_occurrences o where o.agreement_id = a.id
                         and o.driver_household_id = me.household_id and o.on_date < current_date) as mine,
                     (select count(*) from rotation_occurrences o where o.agreement_id = a.id and o.on_date < current_date) as total,
                     (select count(*) from rotation_members where agreement_id = a.id) as n) x)
         end
    from rotation_agreements a
    join rotation_members me on me.agreement_id = a.id and me.household_id in (select auth_household_ids())
   where a.status <> 'termine' or a.ends_on >= current_date - 7
   order by a.status, a.starts_on
$$;
revoke execute on function rotation_overview() from public, anon;
grant execute on function rotation_overview() to authenticated;

-- Jours à venir d'un accord : qui conduit (libellé de famille), et si un
-- jour est resté sans conducteur après un désistement.
create or replace function rotation_upcoming(p_agreement uuid)
returns table (on_date date, family text, mine boolean, trip_id uuid, sans_conducteur boolean, state text)
language sql stable security definer set search_path = public as $$
  select o.on_date,
         coalesce((select 'Famille de ' || min(u.first_name) from household_members hm
                     join users u on u.id = hm.user_id where hm.household_id = o.driver_household_id), 'Personne'),
         o.driver_household_id in (select auth_household_ids()),
         o.driver_trip_id,
         o.driver_trip_id is not null and (select t.driver_id is null from trips t where t.id = o.driver_trip_id),
         o.state
    from rotation_occurrences o
   where o.agreement_id = p_agreement and p_agreement in (select auth_rotation_ids())
     and o.on_date >= current_date
   order by o.on_date
   limit 12
$$;
revoke execute on function rotation_upcoming(uuid) from public, anon;
grant execute on function rotation_upcoming(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.notify_trip_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t      trips%rowtype;
  quand  text;
  sens   text;
  m      record;
  qui    text;
begin
  -- 0065 : les réservations posées par un tour de rôle accepté ne
  -- déclenchent pas « Une famille demande à vous contacter ».
  if current_setting('mooveee.rotation', true) = '1' then
    return new;
  end if;
  select * into t from trips where id = new.trip_id;
  quand := brussels_label(t.scheduled_at);
  sens := case when t.direction = 'aller' then 'l’aller' else 'le retour' end;

  if tg_op = 'INSERT' then
    select first_name into qui from users where id = new.requester_id;
    for m in select user_id from household_members where household_id = t.household_id loop
      perform notify(m.user_id, 'demande_recue', t.id, new.id,
        'Une famille demande à vous contacter',
        format('%s cherche une place pour un enfant sur %s du %s. Ouvrez la discussion ou refusez : rien n’est réservé à ce stade.',
          coalesce(qui, 'Un parent du hub'), sens, quand),
        format('recue:%s:%s', new.id, m.user_id));
    end loop;
    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'en_discussion' then
      for m in select user_id from household_members where household_id = new.requester_household_id loop
        perform notify(m.user_id, 'discussion_ouverte', t.id, new.id,
          'Discussion ouverte',
          format('Le conducteur accepte d’échanger sur %s du %s. Rien n’est réservé : convenez des conditions puis approuvez la même proposition.', sens, quand),
          format('discussion:%s:%s', new.id, m.user_id));
      end loop;
    elsif new.status in ('accepte', 'refuse') then
      for m in select user_id from household_members where household_id = new.requester_household_id loop
        perform notify(m.user_id,
          case when new.status = 'accepte' then 'demande_acceptee' else 'demande_refusee' end,
          t.id, new.id,
          case when new.status = 'accepte' then 'Place réservée' else 'Demande non retenue' end,
          case when new.status = 'accepte'
            then format('Les deux familles ont approuvé la même proposition : la place est réservée sur %s du %s.', sens, quand)
            else format('Votre demande pour %s du %s n’a pas été retenue. Votre besoin reste ouvert : vous pouvez chercher une autre place.', sens, quand)
          end,
          format('%s:%s:%s', new.status, new.id, m.user_id));
      end loop;
      if new.status = 'accepte' then
        for m in select user_id from household_members where household_id = t.household_id loop
          perform notify(m.user_id, 'demande_acceptee', t.id, new.id,
            'Place réservée',
            format('La place est réservée sur %s du %s. Le prénom de l’enfant est maintenant visible sur le trajet.', sens, quand),
            format('accepte_conducteur:%s:%s', new.id, m.user_id));
        end loop;
      end if;
    elsif new.status = 'annule' then
      for m in select user_id from household_members where household_id = t.household_id loop
        perform notify(m.user_id, 'demande_annulee', t.id, new.id,
          'Demande retirée',
          format('Une famille a retiré sa demande pour %s du %s.', sens, quand),
          format('annule:%s:%s', new.id, m.user_id));
      end loop;
    elsif new.status = 'expire' then
      for m in select user_id from household_members
               where household_id in (new.requester_household_id, t.household_id) loop
        perform notify(m.user_id, 'demande_expiree', t.id, new.id,
          'Demande expirée',
          format('La demande pour %s du %s a expiré sans réservation. Aucune place n’est bloquée ; le besoin peut être relancé.', sens, quand),
          format('expire:%s:%s', new.id, m.user_id));
      end loop;
    end if;
  end if;
  return new;
end
$function$;
