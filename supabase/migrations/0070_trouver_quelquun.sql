-- 0070 — « Trouver quelqu'un » : un parent publie son besoin dans ses
-- cercles (maquette de navigation du 28/12, topo du 28/12, document « De
-- la demande à l'arrivée » du 29/12, bloc 1).
--
-- Parcours :
-- 1. Le trajet sans conducteur est d'abord demandé au foyer (0060,
--    ask_household), ou le parent passe directement à l'étape 2.
-- 2. publish_need(trip) : SEULEMENT si le parent le demande, les familles
--    de ses cercles sont prévenues. Ce qu'elles voient (needs_for_me) :
--    sens, jour et heure, activité, lieu public, point de rendez-vous,
--    nombre d'enfants, prénom du parent, cercle. Jamais le prénom de
--    l'enfant, jamais d'adresse, jamais de contact (interdit 9).
-- 3. offer_for_need(need) : une famille répond « Je peux ». Le parent est
--    prévenu. Rien n'est confirmé.
-- 4. accept_need_offer(offer) : le parent accepte. C'est l'action humaine
--    explicite des deux côtés (interdit 4). Mooveee pose alors le trajet
--    du conducteur dans SON foyer, y rattache l'enfant par une demande
--    acceptée (comme une réservation ou un tour de rôle), et marque le
--    trajet du parent « couvert » avec un lien vers ce trajet.
-- 5. Le conducteur se désiste ou annule : le trajet du parent redevient
--    « à organiser », la recherche est rouverte, le parent est prévenu.
--
-- Statuts du besoin : recherche (personne ne s'est engagé), trouve (au
-- moins une famille a dit « Je peux », le parent doit accepter), confirme,
-- annule. Un manque de Mooves ne bloque jamais une demande.
-- Aucune instruction destructive. Idempotente.

-- --- Attente acceptable : 30 min par défaut (document du 29/12) ----------
alter table activities alter column temps_en_plus_max_min set default 30;

-- --- Lien du trajet du parent vers le trajet du conducteur ----------------
alter table trips add column if not exists covered_by_trip_id uuid
  references trips(id) on delete set null;
create index if not exists trips_covered_by_trip_id_idx on trips (covered_by_trip_id);

-- --- Notifications ---------------------------------------------------------
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'demande_recue', 'demande_acceptee', 'demande_refusee', 'demande_annulee',
  'trajet_annule', 'trajet_bientot', 'discussion_ouverte', 'proposition',
  'message', 'demande_expiree', 'evenement_trajet',
  'adhesion_hub_demandee', 'adhesion_hub_validee', 'conducteur_manquant',
  'desistement', 'demande_foyer', 'rappel_semaine',
  'besoin_cercle', 'besoin_reponse', 'besoin_confirme'));

create or replace function notification_importante(p_kind text)
returns boolean language sql immutable as $$
  select p_kind in ('demande_recue', 'demande_acceptee', 'demande_annulee',
                    'trajet_annule', 'conducteur_manquant', 'proposition',
                    'desistement', 'demande_foyer',
                    'besoin_reponse', 'besoin_confirme')
$$;
revoke execute on function notification_importante(text) from public, anon, authenticated;

