-- 0034 — Négociation d'un trajet : contact, proposition, double accord,
-- réservation (planches 29 à 37). Cadrage : docs/13.
--
-- À appliquer APRÈS 0033 (statut en_discussion).
--
-- Parcours : demande (en_attente) → le conducteur ouvre la discussion
-- (en_discussion) ou refuse → messages et propositions versionnées →
-- chaque foyer approuve la MÊME version → la place est réservée en une
-- seule opération (accepte). Échéance visible ; une demande silencieuse
-- expire et ne bloque jamais une place.
--
-- Corrige aussi deux trous :
-- - trip_requests_driver_update permettait au foyer conducteur de passer
--   une demande en « accepte » par une simple mise à jour, sans décompter
--   la place ni rattacher l'enfant → supprimée, tout passe par fonction ;
-- - messages_author_insert ne vérifiait que l'auteur → resserrée.
--
-- Toutes les fonctions qui écrivent vérifient l'appelant en première
-- instruction ; les fonctions internes sont révoquées.
-- Idempotente.

-- --- Paramètre d'échéance -------------------------------------------------
insert into app_settings (key, value)
values ('trip_request_expiry_hours', '48'::jsonb)
on conflict (key) do nothing;

-- --- Échéance sur la demande ------------------------------------------------
alter table trip_requests add column if not exists expires_at timestamptz;

create or replace function trip_request_set_expiry()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_hours int;
  v_trip  timestamptz;
begin
  select coalesce((select value::text::int from app_settings
                   where key = 'trip_request_expiry_hours'), 48)
    into v_hours;
  select scheduled_at into v_trip from trips where id = new.trip_id;
  -- 48 h pour répondre, au plus tard 2 h avant le trajet, au moins 30 min.
  new.expires_at := greatest(
    least(now() + make_interval(hours => v_hours), v_trip - interval '2 hours'),
    now() + interval '30 minutes');
  return new;
end
$$;

drop trigger if exists trg_trip_request_expiry on trip_requests;
create trigger trg_trip_request_expiry
  before insert on trip_requests
  for each row execute function trip_request_set_expiry();

update trip_requests r
   set expires_at = greatest(
         least(r.created_at + interval '48 hours', t.scheduled_at - interval '2 hours'),
         r.created_at + interval '30 minutes')
  from trips t
 where t.id = r.trip_id and r.expires_at is null;

-- Une seule demande OUVERTE (en attente ou en discussion) par enfant et
-- par trajet.
drop index if exists trip_requests_pending_unique;
create unique index if not exists trip_requests_open_unique
  on trip_requests (trip_id, child_id)
  where status in ('en_attente', 'en_discussion');

-- --- Participants d'une demande ------------------------------------------
create or replace function is_trip_request_participant(p_request uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from trip_requests r join trips t on t.id = r.trip_id
    where r.id = p_request
      and (r.requester_household_id in (select auth_household_ids())
           or t.household_id in (select auth_household_ids())))
$$;

-- --- Propositions versionnées et accords ---------------------------------
create table if not exists trip_request_proposals (
  id             uuid primary key default gen_random_uuid(),
  request_id     uuid not null references trip_requests(id) on delete cascade,
  version        integer not null,
  author_id      uuid not null references users(id) on delete cascade,
  pickup_label   text not null check (length(trim(pickup_label)) >= 3),
  pickup_at      timestamptz not null,
  dropoff_label  text not null check (length(trim(dropoff_label)) >= 3),
  receiver_name  text not null check (length(trim(receiver_name)) >= 2),
  booster        text not null check (booster in (
                   'non_requis', 'fourni_par_conducteur', 'fourni_par_famille')),
  emergency      text not null check (length(trim(emergency)) >= 3),
  note           text,
  created_at     timestamptz not null default now(),
  unique (request_id, version)
);

create table if not exists trip_request_approvals (
  proposal_id   uuid not null references trip_request_proposals(id) on delete cascade,
  household_id  uuid not null references households(id) on delete cascade,
  approved_by   uuid not null references users(id) on delete cascade,
  approved_at   timestamptz not null default now(),
  primary key (proposal_id, household_id)
);

alter table trip_request_proposals enable row level security;
alter table trip_request_approvals enable row level security;

drop policy if exists trp_participant_select on trip_request_proposals;
create policy trp_participant_select on trip_request_proposals for select
  using (is_trip_request_participant(request_id));

drop policy if exists tra_participant_select on trip_request_approvals;
create policy tra_participant_select on trip_request_approvals for select
  using (exists (select 1 from trip_request_proposals p
                 where p.id = proposal_id
                   and is_trip_request_participant(p.request_id)));
