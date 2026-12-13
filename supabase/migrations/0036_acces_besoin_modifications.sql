-- 0036 — Lots A, B et E du guide (PLAN.md)
--
-- A05  adultes autorisés par enfant (demander, conduire, recevoir),
--      révocables ; ils alimentent la proposition.
-- A06  journal des demandes, validations, retraits et suspensions d'un hub.
-- B15  un relais dans la proposition : lieu, heure, adulte nommé.
-- E55-57 modification APRÈS réservation : nouvelle version, l'ancien
--      plan reste en vigueur tant que les deux familles n'ont pas
--      approuvé la nouvelle ; un refus la clôt sans toucher au plan.
-- E59-61 liens facultatifs entre familles, et blocage.
-- E64-65 déplacer une seule date ; arrêter les dates futures d'une série.
-- E69  suspendre les nouvelles demandes d'un membre du hub.
--
-- À appliquer APRÈS 0035. Idempotente.

-- =========================================================================
-- A05 — Adultes autorisés par enfant
-- =========================================================================
create table if not exists child_authorized_adults (
  id           uuid primary key default gen_random_uuid(),
  child_id     uuid not null references children(id) on delete cascade,
  name         text not null check (length(trim(name)) between 2 and 80),
  relation     text check (relation is null or length(relation) <= 60),
  can_request  boolean not null default false,
  can_drive    boolean not null default false,
  can_receive  boolean not null default true,
  revoked_at   timestamptz,
  created_by   uuid not null references users(id) on delete cascade,
  created_at   timestamptz not null default now()
);
create index if not exists caa_child_idx on child_authorized_adults (child_id);

alter table child_authorized_adults enable row level security;

drop policy if exists caa_household_all on child_authorized_adults;
create policy caa_household_all on child_authorized_adults for all
  using (exists (select 1 from children c where c.id = child_id
                 and c.household_id in (select auth_household_ids())))
  with check (created_by = auth.uid()
              and exists (select 1 from children c where c.id = child_id
                          and c.household_id in (select auth_household_ids())));

grant select, insert, update, delete on child_authorized_adults to authenticated;
grant all on child_authorized_adults to service_role;
revoke all on child_authorized_adults from anon;

-- =========================================================================
-- A06 / E69 — Journal du hub et suspension
-- =========================================================================
-- Suspension dans une table À PART, lisible des seuls responsables :
-- hub_members est lisible par tout le hub, une colonne y rendrait la
-- suspension visible de tous (sanction publique, interdit n° 5).
create table if not exists hub_member_suspensions (
  hub_id        uuid not null references hubs(id) on delete cascade,
  user_id       uuid not null references users(id) on delete cascade,
  suspended_by  uuid references users(id) on delete set null,
  suspended_at  timestamptz not null default now(),
  primary key (hub_id, user_id)
);
alter table hub_member_suspensions enable row level security;
drop policy if exists hms_admin_select on hub_member_suspensions;
create policy hms_admin_select on hub_member_suspensions for select
  using (hub_id in (select auth_hub_admin_ids()));
drop policy if exists hms_admin_insert on hub_member_suspensions;
create policy hms_admin_insert on hub_member_suspensions for insert
  with check (hub_id in (select auth_hub_admin_ids()) and suspended_by = auth.uid()
              and user_id <> auth.uid());
drop policy if exists hms_admin_delete on hub_member_suspensions;
create policy hms_admin_delete on hub_member_suspensions for delete
  using (hub_id in (select auth_hub_admin_ids()));
grant select, insert, delete on hub_member_suspensions to authenticated;
grant all on hub_member_suspensions to service_role;
revoke all on hub_member_suspensions from anon;

