-- 0073 — Tour de rôle : « Stage ou vacances » et allers/retours séparés
-- (retour client du 29/12, point 1, avant le pilote).
-- - Correctif « Aucune autre famille dans ce cercle » : le formulaire
--   présélectionnait le premier cercle renvoyé (ordre non défini). Un parent
--   membre de deux cercles tombait sur son cercle « En démarrage » (lui
--   seul) au lieu du cercle du club. rotation_my_circles() renvoie ses
--   cercles avec le nombre d'autres familles, les plus fournis d'abord.
-- - Deux types : « Toute l'année » (kind = 'annee', inchangé) et « Stage ou
--   vacances » (kind = 'stage') avec une date de début et de fin, tous les
--   jours de la période (week-end en option).
-- - Deux partages pour un stage : « Chacun sa journée » (split = 'journee' :
--   la même famille fait l'aller et le retour) ou « Aller et retour
--   séparés » (split = 'aller_retour' : les cases se suivent aller, retour,
--   aller… et tournent entre les familles, donc jamais les deux trajets
--   d'un même jour pour la même famille dès deux familles).
-- - Mooveee PROPOSE un tableau équilibré. Chaque famille peut changer une
--   case avant d'accepter ; un changement remet à zéro l'accord des AUTRES
--   familles, qui doivent accepter le nouveau tableau. Rien ne s'applique
--   avant l'accord de toutes (interdit 4), comme pour « Toute l'année ».
-- - rotation_occurrences prend un sens (direction) : une case par date ET
--   par sens. Les accords existants reçoivent le sens de leur accord.
-- Aucune donnée supprimée. Idempotente.

alter table rotation_agreements add column if not exists kind text not null default 'annee';
alter table rotation_agreements add column if not exists split text not null default 'journee';
alter table rotation_agreements add column if not exists include_weekend boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'rotation_agreements_kind_check') then
    alter table rotation_agreements add constraint rotation_agreements_kind_check check (kind in ('annee', 'stage'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'rotation_agreements_split_check') then
    alter table rotation_agreements add constraint rotation_agreements_split_check check (split in ('journee', 'aller_retour'));
  end if;
end $$;

alter table rotation_occurrences add column if not exists direction trip_direction;
update rotation_occurrences o set direction = a.direction
  from rotation_agreements a where a.id = o.agreement_id and o.direction is null;
alter table rotation_occurrences alter column direction set not null;
do $$ begin
  if exists (select 1 from pg_index i join pg_class c on c.oid = i.indexrelid
              where c.relname = 'rotation_occurrences_pkey' and i.indnatts = 2) then
    alter table rotation_occurrences drop constraint rotation_occurrences_pkey;
    alter table rotation_occurrences add constraint rotation_occurrences_pkey primary key (agreement_id, on_date, direction);
  end if;
end $$;

-- Cercles où l'on peut organiser un tour de rôle : nom et nombre d'autres
-- familles validées (un compte, aucune identité).
create or replace function rotation_my_circles()
returns table (hub_id uuid, name text, other_families integer)
language sql stable security definer set search_path = public as $$
  select h.id, h.name,
         (select count(distinct hm2.household_id)::integer
            from hub_members m join household_members hm2 on hm2.user_id = m.user_id
           where m.hub_id = h.id and m.validated_at is not null
             and hm2.household_id not in (select auth_household_ids()))
    from hubs h
   where h.id in (select auth_hub_ids())
   order by 3 desc, 2
$$;
revoke execute on function rotation_my_circles() from public, anon;
grant execute on function rotation_my_circles() to authenticated;

-- Tableau équilibré d'un stage. Cases dans l'ordre (date, aller puis
-- retour), famille = rang de la case modulo le nombre de familles.
create or replace function rotation_stage_table(p_agreement uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  a rotation_agreements%rowtype;
  n integer;
  d date;
  i integer := 0;
  k integer;
  v_dir trip_direction;
  v_hh uuid;
begin
  select * into a from rotation_agreements where id = p_agreement;
  if a.kind <> 'stage' then return; end if;
  select count(*) into n from rotation_members where agreement_id = p_agreement;
  for d in select g::date from generate_series(a.starts_on, a.ends_on, interval '1 day') g loop
    if not a.include_weekend and extract(isodow from d) in (6, 7) then continue; end if;
    foreach v_dir in array array['aller', 'retour']::trip_direction[] loop
      k := case when a.split = 'aller_retour' then 2 * i + (case when v_dir = 'retour' then 1 else 0 end) else i end;
      select household_id into v_hh from rotation_members
       where agreement_id = p_agreement and position = k % n;
      insert into rotation_occurrences (agreement_id, on_date, direction, planned_household_id, driver_household_id)
      values (p_agreement, d, v_dir, v_hh, v_hh)
      on conflict (agreement_id, on_date, direction) do nothing;
    end loop;
    i := i + 1;
  end loop;
end $$;
revoke execute on function rotation_stage_table(uuid) from public, anon, authenticated;

create or replace function propose_rotation_stage(
  p_trip uuid, p_hub uuid, p_households uuid[], p_split text,
  p_starts_on date, p_ends_on date, p_weekend boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  t trips%rowtype;
  v_id uuid;
  v_hh uuid;
  v_pos smallint := 0;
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
  if p_split is null or p_split not in ('journee', 'aller_retour') then
    raise exception 'Choisissez « Chacun sa journée » ou « Aller et retour séparés »';
  end if;
  if p_starts_on is null or p_ends_on is null or p_starts_on <= current_date
     or p_ends_on <= p_starts_on or p_ends_on > p_starts_on + 30 then
    raise exception 'Le stage commence demain au plus tôt et dure de 2 à 31 jours';
  end if;
  if not coalesce(p_weekend, false)
     and not exists (select 1 from generate_series(p_starts_on, p_ends_on, interval '1 day') g
                      where extract(isodow from g) < 6) then
    raise exception 'Cette période ne compte que des jours de week-end';
  end if;

  insert into rotation_agreements (hub_id, created_by, direction, label, pattern, starts_on, ends_on,
                                   kind, split, include_weekend)
  values (p_hub, auth.uid(), t.direction,
          coalesce((select label from activities where id = t.activity_id), 'Stage'),
          'jours', p_starts_on, p_ends_on, 'stage', p_split, coalesce(p_weekend, false))
  returning id into v_id;

  insert into rotation_members (agreement_id, household_id, activity_id, accepted_by, accepted_at, position)
  values (v_id, t.household_id, t.activity_id, auth.uid(), now(), 0);
  foreach v_hh in array p_households loop
    v_pos := v_pos + 1;
    insert into rotation_members (agreement_id, household_id, position) values (v_id, v_hh, v_pos);
  end loop;

  perform rotation_stage_table(v_id);

  select first_name into v_me from users where id = auth.uid();
  for m in select hm.user_id from household_members hm where hm.household_id = any(p_households) loop
    perform notify(m.user_id, 'message', null, null,
      'Un tour de rôle vous est proposé',
      format('%s propose un tour de rôle pour « %s » du %s au %s. Ouvrez Mon foyer : vous pouvez changer une case du tableau, puis accepter ou refuser.',
        coalesce(v_me, 'Une famille'),
        (select label from rotation_agreements where id = v_id),
        to_char(p_starts_on, 'DD/MM'), to_char(p_ends_on, 'DD/MM/YYYY')),
      'rotation:propose:' || v_id || ':' || m.user_id);
  end loop;
  return v_id;
end $$;
revoke execute on function propose_rotation_stage(uuid, uuid, uuid[], text, date, date, boolean) from public, anon;
grant execute on function propose_rotation_stage(uuid, uuid, uuid[], text, date, date, boolean) to authenticated;

-- Changer une case avant l'accord complet. L'accord des autres familles
-- est remis à zéro : elles acceptent le nouveau tableau, personne n'est
-- assigné sans son action.
create or replace function rotation_swap_cell(
  p_agreement uuid, p_date date, p_direction trip_direction, p_household uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  a rotation_agreements%rowtype;
  v_me uuid;
  m record;
begin
  select household_id into v_me from rotation_members
   where agreement_id = p_agreement and household_id in (select auth_household_ids()) limit 1;
  select * into a from rotation_agreements where id = p_agreement;
  if v_me is null or a.id is null then
    raise exception 'Ce tour de rôle ne vous concerne pas';
  end if;
  if a.status <> 'propose' then
    raise exception 'Le tableau ne se change plus une fois accepté par toutes les familles';
  end if;
  if not exists (select 1 from rotation_members where agreement_id = p_agreement and household_id = p_household) then
    raise exception 'Chaque case revient à une famille de l’accord';
  end if;
  update rotation_occurrences set planned_household_id = p_household, driver_household_id = p_household
   where agreement_id = p_agreement and on_date = p_date and direction = p_direction
     and driver_household_id is distinct from p_household;
  if not found then return; end if;
  update rotation_members set accepted_at = null, accepted_by = null
   where agreement_id = p_agreement and household_id <> v_me and accepted_at is not null;
  for m in select hm.user_id from rotation_members rm
             join household_members hm on hm.household_id = rm.household_id
            where rm.agreement_id = p_agreement and rm.household_id <> v_me loop
    perform notify(m.user_id, 'message', null, null, 'Tableau du tour de rôle modifié',
      format('Une famille a changé le tableau de « %s ». Relisez-le dans Mon foyer et acceptez-le à nouveau : rien n’est posé avant l’accord de toutes.', a.label),
      'rotation:echange:' || p_agreement || ':' || m.user_id || ':' || p_date || ':' || p_direction);
  end loop;
end $$;
revoke execute on function rotation_swap_cell(uuid, date, trip_direction, uuid) from public, anon;
grant execute on function rotation_swap_cell(uuid, date, trip_direction, uuid) to authenticated;

-- Familles d'un accord (libellé, pour la liste « Échanger »).
create or replace function rotation_families(p_agreement uuid)
returns table (household_id uuid, label text, mine boolean)
language sql stable security definer set search_path = public as $$
  select rm.household_id,
         coalesce((select 'Famille de ' || min(u.first_name) from household_members hm
                     join users u on u.id = hm.user_id where hm.household_id = rm.household_id), 'Une famille'),
         rm.household_id in (select auth_household_ids())
    from rotation_members rm
   where rm.agreement_id = p_agreement and p_agreement in (select auth_rotation_ids())
   order by rm.position
$$;
revoke execute on function rotation_families(uuid) from public, anon;
grant execute on function rotation_families(uuid) to authenticated;

-- « Toute l'année » : inchangé, la case reçoit le sens de l'accord. Un
-- stage a déjà son tableau (rotation_stage_table).
create or replace function rotation_plan(p_agreement uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  a rotation_agreements%rowtype;
  n integer;
  r record;
  v_planned uuid;
begin
  select * into a from rotation_agreements where id = p_agreement;
  if a.kind = 'stage' then return; end if;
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
      insert into rotation_occurrences (agreement_id, on_date, direction, planned_household_id, driver_household_id)
      values (p_agreement, r.d, a.direction, v_planned, v_planned)
      on conflict (agreement_id, on_date, direction) do nothing;
    end if;
  end loop;
end $$;
revoke execute on function rotation_plan(uuid) from public, anon, authenticated;

-- Pose les trajets : même logique que 0065, par case (date ET sens). Un jour
-- de stage sans trajet dans le calendrier de la famille qui conduit reste
-- « à compléter ».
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
    t := null;
    select * into t from trips
     where household_id = d.household_id and activity_id = d.activity_id
       and direction = o.direction and status <> 'annule'
       and (scheduled_at at time zone 'Europe/Brussels')::date = o.on_date
     order by scheduled_at limit 1;
    if t.id is null or (t.driver_id is not null and t.driver_id not in
         (select user_id from household_members where household_id = d.household_id)) then
      update rotation_occurrences set state = 'a_completer'
       where agreement_id = p_agreement and on_date = o.on_date and direction = o.direction;
      continue;
    end if;
    v_mp := t.meeting_point_id;
    if v_mp is null and nullif(trim(coalesce(t.departure_zone, '')), '') is null then
      select id into v_mp from meeting_points where hub_id = a.hub_id order by is_default desc, created_at limit 1;
      if v_mp is null then
        update rotation_occurrences set state = 'a_completer'
         where agreement_id = p_agreement and on_date = o.on_date and direction = o.direction;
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
     where agreement_id = p_agreement and on_date = o.on_date and direction = o.direction;
  end loop;
  perform set_config('mooveee.rotation', '', true);
end $$;
revoke execute on function rotation_apply(uuid) from public, anon, authenticated;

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
   where agreement_id = o.agreement_id and on_date = o.on_date and direction = o.direction;
  perform set_config('mooveee.rotation', '', true);
end $$;
revoke execute on function rotation_take_over(uuid) from public, anon;
grant execute on function rotation_take_over(uuid) to authenticated;

-- Un stage ne se renouvelle pas : on en propose un autre.
create or replace function renew_rotation(p_agreement uuid)
returns date language plpgsql security definer set search_path = public as $$
declare
  a rotation_agreements%rowtype;
  v_end date;
begin
  select * into a from rotation_agreements where id = p_agreement and id in (select auth_rotation_ids());
  if a.id is null or a.status <> 'actif' or a.kind = 'stage' then
    raise exception 'Seul un tour de rôle « Toute l’année » en cours se renouvelle';
  end if;
  v_end := case when next_school_holiday(a.ends_on) is null
                then a.ends_on + (a.ends_on - a.starts_on)
                else least(next_school_holiday(a.ends_on), a.ends_on + 200) end;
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

-- Jours à venir, ou tableau proposé : une ligne par case (date, sens).
drop function if exists rotation_upcoming(uuid);
create function rotation_upcoming(p_agreement uuid)
returns table (on_date date, direction trip_direction, family text, driver_household_id uuid,
               mine boolean, trip_id uuid, sans_conducteur boolean, state text)
language sql stable security definer set search_path = public as $$
  select o.on_date, o.direction,
         coalesce((select 'Famille de ' || min(u.first_name) from household_members hm
                     join users u on u.id = hm.user_id where hm.household_id = o.driver_household_id), 'Personne'),
         o.driver_household_id,
         o.driver_household_id in (select auth_household_ids()),
         o.driver_trip_id,
         o.driver_trip_id is not null and (select t.driver_id is null from trips t where t.id = o.driver_trip_id),
         o.state
    from rotation_occurrences o
   where o.agreement_id = p_agreement and p_agreement in (select auth_rotation_ids())
     and o.on_date >= current_date
   order by o.on_date, o.direction
   limit 62
$$;
revoke execute on function rotation_upcoming(uuid) from public, anon;
grant execute on function rotation_upcoming(uuid) to authenticated;

drop function if exists rotation_overview();
create function rotation_overview()
returns table (
  agreement_id uuid, label text, direction trip_direction, pattern text, status text,
  starts_on date, ends_on date, hub_name text, families text, my_household_id uuid,
  awaiting_me boolean, waiting_count integer, my_days integer, past_total integer,
  balance text, kind text, split text)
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
         end,
         a.kind, a.split
    from rotation_agreements a
    join rotation_members me on me.agreement_id = a.id and me.household_id in (select auth_household_ids())
   where a.status <> 'termine' or a.ends_on >= current_date - 7
   order by a.status, a.starts_on
$$;
revoke execute on function rotation_overview() from public, anon;
grant execute on function rotation_overview() to authenticated;
