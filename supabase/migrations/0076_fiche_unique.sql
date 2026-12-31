-- 0076 (30/12/2026) : fiche unique du trajet (retour complet de Stéphane,
-- lots A, D2, G1, G3).
-- A1 : la fiche de la famille couverte renvoie vers le trajet du conducteur
--      (côté application) ; tout ce qui manquait est ici, en lecture par RPC.
-- A2 : le rendez-vous est choisi à la demande parmi des points PUBLICS
--      (point habituel du foyer, favoris de l'annuaire, points des cercles).
--      Aller : point choisi, ou point habituel, ou point du cercle. Retour :
--      point choisi, ou point du cercle. Jamais le domicile.
-- A5 : échange écrit avant l'accord, lié à la réponse (need_messages).
--      Téléphone seulement après l'acceptation (trip_fiche_extras).
-- D2 : détail des réponses pour le macaron, sans jamais renvoyer le point
--      de départ du conducteur (seulement des minutes de détour estimées).
-- G1 : code de remise à 4 chiffres, tiré à chaque confirmation.
-- G3 : un merci après la remise (trip_thanks), sans note.
-- Toute fonction security definer vérifie l'appelant en première
-- instruction ou est révoquée pour tous les rôles clients. Idempotente.

-- --- Colonnes -------------------------------------------------------------
alter table trip_needs
  add column if not exists meeting_place_id uuid references places(id) on delete set null;
alter table trip_needs
  add column if not exists meeting_point_id uuid references meeting_points(id) on delete set null;

-- --- Aides (révoquées) -----------------------------------------------------
create or replace function geo_km(a_lat numeric, a_lng numeric, b_lat numeric, b_lng numeric)
returns double precision language sql immutable as $$
  select case when a_lat is null or a_lng is null or b_lat is null or b_lng is null then null
  else 6371 * 2 * asin(sqrt(
         power(sin(radians((b_lat - a_lat)::double precision) / 2), 2)
       + cos(radians(a_lat::double precision)) * cos(radians(b_lat::double precision))
       * power(sin(radians((b_lng - a_lng)::double precision) / 2), 2))) end
$$;
revoke execute on function geo_km(numeric, numeric, numeric, numeric) from public, anon, authenticated;

-- Point de rendez-vous d'un besoin : {kind, id, label, lat, lng}. Seulement
-- des points publics (places.visibility = 'public' ou meeting_points validés).
create or replace function need_rdv(p_need uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  n trip_needs%rowtype;
  t trips%rowtype;
  r jsonb;
begin
  select * into n from trip_needs where id = p_need;
  if n.id is null then return null; end if;
  select * into t from trips where id = n.trip_id;
  if n.meeting_place_id is not null then
    select jsonb_build_object('kind', 'place', 'id', p.id, 'label', p.label, 'lat', p.lat, 'lng', p.lng)
      into r from places p where p.id = n.meeting_place_id and p.visibility = 'public';
    if r is not null then return r; end if;
  end if;
  if n.meeting_point_id is not null then
    select jsonb_build_object('kind', 'point', 'id', mp.id, 'label', mp.label, 'lat', mp.lat, 'lng', mp.lng)
      into r from meeting_points mp where mp.id = n.meeting_point_id and mp.statut = 'valide';
    if r is not null then return r; end if;
  end if;
  if t.direction = 'aller' then
    select jsonb_build_object('kind', 'place', 'id', p.id, 'label', p.label, 'lat', p.lat, 'lng', p.lng)
      into r from households h join places p on p.id = h.usual_place_id
     where h.id = n.household_id and p.visibility = 'public';
    if r is not null then return r; end if;
  end if;
  if t.meeting_point_id is not null then
    select jsonb_build_object('kind', 'point', 'id', mp.id, 'label', mp.label, 'lat', mp.lat, 'lng', mp.lng)
      into r from meeting_points mp where mp.id = t.meeting_point_id and mp.statut = 'valide';
    if r is not null then return r; end if;
  end if;
  -- Point par défaut d'un cercle validé du foyer.
  select jsonb_build_object('kind', 'point', 'id', mp.id, 'label', mp.label, 'lat', mp.lat, 'lng', mp.lng)
    into r
    from meeting_points mp
   where mp.statut = 'valide'
     and mp.hub_id in (select hm.hub_id from hub_members hm
                         join household_members m on m.user_id = hm.user_id
                        where m.household_id = n.household_id and hm.validated_at is not null)
   order by mp.is_default desc, mp.created_at
   limit 1;
  return r;
end $$;
revoke execute on function need_rdv(uuid) from public, anon, authenticated;

-- Deux foyers ont-ils déjà fait un trajet ensemble (hors ce besoin) ?
create or replace function households_rode_together(p_a uuid, p_b uuid, p_except_need uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
      select 1 from trip_needs n join trip_need_offers o on o.id = n.accepted_offer_id
       where n.status = 'confirme' and n.id is distinct from p_except_need
         and ((n.household_id = p_a and o.driver_household_id = p_b)
           or (n.household_id = p_b and o.driver_household_id = p_a)))
      or exists (
      select 1 from trip_requests rq join trips t on t.id = rq.trip_id
       where rq.status = 'accepte' and rq.message is distinct from 'Trouver quelqu’un'
         and ((rq.requester_household_id = p_a and t.household_id = p_b)
           or (rq.requester_household_id = p_b and t.household_id = p_a)))
$$;
revoke execute on function households_rode_together(uuid, uuid, uuid) from public, anon, authenticated;

-- --- A2 : choisir le rendez-vous à la demande ------------------------------
create or replace function need_meeting_options(p_trip uuid)
returns table (kind text, id uuid, label text, is_usual boolean, is_default boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  t trips%rowtype;
  v_usual uuid;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  select * into t from trips where trips.id = p_trip;
  if t.id is null or t.household_id not in (select auth_household_ids()) then
    raise exception 'Trajet introuvable';
  end if;
  select usual_place_id into v_usual from households where households.id = t.household_id;
  return query
    select 'place'::text, p.id, p.label, true, t.direction = 'aller'
      from places p where p.id = v_usual and p.visibility = 'public'
    union all
    select 'place'::text, p.id, coalesce(hp.custom_label, p.label), false, false
      from household_places hp join places p on p.id = hp.place_id
     where hp.household_id = t.household_id and p.visibility = 'public'
       and p.id is distinct from v_usual
    union all
    select 'point'::text, mp.id, mp.label || ' (' || h.name || ')', false,
           (t.direction = 'retour' or v_usual is null) and mp.is_default
      from meeting_points mp join hubs h on h.id = mp.hub_id
     where mp.statut = 'valide'
       and mp.hub_id in (select hm.hub_id from hub_members hm
                           join household_members m on m.user_id = hm.user_id
                          where m.household_id = t.household_id and hm.validated_at is not null);
end $$;
revoke execute on function need_meeting_options(uuid) from public, anon;
grant execute on function need_meeting_options(uuid) to authenticated;

create or replace function publish_need_at(p_trip uuid, p_place uuid default null, p_point uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  t trips%rowtype;
  v_need uuid;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  select * into t from trips where id = p_trip;
  if t.id is null or t.household_id not in (select auth_household_ids()) then
    raise exception 'Trajet introuvable';
  end if;
  if p_place is not null and not exists (
       select 1 from places where id = p_place and visibility = 'public') then
    raise exception 'Choisissez un lieu public de l’annuaire';
  end if;
  if p_point is not null and not exists (
       select 1 from meeting_points mp
        where mp.id = p_point and mp.statut = 'valide'
          and mp.hub_id in (select hm.hub_id from hub_members hm
                              join household_members m on m.user_id = hm.user_id
                             where m.household_id = t.household_id and hm.validated_at is not null)) then
    raise exception 'Ce point de rendez-vous n’est pas dans vos cercles';
  end if;
  v_need := publish_need(p_trip);
  update trip_needs set meeting_place_id = p_place, meeting_point_id = case when p_place is null then p_point end
   where id = v_need and status in ('recherche', 'trouve');
  return v_need;
end $$;
revoke execute on function publish_need_at(uuid, uuid, uuid) from public, anon;
grant execute on function publish_need_at(uuid, uuid, uuid) to authenticated;

-- needs_for_me (0070) : le rendez-vous affiché est celui de la demande.
create or replace function needs_for_me()
returns table (
  need_id uuid,
  hub_name text,
  parent_first_name text,
  direction trip_direction,
  scheduled_at timestamptz,
  activity_label text,
  place_label text,
  meeting_point_label text,
  departure_zone text,
  children_count int,
  my_offer_status text,
  need_status text
)
language sql stable security definer set search_path = public as $$
  select n.id,
         (select h.name from hubs h where h.id = households_common_hub(n.household_id, mine.household_id)),
         (select first_name from users where id = n.requested_by),
         t.direction,
         t.scheduled_at,
         a.label,
         trip_public_place(t.id),
         coalesce(need_rdv(n.id)->>'label', mp.label),
         t.departure_zone,
         (select count(*)::int from trip_children tc where tc.trip_id = t.id),
         (select o.status from trip_need_offers o
           where o.need_id = n.id and o.driver_household_id = mine.household_id),
         n.status
    from trip_needs n
    join trips t on t.id = n.trip_id
    left join activities a on a.id = t.activity_id
    left join meeting_points mp on mp.id = t.meeting_point_id
    cross join lateral (
      select m.household_id from household_members m
       where m.user_id = auth.uid() order by m.joined_at limit 1
    ) mine
   where auth.uid() is not null
     and n.status in ('recherche', 'trouve')
     and t.scheduled_at > now()
     and t.status <> 'annule'
     and n.household_id <> mine.household_id
     and households_common_hub(n.household_id, mine.household_id) is not null
     and not households_blocked(n.household_id, mine.household_id)
   order by t.scheduled_at
$$;
revoke execute on function needs_for_me() from public, anon;
grant execute on function needs_for_me() to authenticated;

-- --- G1 : code de remise, tiré à chaque confirmation ----------------------
create or replace function trip_needs_code_remise()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'confirme' and old.status is distinct from 'confirme' then
    new.handover_code := lpad((floor(random() * 10000))::int::text, 4, '0');
  elsif new.status <> 'confirme' then
    new.handover_code := null;
  end if;
  return new;
end $$;
revoke execute on function trip_needs_code_remise() from public, anon, authenticated;

drop trigger if exists trg_trip_needs_code_remise on trip_needs;
create trigger trg_trip_needs_code_remise
  before update of status on trip_needs
  for each row execute function trip_needs_code_remise();

-- A2 : à la confirmation, le trajet du conducteur reprend le rendez-vous de
-- la demande (aller : départ = point public choisi ; point de cercle : le
-- point lui-même s'il est dans le cercle du trajet).
create or replace function trip_needs_rdv_conducteur()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
  t trips%rowtype;
begin
  if new.status = 'confirme' and old.status is distinct from 'confirme'
     and new.driver_trip_id is not null then
    r := need_rdv(new.id);
    select * into t from trips where id = new.driver_trip_id;
    if r is not null and t.id is not null then
      if r->>'kind' = 'place' and t.direction = 'aller' then
        update trips set origin_place_id = (r->>'id')::uuid,
                         origin_label = r->>'label',
                         origin_lat = (r->>'lat')::numeric,
                         origin_lng = (r->>'lng')::numeric,
                         updated_at = now()
         where id = t.id;
      elsif r->>'kind' = 'point' and exists (
              select 1 from meeting_points where id = (r->>'id')::uuid and hub_id = t.hub_id) then
        update trips set meeting_point_id = (r->>'id')::uuid, updated_at = now() where id = t.id;
      end if;
    end if;
  end if;
  return new;
end $$;
revoke execute on function trip_needs_rdv_conducteur() from public, anon, authenticated;

drop trigger if exists trg_trip_needs_rdv_conducteur on trip_needs;
create trigger trg_trip_needs_rdv_conducteur
  after update of status on trip_needs
  for each row execute function trip_needs_rdv_conducteur();

-- Trajets déjà confirmés avant 0076 : un code pour chacun.
update trip_needs set handover_code = lpad((floor(random() * 10000))::int::text, 4, '0')
 where status = 'confirme' and handover_code is null;

-- --- D2 : les réponses, avec ce qu'il faut pour le macaron ---------------
create or replace function need_offers_detail(p_trip uuid)
returns table (
  offer_id uuid,
  driver_first_name text,
  hub_name text,
  status text,
  created_at timestamptz,
  detour_min int,
  retour_demande boolean,
  retour_aussi boolean,
  car_complete boolean,
  deja_ensemble boolean
)
language sql stable security definer set search_path = public as $$
  with base as (
    select n.*, t.direction, t.activity_id, t.scheduled_at as quand,
           case when t.direction = 'aller'
                then coalesce(t.destination_lat, (select lat from places where id = t.destination_place_id))
                else coalesce(t.origin_lat, (select lat from places where id = t.origin_place_id)) end as a_lat,
           case when t.direction = 'aller'
                then coalesce(t.destination_lng, (select lng from places where id = t.destination_place_id))
                else coalesce(t.origin_lng, (select lng from places where id = t.origin_place_id)) end as a_lng,
           need_rdv(n.id) as rdv
      from trip_needs n join trips t on t.id = n.trip_id
     where n.trip_id = p_trip
       and n.household_id in (select auth_household_ids())
  ), autre as (
    select n2.id, n2.trip_id, n2.status
      from base b
      join trip_needs n2 on n2.household_id = b.household_id and n2.id <> b.id
      join trips t2 on t2.id = n2.trip_id
     where t2.activity_id is not distinct from b.activity_id
       and t2.direction <> b.direction
       and t2.status <> 'annule'
       and (t2.scheduled_at at time zone 'Europe/Brussels')::date
           = (b.quand at time zone 'Europe/Brussels')::date
       and n2.status in ('recherche', 'trouve', 'confirme')
     limit 1
  )
  select o.id,
         (select first_name from users where id = o.driver_id),
         (select h.name from hubs h where h.id = households_common_hub(b.household_id, o.driver_household_id)),
         o.status,
         o.created_at,
         (select case when d.km is null then null
                      else greatest(0, round(d.km * 1.3 / 40 * 60))::int end
            from (select geo_km(p.lat, p.lng, (b.rdv->>'lat')::numeric, (b.rdv->>'lng')::numeric)
                       + geo_km((b.rdv->>'lat')::numeric, (b.rdv->>'lng')::numeric, b.a_lat, b.a_lng)
                       - geo_km(p.lat, p.lng, b.a_lat, b.a_lng) as km
                    from households dh left join places p on p.id = dh.usual_place_id
                   where dh.id = o.driver_household_id) d),
         exists (select 1 from autre),
         exists (select 1 from autre x join trip_need_offers o2 on o2.need_id = x.id
                  where o2.driver_household_id = o.driver_household_id
                    and o2.status in ('propose', 'accepte')),
         exists (select 1 from driver_profiles dp
                  where dp.user_id = o.driver_id and dp.car_model is not null and dp.car_color is not null),
         households_rode_together(b.household_id, o.driver_household_id, b.id)
    from base b
    join trip_need_offers o on o.need_id = b.id
   where o.status in ('propose', 'accepte')
   order by o.created_at
$$;
revoke execute on function need_offers_detail(uuid) from public, anon;
grant execute on function need_offers_detail(uuid) to authenticated;

-- --- A5 : écrire avant l'accord (et après), lié à une réponse ------------
create or replace function is_need_offer_party(p_offer uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from trip_need_offers o join trip_needs n on n.id = o.need_id
     where o.id = p_offer
       and (n.household_id in (select auth_household_ids())
         or o.driver_household_id in (select auth_household_ids())))
$$;
revoke execute on function is_need_offer_party(uuid) from public, anon;
grant execute on function is_need_offer_party(uuid) to authenticated;

create table if not exists need_messages (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references trip_need_offers(id) on delete cascade,
  author_id uuid not null references users(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists need_messages_offer_idx on need_messages (offer_id, created_at);
alter table need_messages enable row level security;
drop policy if exists need_messages_select on need_messages;
create policy need_messages_select on need_messages for select to authenticated
  using (is_need_offer_party(offer_id));
-- Aucune policy d'écriture : on écrit par send_need_message.
grant select on need_messages to authenticated;

create or replace function need_messages_for(p_offer uuid)
returns table (id uuid, author_first_name text, mine boolean, body text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not is_need_offer_party(p_offer) then
    raise exception 'Échange introuvable';
  end if;
  return query
    select m.id, u.first_name, m.author_id = auth.uid(), m.body, m.created_at
      from need_messages m join users u on u.id = m.author_id
     where m.offer_id = p_offer
     order by m.created_at;
end $$;
revoke execute on function need_messages_for(uuid) from public, anon;
grant execute on function need_messages_for(uuid) to authenticated;

create or replace function send_need_message(p_offer uuid, p_body text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  o trip_need_offers%rowtype;
  n trip_needs%rowtype;
  v_id uuid;
  v_moi text;
  v_mine uuid;
  v_vers uuid;
  v_trip uuid;
  x record;
begin
  if auth.uid() is null or not is_need_offer_party(p_offer) then
    raise exception 'Échange introuvable';
  end if;
  select * into o from trip_need_offers where id = p_offer;
  select * into n from trip_needs where id = o.need_id;
  if o.status not in ('propose', 'accepte') then
    raise exception 'Cette réponse n’est plus active';
  end if;
  if length(trim(coalesce(p_body, ''))) not between 1 and 1000 then
    raise exception 'Message vide ou trop long';
  end if;
  insert into need_messages (offer_id, author_id, body)
  values (p_offer, auth.uid(), trim(p_body)) returning id into v_id;

  select first_name into v_moi from users where id = auth.uid();
  if n.household_id in (select auth_household_ids()) then
    v_vers := o.driver_household_id;
    v_trip := case when o.status = 'accepte' then n.driver_trip_id end;
  else
    v_vers := n.household_id;
    v_trip := n.trip_id;
  end if;
  for x in select user_id from household_members where household_id = v_vers loop
    perform notify(x.user_id, 'message', v_trip, null,
      format('Message de %s', coalesce(v_moi, 'un parent')),
      format('%s vous a écrit au sujet du trajet du %s.', coalesce(v_moi, 'Un parent'),
        (select brussels_label(scheduled_at) from trips where id = n.trip_id)),
      format('needmsg:%s:%s', v_id, x.user_id));
  end loop;
  return v_id;
end $$;
revoke execute on function send_need_message(uuid, text) from public, anon;
grant execute on function send_need_message(uuid, text) to authenticated;

-- --- G3 : un merci après la remise, sans note ------------------------------
create table if not exists trip_thanks (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  from_household uuid not null references households(id) on delete cascade,
  author_id uuid references users(id) on delete set null,
  body text not null check (length(trim(body)) between 1 and 280),
  created_at timestamptz not null default now(),
  unique (trip_id, from_household)
);
alter table trip_thanks enable row level security;
drop policy if exists trip_thanks_select on trip_thanks;
create policy trip_thanks_select on trip_thanks for select to authenticated
  using (from_household in (select auth_household_ids())
         or trip_id in (select id from trips where household_id in (select auth_household_ids())));
-- Aucune policy d'écriture : on écrit par send_trip_thanks.
grant select on trip_thanks to authenticated;

create or replace function send_trip_thanks(p_trip uuid, p_body text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  t trips%rowtype;
  v_hh uuid;
  v_ins int;
  v_moi text;
  x record;
begin
  if auth.uid() is null or not is_trip_participant(p_trip) then
    raise exception 'Vous ne participez pas à ce trajet.';
  end if;
  select * into t from trips where id = p_trip;
  if t.household_id in (select auth_household_ids()) then
    raise exception 'Le merci va au conducteur d’une autre famille';
  end if;
  select c.household_id into v_hh
    from trip_events e join children c on c.id = e.child_id
   where e.trip_id = p_trip and e.kind in ('remise_declaree', 'remise_confirmee')
     and trip_event_active(e.id)
     and c.household_id in (select auth_household_ids())
   limit 1;
  if v_hh is null then
    raise exception 'Le merci se dit après la remise de votre enfant';
  end if;
  if length(trim(coalesce(p_body, ''))) not between 1 and 280 then
    raise exception 'Message vide ou trop long';
  end if;
  insert into trip_thanks (trip_id, from_household, author_id, body)
  values (p_trip, v_hh, auth.uid(), trim(p_body))
  on conflict (trip_id, from_household) do nothing;
  get diagnostics v_ins = row_count;
  if v_ins > 0 then
    select first_name into v_moi from users where id = auth.uid();
    for x in select user_id from household_members where household_id = t.household_id loop
      perform notify(x.user_id, 'message', p_trip, null,
        format('%s vous dit merci', coalesce(v_moi, 'Une famille')),
        format('« %s »', trim(p_body)),
        format('merci:%s:%s:%s', p_trip, v_hh, x.user_id));
    end loop;
  end if;
end $$;
revoke execute on function send_trip_thanks(uuid, text) from public, anon;
grant execute on function send_trip_thanks(uuid, text) to authenticated;

-- --- A1, A2, A5, G1, G3 : ce que la fiche unique ajoute -------------------
create or replace function trip_fiche_extras(p_trip uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  t trips%rowtype;
  n trip_needs%rowtype;
  o trip_need_offers%rowtype;
  v_driver boolean;
  v_family boolean;
  v_rdv jsonb;
  v_partners jsonb := '[]'::jsonb;
  v_merci jsonb := '[]'::jsonb;
begin
  if not is_trip_participant(p_trip) then
    raise exception 'Vous ne participez pas à ce trajet.';
  end if;
  select * into t from trips where id = p_trip;
  v_driver := t.household_id in (select auth_household_ids());

  -- Le besoin lié : celui que ce trajet couvre (vue conducteur ou famille
  -- aidée), sinon celui du trajet de la famille elle-même.
  select * into n from trip_needs where driver_trip_id = t.id and status = 'confirme' limit 1;
  if n.id is null then
    select * into n from trip_needs where trip_id = t.id;
  end if;
  if n.id is not null and n.accepted_offer_id is not null then
    select * into o from trip_need_offers where id = n.accepted_offer_id;
  end if;
  v_family := n.id is not null and n.household_id in (select auth_household_ids());

  -- Rendez-vous, toujours nommé, toujours public.
  if t.direction = 'aller' and t.origin_place_id is not null then
    select jsonb_build_object('label', p.label, 'lat', p.lat, 'lng', p.lng)
      into v_rdv from places p where p.id = t.origin_place_id and p.visibility = 'public';
  end if;
  if v_rdv is null and n.id is not null and n.trip_id = t.id then
    v_rdv := need_rdv(n.id) - 'id' - 'kind';
  end if;
  if v_rdv is null and t.meeting_point_id is not null then
    select jsonb_build_object('label', mp.label, 'lat', mp.lat, 'lng', mp.lng)
      into v_rdv from meeting_points mp where mp.id = t.meeting_point_id;
  end if;

  -- Après l'acceptation seulement : l'autre parent, avec son téléphone.
  if n.status = 'confirme' and n.driver_trip_id = t.id and t.status <> 'annule' then
    if v_driver then
      select coalesce(jsonb_agg(jsonb_build_object(
               'first_name', u.first_name, 'phone', nullif(trim(coalesce(u.phone, '')), ''),
               'role', 'parent') order by (u.id = n.requested_by) desc, u.first_name), '[]'::jsonb)
        into v_partners
        from household_members m join users u on u.id = m.user_id
       where m.household_id = n.household_id;
    elsif v_family then
      select coalesce(jsonb_agg(jsonb_build_object(
               'first_name', u.first_name, 'phone', nullif(trim(coalesce(u.phone, '')), ''),
               'role', 'conducteur')), '[]'::jsonb)
        into v_partners from users u where u.id = t.driver_id;
    end if;
  end if;

  if v_driver then
    select coalesce(jsonb_agg(jsonb_build_object('first_name', u.first_name, 'body', th.body)
                              order by th.created_at), '[]'::jsonb)
      into v_merci from trip_thanks th left join users u on u.id = th.author_id
     where th.trip_id = t.id;
  end if;

  return jsonb_build_object(
    'rdv', v_rdv,
    'need_id', n.id,
    'need_status', n.status,
    'family_trip_id', case when v_family or v_driver then n.trip_id end,
    'offer_id', case when n.status = 'confirme' then n.accepted_offer_id end,
    'handover_code', case when n.status = 'confirme' and n.driver_trip_id = t.id
                               and (v_driver or v_family) then n.handover_code end,
    'first_time', case when n.status = 'confirme' and o.id is not null
                       then not households_rode_together(n.household_id, o.driver_household_id, n.id) end,
    'validated_hub', case when n.status = 'confirme' and o.id is not null then (
                       select h.name from hubs h
                        where h.id = households_common_hub(n.household_id, o.driver_household_id)) end,
    'partners', v_partners,
    'thanks_sent', exists (select 1 from trip_thanks th where th.trip_id = t.id
                            and th.from_household in (select auth_household_ids())),
    'thanks_received', v_merci
  );
end $$;
revoke execute on function trip_fiche_extras(uuid) from public, anon;
grant execute on function trip_fiche_extras(uuid) to authenticated;