-- --- Tables ------------------------------------------------------------------
create table if not exists trip_needs (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null unique references trips(id) on delete cascade,
  household_id uuid not null references households(id) on delete cascade,
  requested_by uuid references users(id) on delete set null,
  status text not null default 'recherche'
    check (status in ('recherche', 'trouve', 'confirme', 'annule')),
  accepted_offer_id uuid,
  driver_trip_id uuid references trips(id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
alter table trip_needs enable row level security;
drop policy if exists trip_needs_select on trip_needs;
create policy trip_needs_select on trip_needs for select to authenticated
  using (household_id in (select auth_household_ids()));
grant select on trip_needs to authenticated;
revoke all on trip_needs from anon;
-- Aucune policy d'écriture : tout passe par les fonctions ci-dessous.

create table if not exists trip_need_offers (
  id uuid primary key default gen_random_uuid(),
  need_id uuid not null references trip_needs(id) on delete cascade,
  driver_id uuid not null references users(id) on delete cascade,
  driver_household_id uuid not null references households(id) on delete cascade,
  status text not null default 'propose'
    check (status in ('propose', 'accepte', 'retire', 'ferme')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (need_id, driver_household_id)
);
alter table trip_need_offers enable row level security;
-- Le foyer qui propose voit sa propre réponse. Le foyer du besoin lit les
-- réponses par need_offers_for_trip (colonnes choisies).
drop policy if exists trip_need_offers_select on trip_need_offers;
create policy trip_need_offers_select on trip_need_offers for select to authenticated
  using (driver_household_id in (select auth_household_ids()));
grant select on trip_need_offers to authenticated;
revoke all on trip_need_offers from anon;

-- --- Aides --------------------------------------------------------------------
-- Premier cercle validé commun à deux foyers (null s'il n'y en a pas).
create or replace function households_common_hub(p_a uuid, p_b uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select h.id
    from hubs h
   where exists (select 1 from hub_members hm join household_members m on m.user_id = hm.user_id
                  where hm.hub_id = h.id and hm.validated_at is not null and m.household_id = p_a)
     and exists (select 1 from hub_members hm join household_members m on m.user_id = hm.user_id
                  where hm.hub_id = h.id and hm.validated_at is not null and m.household_id = p_b)
   order by h.created_at
   limit 1
$$;
revoke execute on function households_common_hub(uuid, uuid) from public, anon, authenticated;

-- Le lieu public du trajet : l'activité (arrivée à l'aller, départ au
-- retour). Jamais « Domicile ».
create or replace function trip_public_place(p_trip uuid)
returns text language sql stable security definer set search_path = public as $$
  select case when t.direction = 'aller' then t.destination_label else t.origin_label end
    from trips t where t.id = p_trip
$$;
revoke execute on function trip_public_place(uuid) from public, anon, authenticated;

-- --- 2. Publier le besoin -----------------------------------------------------
create or replace function publish_need(p_trip uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  t trips%rowtype;
  v_need uuid;
  v_status text;
  v_moi text;
  v_quand text;
  v_sens text;
  v_lieu text;
  v_nb int;
  u record;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  select * into t from trips where id = p_trip for update;
  if t.id is null or t.household_id not in (select auth_household_ids()) then
    raise exception 'Trajet introuvable';
  end if;
  if t.status = 'annule' then
    raise exception 'Ce trajet est annulé';
  end if;
  if t.driver_id is not null or t.covered_by_trip_id is not null then
    raise exception 'Ce trajet a déjà quelqu’un';
  end if;
  if t.scheduled_at <= now() then
    raise exception 'Ce trajet est passé';
  end if;
  select count(*) into v_nb from trip_children where trip_id = t.id;
  if v_nb = 0 then
    raise exception 'Aucun enfant sur ce trajet';
  end if;
  if not exists (select 1 from hub_members hm join household_members m on m.user_id = hm.user_id
                  where m.household_id = t.household_id and hm.validated_at is not null) then
    raise exception 'Rejoignez d’abord un cercle pour y chercher quelqu’un';
  end if;

  select id, status into v_need, v_status from trip_needs where trip_id = t.id for update;
  if v_need is not null and v_status in ('recherche', 'trouve') then
    return v_need; -- déjà publié : un double appui ne prévient pas deux fois
  end if;
  if v_need is null then
    insert into trip_needs (trip_id, household_id, requested_by)
    values (t.id, t.household_id, auth.uid())
    returning id into v_need;
  else
    update trip_needs set status = 'recherche', requested_by = auth.uid(),
           accepted_offer_id = null, driver_trip_id = null,
           created_at = now(), closed_at = null
     where id = v_need;
    update trip_need_offers set status = 'ferme' where need_id = v_need and status = 'propose';
  end if;

  -- La demande au foyer (0060) est close : elle passe aux cercles.
  update trip_household_asks set stage = 'cercles', closed_at = coalesce(closed_at, now())
   where trip_id = t.id and closed_at is null;

  select first_name into v_moi from users where id = auth.uid();
  v_quand := brussels_label(t.scheduled_at);
  v_sens := case when t.direction = 'aller' then 'l’aller' else 'le retour' end;
  v_lieu := coalesce(nullif(trim(trip_public_place(t.id)), ''), 'l’activité');

  for u in
    select distinct hm.user_id, h.name as hub_name
      from hub_members hm
      join hubs h on h.id = hm.hub_id
     where hm.validated_at is not null
       and hm.hub_id in (select hm2.hub_id from hub_members hm2
                           join household_members m2 on m2.user_id = hm2.user_id
                          where m2.household_id = t.household_id and hm2.validated_at is not null)
       and hm.user_id not in (select user_id from household_members where household_id = t.household_id)
       and not exists (select 1 from household_members mb
                        where mb.user_id = hm.user_id
                          and households_blocked(mb.household_id, t.household_id))
  loop
    perform notify(u.user_id, 'besoin_cercle', null, null,
      'Une famille cherche quelqu’un',
      format('%s (cercle %s) cherche quelqu’un pour %s du %s, %s, %s enfant%s. Répondez dans Mes cercles : rien n’est confirmé sans le parent.',
        coalesce(v_moi, 'Un parent'), u.hub_name, v_sens, v_quand, v_lieu,
        v_nb, case when v_nb > 1 then 's' else '' end),
      format('besoin:%s:%s:%s', v_need, u.user_id, extract(epoch from now())::bigint));
  end loop;
  return v_need;
end $$;
revoke execute on function publish_need(uuid) from public, anon;
grant execute on function publish_need(uuid) to authenticated;

-- Le parent arrête la recherche.
create or replace function cancel_need(p_trip uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  if not exists (select 1 from trip_needs where trip_id = p_trip
                  and household_id in (select auth_household_ids())) then
    raise exception 'Recherche introuvable';
  end if;
  update trip_need_offers set status = 'ferme', responded_at = now()
   where need_id in (select id from trip_needs where trip_id = p_trip) and status = 'propose';
  update trip_needs set status = 'annule', closed_at = now()
   where trip_id = p_trip and status in ('recherche', 'trouve');
end $$;
revoke execute on function cancel_need(uuid) from public, anon;
grant execute on function cancel_need(uuid) to authenticated;

-- --- Ce que voient les familles des cercles ----------------------------------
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
         mp.label,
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

-- --- 3. « Je peux » ----------------------------------------------------------
create or replace function offer_for_need(p_need uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  n trip_needs%rowtype;
  t trips%rowtype;
  v_hh uuid;
  v_hub text;
  v_moi text;
  v_sens text;
  m record;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  select household_id into v_hh from household_members where user_id = auth.uid()
   order by joined_at limit 1;
  select * into n from trip_needs where id = p_need for update;
  if n.id is null or v_hh is null or n.household_id = v_hh
     or households_common_hub(n.household_id, v_hh) is null
     or households_blocked(n.household_id, v_hh) then
    raise exception 'Demande introuvable';
  end if;
  if n.status not in ('recherche', 'trouve') then
    raise exception 'Cette demande n’attend plus de réponse';
  end if;
  select * into t from trips where id = n.trip_id;
  if t.scheduled_at <= now() or t.status = 'annule' then
    raise exception 'Ce trajet n’attend plus de réponse';
  end if;

  insert into trip_need_offers (need_id, driver_id, driver_household_id)
  values (n.id, auth.uid(), v_hh)
  on conflict (need_id, driver_household_id) do update
     set status = 'propose', driver_id = excluded.driver_id,
         created_at = now(), responded_at = null
   where trip_need_offers.status = 'retire';
  update trip_needs set status = 'trouve' where id = n.id and status = 'recherche';

  select first_name into v_moi from users where id = auth.uid();
  select h.name into v_hub from hubs h where h.id = households_common_hub(n.household_id, v_hh);
  v_sens := case when t.direction = 'aller' then 'l’aller' else 'le retour' end;
  for m in select user_id from household_members where household_id = n.household_id loop
    perform notify(m.user_id, 'besoin_reponse', t.id, null,
      'Quelqu’un peut conduire',
      format('%s (cercle %s) peut faire %s du %s. Acceptez dans Mooveee : rien n’est confirmé sans vous.',
        coalesce(v_moi, 'Un parent'), coalesce(v_hub, ''), v_sens, brussels_label(t.scheduled_at)),
      format('offre:%s:%s:%s', n.id, v_hh, m.user_id));
  end loop;
end $$;
revoke execute on function offer_for_need(uuid) from public, anon;
grant execute on function offer_for_need(uuid) to authenticated;

create or replace function withdraw_need_offer(p_need uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  update trip_need_offers set status = 'retire', responded_at = now()
   where need_id = p_need and status = 'propose'
     and driver_household_id in (select auth_household_ids());
  update trip_needs n set status = 'recherche'
   where n.id = p_need and n.status = 'trouve'
     and not exists (select 1 from trip_need_offers o where o.need_id = n.id and o.status = 'propose');
end $$;
revoke execute on function withdraw_need_offer(uuid) from public, anon;
grant execute on function withdraw_need_offer(uuid) to authenticated;

-- --- Ce que voit le parent : les réponses à son besoin ---------------------
create or replace function need_offers_for_trip(p_trip uuid)
returns table (
  offer_id uuid,
  driver_first_name text,
  hub_name text,
  status text,
  created_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select o.id,
         (select first_name from users where id = o.driver_id),
         (select h.name from hubs h where h.id = households_common_hub(n.household_id, o.driver_household_id)),
         o.status,
         o.created_at
    from trip_needs n
    join trip_need_offers o on o.need_id = n.id
   where n.trip_id = p_trip
     and n.household_id in (select auth_household_ids())
     and o.status in ('propose', 'accepte')
   order by o.created_at
$$;
revoke execute on function need_offers_for_trip(uuid) from public, anon;
grant execute on function need_offers_for_trip(uuid) to authenticated;

-- --- 4. Le parent accepte ------------------------------------------------------
create or replace function accept_need_offer(p_offer uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  o trip_need_offers%rowtype;
  n trip_needs%rowtype;
  t trips%rowtype;
  v_hub uuid;
  v_mp uuid;
  v_trip uuid;
  v_amount int;
  v_note text;
  v_ins int;
  v_moi text;
  v_sens text;
  c record;
  x record;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  select * into o from trip_need_offers where id = p_offer for update;
  if o.id is null then
    raise exception 'Réponse introuvable';
  end if;
  select * into n from trip_needs where id = o.need_id for update;
  if n.household_id not in (select auth_household_ids()) then
    raise exception 'Réponse introuvable';
  end if;
  if n.status not in ('recherche', 'trouve') or o.status <> 'propose' then
    raise exception 'Cette réponse n’est plus disponible';
  end if;
  select * into t from trips where id = n.trip_id for update;
  if t.status = 'annule' or t.scheduled_at <= now() then
    raise exception 'Ce trajet n’attend plus de conducteur';
  end if;
  if t.driver_id is not null or t.covered_by_trip_id is not null then
    raise exception 'Ce trajet a déjà quelqu’un';
  end if;
  if households_blocked(n.household_id, o.driver_household_id) then
    raise exception 'Réponse introuvable';
  end if;
  v_hub := households_common_hub(n.household_id, o.driver_household_id);
  if v_hub is null then
    raise exception 'Vous ne partagez plus de cercle avec cette famille';
  end if;
  -- Point de départ public obligatoire pour un trajet de cercle (0046).
  v_mp := t.meeting_point_id;
  if v_mp is null and nullif(trim(coalesce(t.departure_zone, '')), '') is null then
    select id into v_mp from meeting_points where hub_id = v_hub
     order by is_default desc, created_at limit 1;
  end if;

  -- Le trajet du conducteur, dans SON foyer.
  insert into trips (household_id, activity_id, hub_id, direction, status, driver_id,
                     scheduled_at, origin_label, origin_lat, origin_lng,
                     destination_label, destination_lat, destination_lng,
                     origin_place_id, destination_place_id,
                     meeting_point_id, departure_zone, seats_total, seats_available,
                     published_to_hub, distance_band, distance_km, has_children)
  values (o.driver_household_id, null, v_hub, t.direction, 'couvert', o.driver_id,
          t.scheduled_at,
          case when t.direction = 'retour' then t.origin_label end,
          case when t.direction = 'retour' then t.origin_lat end,
          case when t.direction = 'retour' then t.origin_lng end,
          case when t.direction = 'aller' then t.destination_label end,
          case when t.direction = 'aller' then t.destination_lat end,
          case when t.direction = 'aller' then t.destination_lng end,
          case when t.direction = 'retour' then t.origin_place_id end,
          case when t.direction = 'aller' then t.destination_place_id end,
          v_mp, t.departure_zone,
          (select count(*) from trip_children where trip_id = t.id), 0,
          true, t.distance_band, t.distance_km, false)
  returning id into v_trip;

  -- Les enfants, par des demandes acceptées (contrainte 0009), sans la
  -- notification « Une famille demande à vous contacter ».
  perform set_config('mooveee.rotation', '1', true);
  if t.distance_band is not null then
    v_amount := mooves_amount_for_band(t.distance_band);
    v_note := null;
  else
    v_amount := mooves_amount_for_distance(t.distance_km);
    v_note := case when t.distance_km is null
      then 'Premier palier appliqué : distance du trajet non renseignée' end;
  end if;
  for c in select child_id from trip_children where trip_id = t.id loop
    insert into trip_requests (trip_id, requester_id, requester_household_id, child_id,
                               status, message, responded_at)
    values (v_trip, auth.uid(), n.household_id, c.child_id, 'accepte',
            'Trouver quelqu’un', now());
    insert into trip_children (trip_id, child_id) values (v_trip, c.child_id)
    on conflict (trip_id, child_id) do nothing;
    get diagnostics v_ins = row_count;
    if v_ins > 0 then
      perform mooves_apply_movement(o.driver_id, 'gain', v_amount, v_trip, null, v_note);
      perform mooves_apply_movement(auth.uid(), 'usage', -v_amount, v_trip, null, v_note);
    end if;
  end loop;
  perform set_config('mooveee.rotation', '', true);

  update trips set status = 'couvert', covered_by_trip_id = v_trip, updated_at = now()
   where id = t.id;
  update trip_need_offers set status = 'accepte', responded_at = now() where id = o.id;
  update trip_need_offers set status = 'ferme', responded_at = now()
   where need_id = n.id and id <> o.id and status = 'propose';
  update trip_needs set status = 'confirme', accepted_offer_id = o.id,
         driver_trip_id = v_trip, closed_at = now()
   where id = n.id;

  select first_name into v_moi from users where id = auth.uid();
  v_sens := case when t.direction = 'aller' then 'l’aller' else 'le retour' end;
  for x in select user_id from household_members where household_id = o.driver_household_id loop
    perform notify(x.user_id, 'besoin_confirme', v_trip, null,
      'Trajet confirmé',
      format('%s a accepté : %s du %s est dans votre calendrier. Le prénom de l’enfant et le point de rendez-vous sont sur la fiche du trajet.',
        coalesce(v_moi, 'Le parent'), v_sens, brussels_label(t.scheduled_at)),
      format('confirme:%s:%s', n.id, x.user_id));
  end loop;
  for x in select distinct m.user_id from trip_need_offers f
             join household_members m on m.household_id = f.driver_household_id
            where f.need_id = n.id and f.id <> o.id and f.status = 'ferme'
              and f.responded_at >= now() - interval '1 second' loop
    perform notify(x.user_id, 'message', null, null,
      'Merci pour votre réponse',
      format('Une autre famille s’occupe de %s du %s. Rien n’est réservé pour vous.',
        v_sens, brussels_label(t.scheduled_at)),
      format('ferme:%s:%s', n.id, x.user_id));
  end loop;
  return v_trip;
end $$;
revoke execute on function accept_need_offer(uuid) from public, anon;
grant execute on function accept_need_offer(uuid) to authenticated;

-- --- Fermetures automatiques ---------------------------------------------------
-- Un adulte du foyer prend le trajet (Je conduis) ou le trajet est annulé :
-- la recherche se ferme. Le conducteur du trajet posé se désiste ou
-- l'annule : le trajet du parent redevient « à organiser » et la recherche
-- est rouverte (le parent devra accepter un nouveau conducteur).
create or replace function trips_need_sync()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p trips%rowtype;
  m record;
begin
  if (new.driver_id is not null and old.driver_id is null) or
     (new.status = 'annule' and old.status <> 'annule') then
    update trip_need_offers set status = 'ferme', responded_at = now()
     where need_id in (select id from trip_needs where trip_id = new.id) and status = 'propose';
    update trip_needs set status = 'annule', closed_at = now()
     where trip_id = new.id and status in ('recherche', 'trouve');
  end if;

  if (new.driver_id is null and old.driver_id is not null) or
     (new.status = 'annule' and old.status <> 'annule') then
    for p in select * from trips where covered_by_trip_id = new.id loop
      update trips set covered_by_trip_id = null, status = 'non_couvert', updated_at = now()
       where id = p.id and status <> 'annule';
      update trip_needs set status = 'recherche', accepted_offer_id = null,
             driver_trip_id = null, closed_at = null
       where trip_id = p.id and status = 'confirme';
      update trip_need_offers set status = 'ferme'
       where need_id in (select id from trip_needs where trip_id = p.id) and status = 'accepte';
      for m in select user_id from household_members where household_id = p.household_id loop
        perform notify(m.user_id, 'conducteur_manquant', p.id, null,
          'Le conducteur ne peut plus',
          format('Le trajet du %s n’a plus de conducteur. Il est de nouveau à organiser, et la demande est de nouveau visible dans vos cercles.',
            brussels_label(p.scheduled_at)),
          format('besoin_rouvert:%s:%s:%s', p.id, m.user_id, extract(epoch from now())::bigint));
      end loop;
    end loop;
  end if;
  return new;
end $$;
revoke execute on function trips_need_sync() from public, anon, authenticated;

drop trigger if exists trg_trips_need_sync on trips;
create trigger trg_trips_need_sync
  after update of driver_id, status on trips
  for each row execute function trips_need_sync();