create table if not exists hub_membership_log (
  id         uuid primary key default gen_random_uuid(),
  hub_id     uuid not null references hubs(id) on delete cascade,
  user_id    uuid references users(id) on delete set null,
  action     text not null check (action in (
               'demande', 'validation', 'retrait', 'nomme_responsable',
               'responsable_retire', 'suspension', 'levee_suspension')),
  actor_id   uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists hml_hub_idx on hub_membership_log (hub_id, created_at desc);

alter table hub_membership_log enable row level security;
drop policy if exists hml_admin_select on hub_membership_log;
create policy hml_admin_select on hub_membership_log for select
  using (hub_id in (select auth_hub_admin_ids()));
grant select on hub_membership_log to authenticated;
grant all on hub_membership_log to service_role;
revoke all on hub_membership_log from anon;

create or replace function log_hub_membership()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into hub_membership_log (hub_id, user_id, action, actor_id)
    values (new.hub_id, new.user_id,
            case when new.validated_at is not null then 'validation' else 'demande' end,
            auth.uid());
  elsif tg_op = 'DELETE' then
    insert into hub_membership_log (hub_id, user_id, action, actor_id)
    values (old.hub_id, old.user_id, 'retrait', auth.uid());
    return old;
  else
    if old.validated_at is null and new.validated_at is not null then
      insert into hub_membership_log (hub_id, user_id, action, actor_id)
      values (new.hub_id, new.user_id, 'validation', auth.uid());
    end if;
    if old.is_admin is distinct from new.is_admin then
      insert into hub_membership_log (hub_id, user_id, action, actor_id)
      values (new.hub_id, new.user_id,
              case when new.is_admin then 'nomme_responsable' else 'responsable_retire' end,
              auth.uid());
    end if;
  end if;
  return new;
end
$$;

drop trigger if exists trg_log_hub_membership on hub_members;
create trigger trg_log_hub_membership
  after insert or update or delete on hub_members
  for each row execute function log_hub_membership();

create or replace function log_hub_suspension()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into hub_membership_log (hub_id, user_id, action, actor_id)
  values (coalesce(new.hub_id, old.hub_id), coalesce(new.user_id, old.user_id),
          case when tg_op = 'INSERT' then 'suspension' else 'levee_suspension' end,
          auth.uid());
  return coalesce(new, old);
end
$$;

drop trigger if exists trg_log_hub_suspension on hub_member_suspensions;
create trigger trg_log_hub_suspension
  after insert or delete on hub_member_suspensions
  for each row execute function log_hub_suspension();

-- =========================================================================
-- E59-61 — Liens entre familles et blocage
-- =========================================================================
create table if not exists family_links (
  id                uuid primary key default gen_random_uuid(),
  household_a       uuid not null references households(id) on delete cascade,
  household_b       uuid not null references households(id) on delete cascade,
  status            text not null default 'propose' check (status in ('propose', 'accepte')),
  proposed_by       uuid not null references households(id) on delete cascade,
  created_at        timestamptz not null default now(),
  accepted_at       timestamptz,
  check (household_a < household_b),
  unique (household_a, household_b)
);

create table if not exists family_blocks (
  id                 uuid primary key default gen_random_uuid(),
  blocker_household  uuid not null references households(id) on delete cascade,
  blocked_household  uuid not null references households(id) on delete cascade,
  created_by         uuid not null references users(id) on delete cascade,
  created_at         timestamptz not null default now(),
  check (blocker_household <> blocked_household),
  unique (blocker_household, blocked_household)
);

alter table family_links enable row level security;
alter table family_blocks enable row level security;

drop policy if exists fl_member_select on family_links;
create policy fl_member_select on family_links for select
  using (household_a in (select auth_household_ids())
         or household_b in (select auth_household_ids()));
-- Un blocage n'est visible QUE du foyer qui bloque : le foyer bloqué
-- n'en est pas informé (pas de sanction publique, interdit n° 5).
drop policy if exists fb_blocker_select on family_blocks;
create policy fb_blocker_select on family_blocks for select
  using (blocker_household in (select auth_household_ids()));
drop policy if exists fb_blocker_delete on family_blocks;
create policy fb_blocker_delete on family_blocks for delete
  using (blocker_household in (select auth_household_ids()));
drop policy if exists fl_member_delete on family_links;
create policy fl_member_delete on family_links for delete
  using (household_a in (select auth_household_ids())
         or household_b in (select auth_household_ids()));

grant select, delete on family_links, family_blocks to authenticated;
grant all on family_links, family_blocks to service_role;
revoke all on family_links, family_blocks from anon;

-- L'autre foyer d'une demande, vu depuis l'appelant.
create or replace function request_counterpart_household(p_request uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select case when r.requester_household_id in (select auth_household_ids())
              then t.household_id else r.requester_household_id end
  from trip_requests r join trips t on t.id = r.trip_id
  where r.id = p_request and is_trip_request_participant(r.id)
$$;

create or replace function my_household_for_request(p_request uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select case when r.requester_household_id in (select auth_household_ids())
              then r.requester_household_id else t.household_id end
  from trip_requests r join trips t on t.id = r.trip_id
  where r.id = p_request and is_trip_request_participant(r.id)
$$;

-- Un lien se propose après un trajet réellement partagé (planche 59).
create or replace function propose_family_link(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := my_household_for_request(p_request);
  v_other uuid := request_counterpart_household(p_request);
begin
  if v_me is null or v_other is null then
    raise exception 'Demande introuvable.';
  end if;
  if not exists (select 1 from trip_requests where id = p_request and status = 'accepte') then
    raise exception 'Un lien se propose après un trajet partagé.';
  end if;
  insert into family_links (household_a, household_b, proposed_by)
  values (least(v_me, v_other), greatest(v_me, v_other), v_me)
  on conflict (household_a, household_b) do nothing;
end
$$;

create or replace function accept_family_link(p_link uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update family_links set status = 'accepte', accepted_at = now()
   where id = p_link and status = 'propose'
     and proposed_by not in (select auth_household_ids())
     and (household_a in (select auth_household_ids())
          or household_b in (select auth_household_ids()));
  if not found then
    raise exception 'Ce lien ne peut pas être accepté par votre foyer.';
  end if;
end
$$;

create or replace function block_household_from_request(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := my_household_for_request(p_request);
  v_other uuid := request_counterpart_household(p_request);
begin
  if v_me is null or v_other is null then
    raise exception 'Demande introuvable.';
  end if;
  insert into family_blocks (blocker_household, blocked_household, created_by)
  values (v_me, v_other, auth.uid())
  on conflict do nothing;
  -- Bloquer retire aussi un éventuel lien.
  delete from family_links
   where household_a = least(v_me, v_other) and household_b = greatest(v_me, v_other);
end
$$;

-- Noms des foyers liés ou bloqués, pour l'appelant seulement.
create or replace function my_family_relations()
returns table (kind text, id uuid, other_household_name text, status text,
               proposed_by_me boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select 'lien', l.id, h.name, l.status,
         l.proposed_by in (select auth_household_ids()), l.created_at
  from family_links l
  join households h on h.id = case when l.household_a in (select auth_household_ids())
                                   then l.household_b else l.household_a end
  where l.household_a in (select auth_household_ids())
     or l.household_b in (select auth_household_ids())
  union all
  select 'blocage', b.id, h.name, 'bloque', true, b.created_at
  from family_blocks b join households h on h.id = b.blocked_household
  where b.blocker_household in (select auth_household_ids())
$$;

-- Nouvelles demandes : ni d'un foyer bloqué, ni d'un membre suspendu.
-- Vérifié par une fonction SECURITY DEFINER : dans une policy, un
-- sous-select subit la RLS de l'appelant, et le foyer bloqué ne voit
-- justement pas le blocage (CLAUDE.md, « security_invoker propage la RLS »).
create or replace function trip_request_allowed(p_trip uuid, p_household uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
           select 1 from trips t join family_blocks b
             on b.blocker_household = t.household_id
            and b.blocked_household = p_household
           where t.id = p_trip)
     and not exists (
           select 1 from trips t join hub_member_suspensions s
             on s.hub_id = t.hub_id and s.user_id = auth.uid()
           where t.id = p_trip)
$$;

drop policy if exists trip_requests_insert on trip_requests;
create policy trip_requests_insert on trip_requests for insert with check (
  requester_id = auth.uid()
  and requester_household_id in (select auth_household_ids())
  and child_belongs_to_household(child_id, requester_household_id)
  and trip_open_in_my_hubs(trip_id)
  and status = 'en_attente'
  and trip_request_allowed(trip_id, requester_household_id)
);

-- =========================================================================
-- B15 / E55-57 — Relais et modification versionnée après réservation
-- =========================================================================
alter table trip_request_proposals
  add column if not exists relay_label text,
  add column if not exists relay_at timestamptz,
  add column if not exists relay_adult text,
  add column if not exists rejected_at timestamptz,
  add column if not exists rejected_by uuid references users(id) on delete set null;

alter table trip_request_proposals drop constraint if exists trp_relay_complete;
alter table trip_request_proposals add constraint trp_relay_complete check (
  (relay_label is null and relay_at is null and relay_adult is null)
  or (length(trim(relay_label)) >= 3 and relay_at is not null
      and length(trim(relay_adult)) >= 2));

-- Ancienne signature (0034) remplacée par une signature avec relais.
drop function if exists propose_trip_request_terms(uuid, text, timestamptz, text, text, text, text, text);

create or replace function propose_trip_request_terms(
  p_request uuid, p_pickup_label text, p_pickup_at timestamptz,
  p_dropoff_label text, p_receiver_name text, p_booster text,
  p_emergency text, p_note text default null,
  p_relay_label text default null, p_relay_at timestamptz default null,
  p_relay_adult text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  req trip_requests%rowtype;
  v_my_household uuid;
  v_other uuid;
  v_version int;
  v_id uuid;
  m record;
begin
  if not is_trip_request_participant(p_request) then
    raise exception 'Vous ne participez pas à cette demande.';
  end if;
  select * into req from trip_requests where id = p_request for update;
  if req.status not in ('en_discussion', 'accepte') then
    raise exception 'La discussion n’est pas ouverte sur cette demande.';
  end if;
  v_my_household := my_household_for_request(p_request);
  v_other := request_counterpart_household(p_request);

  -- Une modification en attente à la fois : la nouvelle remplace la
  -- précédente non approuvée (qui est close, jamais effacée).
  update trip_request_proposals set rejected_at = now(), rejected_by = auth.uid()
   where request_id = p_request and rejected_at is null
     and (select count(*) from trip_request_approvals a where a.proposal_id = id) < 2;

  select coalesce(max(version), 0) + 1 into v_version
    from trip_request_proposals where request_id = p_request;

  insert into trip_request_proposals (request_id, version, author_id,
    pickup_label, pickup_at, dropoff_label, receiver_name, booster,
    emergency, note, relay_label, relay_at, relay_adult)
  values (p_request, v_version, auth.uid(), trim(p_pickup_label), p_pickup_at,
    trim(p_dropoff_label), trim(p_receiver_name), p_booster, trim(p_emergency),
    nullif(trim(coalesce(p_note, '')), ''),
    nullif(trim(coalesce(p_relay_label, '')), ''), p_relay_at,
    nullif(trim(coalesce(p_relay_adult, '')), ''))
  returning id into v_id;

  insert into trip_request_approvals (proposal_id, household_id, approved_by)
  values (v_id, v_my_household, auth.uid());

  for m in select user_id from household_members where household_id = v_other loop
    perform notify(m.user_id, 'proposition', req.trip_id, p_request,
      case when req.status = 'accepte' then 'Modification proposée' else 'Proposition à relire' end,
      case when req.status = 'accepte'
        then format('Une modification (version %s) du trajet réservé attend votre accord. Tant que vous ne l’avez pas approuvée, le plan actuel reste celui qui compte.', v_version)
        else format('Une proposition (version %s) attend votre accord. Rien n’est réservé tant que les deux familles n’ont pas approuvé la même version.', v_version) end,
      format('prop:%s:%s', v_id, m.user_id));
  end loop;
  return v_id;
end
$$;

create or replace function approve_trip_request_proposal(p_proposal uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  prop trip_request_proposals%rowtype;
  req  trip_requests%rowtype;
  v_latest int;
  v_count int;
begin
  select * into prop from trip_request_proposals where id = p_proposal;
  if not found or not is_trip_request_participant(prop.request_id) then
    raise exception 'Proposition introuvable.';
  end if;
  if prop.rejected_at is not null then
    raise exception 'Cette version a été close : relisez la plus récente.';
  end if;
  select * into req from trip_requests where id = prop.request_id for update;
  if req.status not in ('en_discussion', 'accepte') then
    raise exception 'Cette demande n’est plus en discussion.';
  end if;
  if req.status = 'en_discussion' and req.expires_at < now() then
    raise exception 'L’échéance est dépassée : la réservation n’a pas abouti.';
  end if;
  select max(version) into v_latest from trip_request_proposals where request_id = req.id;
  if prop.version <> v_latest then
    raise exception 'Une version plus récente existe : relisez-la avant d’approuver.';
  end if;

  insert into trip_request_approvals (proposal_id, household_id, approved_by)
  values (p_proposal, my_household_for_request(req.id), auth.uid())
  on conflict do nothing;

  select count(*) into v_count from trip_request_approvals
   where proposal_id = p_proposal
     and household_id in (req.requester_household_id, trip_request_driver_household(req.id));

  if v_count = 2 then
    if req.status = 'en_discussion' then
      perform reserve_trip_request(req.id);
      return 'reserve';
    end if;
    -- Après réservation : la nouvelle version devient le plan en vigueur,
    -- sans toucher aux places.
    return 'modification_acceptee';
  end if;
  return 'en_attente_autre';
end
$$;

-- Refuser une modification (planche 57) : la version est close, le plan
-- approuvé précédent reste en vigueur.
create or replace function reject_trip_request_proposal(p_proposal uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  prop trip_request_proposals%rowtype;
begin
  select * into prop from trip_request_proposals where id = p_proposal;
  if not found or not is_trip_request_participant(prop.request_id) then
    raise exception 'Proposition introuvable.';
  end if;
  if (select count(*) from trip_request_approvals where proposal_id = p_proposal) >= 2 then
    raise exception 'Cette version est déjà approuvée par les deux familles.';
  end if;
  update trip_request_proposals set rejected_at = now(), rejected_by = auth.uid()
   where id = p_proposal and rejected_at is null;
end
$$;

create or replace function withdraw_trip_request_approval(p_proposal uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  prop trip_request_proposals%rowtype;
begin
  select * into prop from trip_request_proposals where id = p_proposal;
  if not found or not is_trip_request_participant(prop.request_id) then
    raise exception 'Proposition introuvable.';
  end if;
  if (select count(*) from trip_request_approvals where proposal_id = p_proposal) >= 2 then
    raise exception 'Cette version est approuvée par les deux familles : proposez une modification.';
  end if;
  delete from trip_request_approvals
   where proposal_id = p_proposal
     and household_id in (select auth_household_ids());
end
$$;

-- =========================================================================
-- E64-65 — Une seule date, ou toute la suite d'une série
-- =========================================================================
alter table trips add column if not exists moved_from timestamptz;
alter table activities add column if not exists series_ends_on date;

-- Déplacer UNE date de son propre foyer. Si une autre famille a une place
-- ou une demande ouverte, on ne déplace pas en silence : la modification
-- passe par le dossier de la demande (planche 64).
create or replace function move_trip_occurrence(p_trip uuid, p_new_at timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare
  t trips%rowtype;
begin
  select * into t from trips where id = p_trip for update;
  if not found or t.household_id not in (select auth_household_ids()) then
    raise exception 'Trajet introuvable.';
  end if;
  if t.scheduled_at < now() then
    raise exception 'Une date passée ne se modifie pas.';
  end if;
  if exists (select 1 from trip_requests where trip_id = p_trip
             and status in ('en_attente', 'en_discussion', 'accepte')) then
    raise exception 'Une autre famille est concernée par ce trajet : proposez la modification dans le dossier de la demande.';
  end if;
  update trips
     set moved_from = coalesce(moved_from, scheduled_at),
         scheduled_at = p_new_at, updated_at = now()
   where id = p_trip;
end
$$;

-- Arrêter une série à partir d'une date : les trajets futurs sans autre
-- famille sont annulés, ceux qui en ont une sont listés et laissés
-- intacts (traités séparément, planche 65). Les dates passées ne bougent pas.
create or replace function stop_activity_series(p_activity uuid, p_from date)
returns table (annules integer, conserves integer)
language plpgsql security definer set search_path = public as $$
declare
  a activities%rowtype;
  v_annules integer;
  v_conserves integer;
begin
  select * into a from activities where id = p_activity;
  if not found or a.household_id not in (select auth_household_ids()) then
    raise exception 'Activité introuvable.';
  end if;
  if p_from < (now() at time zone 'Europe/Brussels')::date then
    raise exception 'Les dates passées restent inchangées : choisissez une date à venir.';
  end if;

  update activities set series_ends_on = p_from - 1 where id = p_activity;

  update trips t set status = 'annule', updated_at = now()
   where t.activity_id = p_activity
     and (t.scheduled_at at time zone 'Europe/Brussels')::date >= p_from
     and t.status <> 'annule'
     and not exists (select 1 from trip_requests r where r.trip_id = t.id
                     and r.status in ('en_attente', 'en_discussion', 'accepte'));
  get diagnostics v_annules = row_count;

  select count(*) into v_conserves from trips t
   where t.activity_id = p_activity
     and (t.scheduled_at at time zone 'Europe/Brussels')::date >= p_from
     and t.status <> 'annule';

  return query select v_annules, v_conserves;
end
$$;

-- Fiche du jour (0035) : ajoute le relais du plan en vigueur.
create or replace function trip_day_sheet(p_trip uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  t trips%rowtype;
  v_driver boolean;
  r jsonb;
begin
  if not is_trip_participant(p_trip) then
    raise exception 'Vous ne participez pas à ce trajet.';
  end if;
  select * into t from trips where id = p_trip;
  v_driver := t.household_id in (select auth_household_ids());

  select jsonb_build_object(
    'id', t.id,
    'direction', t.direction,
    'status', t.status,
    'scheduled_at', t.scheduled_at,
    'origin_label', t.origin_label,
    'destination_label', t.destination_label,
    'meeting_point', (select label from meeting_points where id = t.meeting_point_id),
    'driver_first_name', (select first_name from users where id = t.driver_id),
    'i_am_driver', t.driver_id = auth.uid(),
    'driver_household', v_driver,
    'children', coalesce((
      select jsonb_agg(jsonb_build_object(
        'child_id', c.id,
        'first_name', case when v_driver or c.household_id in (select auth_household_ids())
                           then c.first_name end,
        'mine', c.household_id in (select auth_household_ids()),
        'booster', c.booster_seat,
        'custody', trip_child_custody(t.id, c.id)) order by c.created_at)
      from trip_children tc join children c on c.id = tc.child_id
      where tc.trip_id = t.id), '[]'::jsonb),
    'agreements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'request_id', rq.id,
        'version', p.version,
        'pickup_label', p.pickup_label,
        'pickup_at', p.pickup_at,
        'dropoff_label', p.dropoff_label,
        'receiver_name', p.receiver_name,
        'booster', p.booster,
        'emergency', p.emergency,
        'note', p.note,
        'relay_label', p.relay_label,
        'relay_at', p.relay_at,
        'relay_adult', p.relay_adult))
      from trip_requests rq
      join lateral (
        select pp.* from trip_request_proposals pp
        where pp.request_id = rq.id and pp.rejected_at is null
          and (select count(*) from trip_request_approvals a where a.proposal_id = pp.id) >= 2
        order by pp.version desc limit 1) p on true
      where rq.trip_id = t.id and rq.status = 'accepte'
        and is_trip_request_participant(rq.id)), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'kind', e.kind,
        'child_id', e.child_id,
        'actor_first_name', u.first_name,
        'occurred_at', e.occurred_at,
        'eta', e.eta,
        'note', e.note,
        'corrects', e.corrects,
        'active', trip_event_active(e.id)) order by e.occurred_at, e.created_at)
      from trip_events e left join users u on u.id = e.actor_id
      where e.trip_id = t.id), '[]'::jsonb)
  ) into r;
  return r;
end
$$;

-- =========================================================================
-- Droits d'exécution
-- =========================================================================
revoke execute on function log_hub_membership() from public, anon, authenticated;
revoke execute on function log_hub_suspension() from public, anon, authenticated;
revoke execute on function trip_request_allowed(uuid, uuid) from public, anon;
grant execute on function trip_request_allowed(uuid, uuid) to authenticated;
revoke execute on function request_counterpart_household(uuid) from public, anon, authenticated;
revoke execute on function my_household_for_request(uuid) from public, anon, authenticated;

revoke execute on function propose_family_link(uuid) from public, anon;
revoke execute on function accept_family_link(uuid) from public, anon;
revoke execute on function block_household_from_request(uuid) from public, anon;
revoke execute on function my_family_relations() from public, anon;
revoke execute on function propose_trip_request_terms(uuid, text, timestamptz, text, text, text, text, text, text, timestamptz, text) from public, anon;
revoke execute on function approve_trip_request_proposal(uuid) from public, anon;
revoke execute on function reject_trip_request_proposal(uuid) from public, anon;
revoke execute on function withdraw_trip_request_approval(uuid) from public, anon;
revoke execute on function move_trip_occurrence(uuid, timestamptz) from public, anon;
revoke execute on function stop_activity_series(uuid, date) from public, anon;

grant execute on function propose_family_link(uuid) to authenticated;
grant execute on function accept_family_link(uuid) to authenticated;
grant execute on function block_household_from_request(uuid) to authenticated;
grant execute on function my_family_relations() to authenticated;
grant execute on function propose_trip_request_terms(uuid, text, timestamptz, text, text, text, text, text, text, timestamptz, text) to authenticated;
grant execute on function approve_trip_request_proposal(uuid) to authenticated;
grant execute on function reject_trip_request_proposal(uuid) to authenticated;
grant execute on function withdraw_trip_request_approval(uuid) to authenticated;
grant execute on function move_trip_occurrence(uuid, timestamptz) to authenticated;
grant execute on function stop_activity_series(uuid, date) to authenticated;