-- Aucune écriture client : propositions et accords passent par fonction.

grant select on trip_request_proposals, trip_request_approvals to authenticated;
grant all on trip_request_proposals, trip_request_approvals to service_role;
revoke all on trip_request_proposals, trip_request_approvals from anon;

-- --- Messages : fil d'une demande, et resserrage des règles ---------------
alter table messages
  add column if not exists trip_request_id uuid references trip_requests(id) on delete cascade;
create index if not exists messages_trip_request_idx
  on messages (trip_request_id, created_at);

-- Un message de demande se range dans le canal « hub » du trajet (la
-- contrainte messages_check exige un hub). Le client n'a pas à le savoir :
-- le hub est déduit du trajet, et la lecture reste réservée aux deux
-- foyers (le hub entier ne voit jamais ces messages, voir messages_scope).
create or replace function messages_request_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.trip_request_id is not null then
    new.channel := 'hub';
    new.household_id := null;
    select t.hub_id, t.id into new.hub_id, new.trip_id
      from trip_requests r join trips t on t.id = r.trip_id
     where r.id = new.trip_request_id;
  end if;
  return new;
end
$$;

drop trigger if exists trg_messages_request_defaults on messages;
create trigger trg_messages_request_defaults
  before insert on messages
  for each row execute function messages_request_defaults();

drop policy if exists messages_scope on messages;
create policy messages_scope on messages for select using (
  (trip_request_id is null and channel = 'cercle_intime'
     and household_id in (select auth_household_ids()))
  or (trip_request_id is null and channel <> 'cercle_intime'
     and hub_id in (select auth_hub_ids()))
  or (trip_request_id is not null and is_trip_request_participant(trip_request_id))
);

drop policy if exists messages_author_insert on messages;
create policy messages_author_insert on messages for insert with check (
  author_id = auth.uid()
  and length(trim(body)) between 1 and 2000
  and (
    (trip_request_id is null and channel = 'cercle_intime'
       and household_id in (select auth_household_ids()))
    or (trip_request_id is null and channel = 'hub'
       and hub_id in (select auth_hub_ids()))
    or (trip_request_id is null and channel = 'broadcast_institutionnel'
       and hub_id in (select auth_hub_admin_ids()))
    or (trip_request_id is not null
       and is_trip_request_participant(trip_request_id)
       and exists (select 1 from trip_requests r where r.id = trip_request_id
                   and r.status in ('en_discussion', 'accepte')))
  )
);

-- --- Transitions : plus aucune mise à jour directe -----------------------
drop policy if exists trip_requests_driver_update on trip_requests;

