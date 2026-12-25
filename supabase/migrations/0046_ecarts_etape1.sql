-- 0046 — Document unique de Stéphane (23/12), étape 1, écarts C
-- Décisions de Stéphane du 24/12 (PLAN.md, section 3).
--
-- C3. « Suspendre mes trajets du … au … », réglé par le parent : table
--     household_trip_pauses. La génération (src/lib/trips.ts) saute ces
--     dates ; la réconciliation de 0042 retire alors les trajets futurs
--     sans autre famille. Le calendrier scolaire vient à l'étape 2.
-- C6. Le conducteur qui reçoit une demande voit si l'enfant a besoin d'un
--     rehausseur (fonction qui choisit sa colonne, jamais un select sur
--     children).
-- C7. « Domicile » n'est jamais montré au cercle : le trajet affiche son
--     point de rendez-vous ou, si le conducteur l'accepte, le nom de sa
--     commune. Jamais le code postal, jamais l'adresse. Publier exige l'un
--     des deux.
-- C9. Mooves : plus rien à la réservation. Le mouvement a lieu au dépôt
--     déclaré (une fois par enfant et par trajet) ; une annulation ne fait
--     donc bouger aucun Moove.
-- C10. Aucune déclaration du jour J (arrivée, prise en charge, remise)
--     avant le jour du trajet. La confirmation au-delà de 15 min avant
--     l'heure est demandée à l'écran.
-- C11. Blocage : décision du seul foyer qui bloque, qui seul peut
--     débloquer ; tant qu'il dure, aucune des deux familles ne voit les
--     trajets de l'autre ni ne lui fait de demande. Le foyer bloqué n'est
--     pas prévenu.
--
-- Idempotente.

-- --- C3 : suspension des trajets ------------------------------------------
create table if not exists household_trip_pauses (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references households(id) on delete cascade,
  starts_on     date not null,
  ends_on       date not null,
  created_by    uuid not null references users(id) on delete cascade,
  created_at    timestamptz not null default now(),
  check (ends_on >= starts_on)
);

alter table household_trip_pauses enable row level security;

drop policy if exists htp_household_select on household_trip_pauses;
create policy htp_household_select on household_trip_pauses for select
  using (household_id in (select auth_household_ids()));
drop policy if exists htp_household_insert on household_trip_pauses;
create policy htp_household_insert on household_trip_pauses for insert
  with check (household_id in (select auth_household_ids()) and created_by = auth.uid());
drop policy if exists htp_household_delete on household_trip_pauses;
create policy htp_household_delete on household_trip_pauses for delete
  using (household_id in (select auth_household_ids()));

grant select, insert, delete on household_trip_pauses to authenticated;
grant all on household_trip_pauses to service_role;
revoke all on household_trip_pauses from anon;