-- Foyer conducteur ?
create or replace function trip_request_driver_household(p_request uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select t.household_id from trip_requests r join trips t on t.id = r.trip_id
  where r.id = p_request
$$;

create or replace function open_trip_request_discussion(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  req trip_requests%rowtype;
  v_trip timestamptz;
begin
  if trip_request_driver_household(p_request) not in (select auth_household_ids()) then
    raise exception 'Seul le foyer conducteur peut ouvrir la discussion.';
  end if;
  select * into req from trip_requests where id = p_request for update;
  if req.status <> 'en_attente' then
    raise exception 'Cette demande a déjà reçu une réponse.';
  end if;
  if req.expires_at < now() then
    raise exception 'Cette demande a expiré.';
  end if;
  select scheduled_at into v_trip from trips where id = req.trip_id;
  update trip_requests
     set status = 'en_discussion', responded_at = now(),
         expires_at = greatest(v_trip - interval '2 hours', now() + interval '30 minutes')
   where id = p_request;
end
$$;

create or replace function refuse_trip_request(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if trip_request_driver_household(p_request) not in (select auth_household_ids()) then
    raise exception 'Seul le foyer conducteur peut refuser cette demande.';
  end if;
  update trip_requests set status = 'refuse', responded_at = now()
   where id = p_request and status in ('en_attente', 'en_discussion');
  if not found then
    raise exception 'Cette demande ne peut plus être refusée.';
  end if;
end
$$;

create or replace function withdraw_trip_request(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update trip_requests set status = 'annule', responded_at = now()
   where id = p_request
     and requester_household_id in (select auth_household_ids())
     and status in ('en_attente', 'en_discussion');
  if not found then
    raise exception 'Cette demande ne peut plus être retirée.';
  end if;
end
$$;

-- --- Proposition ------------------------------------------------------------
create or replace function propose_trip_request_terms(
  p_request uuid, p_pickup_label text, p_pickup_at timestamptz,
  p_dropoff_label text, p_receiver_name text, p_booster text,
  p_emergency text, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  req trip_requests%rowtype;
  v_driver_household uuid;
  v_my_household uuid;
  v_version int;
  v_id uuid;
  m record;
begin
  if not is_trip_request_participant(p_request) then
    raise exception 'Vous ne participez pas à cette demande.';
  end if;
  select * into req from trip_requests where id = p_request for update;
  if req.status <> 'en_discussion' then
    raise exception 'La discussion n’est pas ouverte sur cette demande.';
  end if;
  v_driver_household := trip_request_driver_household(p_request);
  v_my_household := case
    when req.requester_household_id in (select auth_household_ids())
      then req.requester_household_id else v_driver_household end;

  select coalesce(max(version), 0) + 1 into v_version
    from trip_request_proposals where request_id = p_request;

  insert into trip_request_proposals (request_id, version, author_id,
    pickup_label, pickup_at, dropoff_label, receiver_name, booster,
    emergency, note)
  values (p_request, v_version, auth.uid(), trim(p_pickup_label), p_pickup_at,
    trim(p_dropoff_label), trim(p_receiver_name), p_booster, trim(p_emergency),
    nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_id;

  -- Proposer, c'est approuver sa propre version (planche 34).
  insert into trip_request_approvals (proposal_id, household_id, approved_by)
  values (v_id, v_my_household, auth.uid());

  for m in select user_id from household_members
           where household_id = case when v_my_household = v_driver_household
                                     then req.requester_household_id
                                     else v_driver_household end loop
    perform notify(m.user_id, 'proposition', req.trip_id, p_request,
      'Proposition à relire',
      format('Une proposition (version %s) attend votre accord. Rien n’est réservé tant que les deux familles n’ont pas approuvé la même version.', v_version),
      format('prop:%s:%s', v_id, m.user_id));
  end loop;
  return v_id;
end
$$;

-- --- Réservation : interne, appelée au second accord ----------------------
-- Même logique que accept_trip_request (0012) : verrou, contrôle de place,
-- rattachement idempotent de l'enfant, décompte et Mooves UNIQUEMENT si
-- l'enfant vient d'être ajouté.
create or replace function reserve_trip_request(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  req        trip_requests%rowtype;
  trip       trips%rowtype;
  v_amount   integer;
  v_note     text;
  v_inserted integer;
begin
  select * into req from trip_requests where id = p_request for update;
  select * into trip from trips where id = req.trip_id for update;

  if trip.status = 'annule' then
    raise exception 'Ce trajet a été annulé : la réservation n’a pas abouti.';
  end if;
  if not trip.published_to_hub or coalesce(trip.seats_available, 0) < 1 then
    raise exception 'Plus de place disponible sur ce trajet : la réservation n’a pas abouti. Votre demande reste ouverte.';
  end if;

  update trip_requests set status = 'accepte', responded_at = now()
   where id = p_request;

  insert into trip_children (trip_id, child_id)
  values (req.trip_id, req.child_id)
  on conflict (trip_id, child_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted > 0 then
    update trips
       set seats_available = seats_available - 1,
           status = case when seats_available - 1 <= 0
                         then 'couvert'::trip_status else status end,
           updated_at = now()
     where id = req.trip_id;

    if trip.distance_band is not null then
      v_amount := mooves_amount_for_band(trip.distance_band);
      v_note := null;
    else
      v_amount := mooves_amount_for_distance(trip.distance_km);
      v_note := case when trip.distance_km is null
        then 'Premier palier appliqué : distance du trajet non renseignée' end;
    end if;
    if trip.driver_id is not null then
      perform mooves_apply_movement(trip.driver_id, 'gain', v_amount, trip.id, null, v_note);
    end if;
    perform mooves_apply_movement(req.requester_id, 'usage', -v_amount, trip.id, null, v_note);
  end if;
end
$$;

-- --- Accord sur une version -------------------------------------------------
create or replace function approve_trip_request_proposal(p_proposal uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  prop trip_request_proposals%rowtype;
  req  trip_requests%rowtype;
  v_driver_household uuid;
  v_my_household uuid;
  v_latest int;
  v_count int;
begin
  select * into prop from trip_request_proposals where id = p_proposal;
  if not found or not is_trip_request_participant(prop.request_id) then
    raise exception 'Proposition introuvable.';
  end if;
  select * into req from trip_requests where id = prop.request_id for update;
  if req.status <> 'en_discussion' then
    raise exception 'Cette demande n’est plus en discussion.';
  end if;
  if req.expires_at < now() then
    raise exception 'L’échéance est dépassée : la réservation n’a pas abouti.';
  end if;
  select max(version) into v_latest from trip_request_proposals where request_id = req.id;
  if prop.version <> v_latest then
    raise exception 'Une version plus récente existe : relisez-la avant d’approuver.';
  end if;

  v_driver_household := trip_request_driver_household(req.id);
  v_my_household := case
    when req.requester_household_id in (select auth_household_ids())
      then req.requester_household_id else v_driver_household end;

  insert into trip_request_approvals (proposal_id, household_id, approved_by)
  values (p_proposal, v_my_household, auth.uid())
  on conflict do nothing;

  select count(*) into v_count from trip_request_approvals
   where proposal_id = p_proposal
     and household_id in (req.requester_household_id, v_driver_household);

  if v_count = 2 then
    perform reserve_trip_request(req.id);
    return 'reserve';
  end if;
  return 'en_attente_autre';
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
  if not exists (select 1 from trip_requests where id = prop.request_id
                 and status = 'en_discussion') then
    raise exception 'La réservation est faite : un accord ne peut plus être retiré ici.';
  end if;
  delete from trip_request_approvals
   where proposal_id = p_proposal
     and household_id in (select auth_household_ids());
end
$$;

-- --- Expiration (planche 37) ------------------------------------------------
create or replace function expire_trip_requests()
returns integer language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  update trip_requests set status = 'expire', responded_at = now()
   where status in ('en_attente', 'en_discussion') and expires_at < now();
  get diagnostics n = row_count;
  return n;
end
$$;

select cron.unschedule('expire-trip-requests')
where exists (select 1 from cron.job where jobname = 'expire-trip-requests');
select cron.schedule('expire-trip-requests', '*/15 * * * *', 'select expire_trip_requests()');

-- --- Notifications : nouveaux événements ----------------------------------
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'demande_recue', 'demande_acceptee', 'demande_refusee', 'demande_annulee',
  'trajet_annule', 'trajet_bientot', 'discussion_ouverte', 'proposition',
  'message', 'demande_expiree'));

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
$$;

-- Message dans un fil de demande : prévient l'autre foyer, au plus une
-- fois par heure et par fil.
create or replace function notify_request_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  req trip_requests%rowtype;
  v_driver uuid;
  m record;
begin
  if new.trip_request_id is null then return new; end if;
  select * into req from trip_requests where id = new.trip_request_id;
  v_driver := trip_request_driver_household(req.id);
  for m in select hm.user_id from household_members hm
           where hm.household_id in (req.requester_household_id, v_driver)
             and hm.household_id not in (
               select household_id from household_members where user_id = new.author_id) loop
    perform notify(m.user_id, 'message', req.trip_id, req.id,
      'Nouveau message',
      'Une famille vous a écrit à propos d’un trajet.',
      format('msg:%s:%s:%s', req.id, m.user_id, to_char(date_trunc('hour', now()), 'YYYYMMDDHH24')));
  end loop;
  return new;
end
$$;

drop trigger if exists trg_notify_request_message on messages;
create trigger trg_notify_request_message
  after insert on messages
  for each row execute function notify_request_message();

-- --- Droits d'exécution ---------------------------------------------------------
revoke execute on function trip_request_set_expiry() from public, anon, authenticated;
revoke execute on function reserve_trip_request(uuid) from public, anon, authenticated;
revoke execute on function expire_trip_requests() from public, anon, authenticated;
revoke execute on function notify_request_message() from public, anon, authenticated;
revoke execute on function messages_request_defaults() from public, anon, authenticated;
revoke execute on function notify_trip_request() from public, anon, authenticated;
revoke execute on function trip_request_driver_household(uuid) from public, anon, authenticated;

revoke execute on function is_trip_request_participant(uuid) from public, anon;
grant execute on function is_trip_request_participant(uuid) to authenticated;

revoke execute on function open_trip_request_discussion(uuid) from public, anon;
revoke execute on function refuse_trip_request(uuid) from public, anon;
revoke execute on function withdraw_trip_request(uuid) from public, anon;
revoke execute on function propose_trip_request_terms(uuid, text, timestamptz, text, text, text, text, text) from public, anon;
revoke execute on function approve_trip_request_proposal(uuid) from public, anon;
revoke execute on function withdraw_trip_request_approval(uuid) from public, anon;
grant execute on function open_trip_request_discussion(uuid) to authenticated;
grant execute on function refuse_trip_request(uuid) to authenticated;
grant execute on function withdraw_trip_request(uuid) to authenticated;
grant execute on function propose_trip_request_terms(uuid, text, timestamptz, text, text, text, text, text) to authenticated;
grant execute on function approve_trip_request_proposal(uuid) to authenticated;
grant execute on function withdraw_trip_request_approval(uuid) to authenticated;

-- L'ancien « Accepter » direct est remplacé par le double accord.
revoke execute on function accept_trip_request(uuid) from public, anon, authenticated;