-- --- C6 : rehausseur de l'enfant demandé ----------------------------------
create or replace function trip_request_child_booster(p_request uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select c.booster_seat from trip_requests r join children c on c.id = r.child_id
   where r.id = p_request and is_trip_request_participant(p_request)
$$;

revoke execute on function trip_request_child_booster(uuid) from public, anon;
grant execute on function trip_request_child_booster(uuid) to authenticated;

-- --- C7 : zone de départ, jamais le domicile ------------------------------
alter table trips add column if not exists departure_zone text
  check (departure_zone is null or length(trim(departure_zone)) between 2 and 60);

comment on column trips.departure_zone is
  'Nom de commune montré au cercle à la place de « Domicile », seulement si le conducteur l a choisi. Jamais un code postal ni une adresse.';

create or replace function trips_publish_requires_zone()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.published_to_hub
     and (tg_op = 'INSERT' or not old.published_to_hub)
     and new.meeting_point_id is null
     and nullif(trim(coalesce(new.departure_zone, '')), '') is null then
    raise exception 'Choisissez un point de rendez-vous, ou acceptez d’afficher le nom de votre commune, avant de publier.';
  end if;
  if new.departure_zone is not null and new.departure_zone ~ '\d{4}' then
    raise exception 'Indiquez le nom de la commune, sans code postal.';
  end if;
  return new;
end $$;

revoke execute on function trips_publish_requires_zone() from public, anon, authenticated;

drop trigger if exists trg_trips_publish_requires_zone on trips;
create trigger trg_trips_publish_requires_zone
  before insert or update of published_to_hub, meeting_point_id, departure_zone on trips
  for each row execute function trips_publish_requires_zone();

-- --- C11 : blocage dans les deux sens -------------------------------------
create or replace function households_blocked(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_blocks
                  where (blocker_household = p_a and blocked_household = p_b)
                     or (blocker_household = p_b and blocked_household = p_a))
$$;

revoke execute on function households_blocked(uuid, uuid) from public, anon, authenticated;

-- Un trajet est caché à l'appelant si un blocage existe, dans un sens ou
-- dans l'autre, entre son foyer et le foyer du trajet.
create or replace function trip_hidden_by_block(p_trip_household uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_blocks b
                  where (b.blocker_household = p_trip_household
                         and b.blocked_household in (select auth_household_ids()))
                     or (b.blocked_household = p_trip_household
                         and b.blocker_household in (select auth_household_ids())))
$$;

revoke execute on function trip_hidden_by_block(uuid) from public, anon;
grant execute on function trip_hidden_by_block(uuid) to authenticated;

create or replace function trip_request_allowed(p_trip uuid, p_household uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
           select 1 from trips t
            where t.id = p_trip and households_blocked(t.household_id, p_household))
     and not exists (
           select 1 from trips t join hub_member_suspensions s
             on s.hub_id = t.hub_id and s.user_id = auth.uid()
           where t.id = p_trip)
$$;

-- hub_trips_view (0024) : même filtre d'appartenance, plus le blocage
-- réciproque ; « Domicile » remplacé par le point de rendez-vous ou la
-- commune acceptée. Colonnes dans le même ordre, departure_zone ajoutée
-- à la fin.
create or replace view hub_trips_view as
 select t.id,
    t.hub_id,
    t.direction,
    t.status,
    t.scheduled_at,
    case when t.origin_label = 'Domicile'
         then coalesce((select mp.label from meeting_points mp where mp.id = t.meeting_point_id),
                       nullif(trim(t.departure_zone), ''), 'Départ à préciser')
         else t.origin_label end as origin_label,
    case when t.destination_label = 'Domicile'
         then coalesce((select mp.label from meeting_points mp where mp.id = t.meeting_point_id),
                       nullif(trim(t.departure_zone), ''), 'Arrivée à préciser')
         else t.destination_label end as destination_label,
    t.destination_place_id,
    t.meeting_point_id,
    t.seats_available,
    t.driver_id,
    hub_user_first_name(t.driver_id) as driver_first_name,
    hub_trip_children_count(t.id) as children_count,
    nullif(trim(t.departure_zone), '') as departure_zone
   from trips t
  where t.published_to_hub
    and t.hub_id in (select auth_hub_ids())
    and not trip_hidden_by_block(t.household_id);

-- --- C9 : Mooves au dépôt, pas à la réservation ---------------------------
create table if not exists mooves_trip_credits (
  trip_id     uuid not null references trips(id) on delete cascade,
  child_id    uuid not null references children(id) on delete cascade,
  credited_at timestamptz not null default now(),
  primary key (trip_id, child_id)
);

alter table mooves_trip_credits enable row level security;
-- Aucune policy : table interne, jamais lue ni écrite par un client.
revoke all on mooves_trip_credits from anon, authenticated;
grant all on mooves_trip_credits to service_role;

create or replace function reserve_trip_request(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  req        trip_requests%rowtype;
  trip       trips%rowtype;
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
  end if;
  -- Les Mooves bougent au dépôt déclaré (trigger sur trip_events).
end
$$;

revoke execute on function reserve_trip_request(uuid) from public, anon, authenticated;

create or replace function mooves_on_dropoff()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  trip     trips%rowtype;
  r        record;
  v_amount integer;
  v_note   text;
  v_new    integer;
begin
  if new.kind not in ('remise_declaree', 'remise_confirmee', 'arrivee_finale') then
    return new;
  end if;
  select * into trip from trips where id = new.trip_id;
  if trip.status = 'annule' then
    return new;
  end if;

  if trip.distance_band is not null then
    v_amount := mooves_amount_for_band(trip.distance_band);
    v_note := null;
  else
    v_amount := mooves_amount_for_distance(trip.distance_km);
    v_note := case when trip.distance_km is null
      then 'Premier palier appliqué : distance du trajet non renseignée' end;
  end if;

  -- Chaque enfant d'une autre famille réservé sur ce trajet, déposé.
  for r in
    select q.requester_id, q.child_id from trip_requests q
     where q.trip_id = new.trip_id and q.status = 'accepte'
       and (new.child_id is null or q.child_id = new.child_id)
  loop
    insert into mooves_trip_credits (trip_id, child_id)
    values (new.trip_id, r.child_id)
    on conflict do nothing;
    get diagnostics v_new = row_count;
    if v_new > 0 then
      if trip.driver_id is not null then
        perform mooves_apply_movement(trip.driver_id, 'gain', v_amount, trip.id, null, v_note);
      end if;
      perform mooves_apply_movement(r.requester_id, 'usage', -v_amount, trip.id, null, v_note);
    end if;
  end loop;
  return new;
end $$;

revoke execute on function mooves_on_dropoff() from public, anon, authenticated;

drop trigger if exists trg_mooves_on_dropoff on trip_events;
create trigger trg_mooves_on_dropoff
  after insert on trip_events
  for each row execute function mooves_on_dropoff();

-- Réservations déjà créditées (avant 0046) : marquées, pour ne pas
-- créditer une seconde fois au dépôt.
insert into mooves_trip_credits (trip_id, child_id)
select q.trip_id, q.child_id from trip_requests q
 where q.status = 'accepte'
   and exists (select 1 from mooves_ledger l where l.trip_id = q.trip_id
                and l.user_id = q.requester_id)
on conflict do nothing;

-- --- C10 : pas de déclaration avant le jour du trajet ---------------------
do $$
begin
  if not exists (select 1 from pg_proc where proname = 'declare_trip_event_base') then
    alter function declare_trip_event(uuid, text, uuid, timestamptz, text, uuid)
      rename to declare_trip_event_base;
  end if;
end $$;

revoke execute on function declare_trip_event_base(uuid, text, uuid, timestamptz, text, uuid)
  from public, anon, authenticated;

create or replace function declare_trip_event(
  p_trip uuid, p_kind text, p_child uuid default null,
  p_eta timestamptz default null, p_note text default null,
  p_corrects uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_at timestamptz;
begin
  if p_kind in ('arrive_rdv', 'prise_en_charge', 'remise_declaree',
                'remise_confirmee', 'arrivee_finale') then
    select scheduled_at into v_at from trips where id = p_trip;
    if v_at is not null
       and (now() at time zone 'Europe/Brussels')::date
           < (v_at at time zone 'Europe/Brussels')::date then
      raise exception 'Ce trajet a lieu un autre jour : vous pourrez le déclarer le jour même.';
    end if;
  end if;
  return declare_trip_event_base(p_trip, p_kind, p_child, p_eta, p_note, p_corrects);
end $$;

revoke execute on function declare_trip_event(uuid, text, uuid, timestamptz, text, uuid) from public, anon;
grant execute on function declare_trip_event(uuid, text, uuid, timestamptz, text, uuid) to authenticated;

-- --- C : l'invitation montre le cercle et le trajet demandé ---------------
-- Lu après connexion seulement (jamais par anon, voir 0038) : le nom du
-- cercle et le trajet du lien de partage, que le message partagé citait
-- déjà. Jamais de prénom d'enfant, jamais « Domicile ».
create or replace function share_link_preview(p_token text)
returns table (hub_name text, direction trip_direction, scheduled_at timestamptz, lieu text)
language sql stable security definer set search_path = public as $$
  select h.name, t.direction, t.scheduled_at,
         case when t.direction = 'aller' then t.destination_label else t.origin_label end
    from share_links l
    join hubs h on h.id = l.hub_id
    left join trips t on t.id = l.trip_id and t.status <> 'annule'
   where auth.uid() is not null
     and l.token = lower(trim(p_token))
     and l.expires_at > now()
$$;

revoke execute on function share_link_preview(text) from public, anon;
grant execute on function share_link_preview(text) to authenticated;
