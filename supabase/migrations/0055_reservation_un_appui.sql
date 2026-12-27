-- 0055 — Lot 5 (étape 2) : réservation en un appui, rehausseur sous 1,35 m.
--
-- Dossier étape 2, lot 5 :
-- - en publiant, le conducteur remplit d'avance son offre : lieu et heure
--   de prise en charge, rehausseurs disponibles, contact d'urgence ;
-- - l'autre parent appuie sur « Réserver », choisit seulement à qui ou où
--   l'enfant est déposé (et le rehausseur s'il en faut un) : c'est réservé.
--   La discussion reste possible, facultative ;
-- - un enfant de moins de 1,35 m (children.booster_seat) ne peut pas être
--   réservé tant que personne ne fournit le rehausseur, par AUCUN chemin.
--
-- Interdit 4 (« le matching propose, il n'assigne jamais ») : rien n'est
-- automatique. L'offre ferme est un acte explicite du conducteur, qu'il
-- publie lui-même et retire quand il veut ; la réservation est un acte
-- explicite de l'autre parent. Son accord est daté de la publication de
-- l'offre (trip_offers.created_at), pas fabriqué à la réservation.
-- Idempotente.

-- --- 1. L'offre du conducteur ------------------------------------------------
create table if not exists trip_offers (
  trip_id      uuid primary key references trips(id) on delete cascade,
  pickup_label text not null check (length(trim(pickup_label)) >= 3
                                    and lower(trim(pickup_label)) <> 'domicile'),
  pickup_at    timestamptz not null,
  boosters     smallint not null default 0 check (boosters between 0 and 8),
  emergency    text not null check (length(trim(emergency)) >= 3),
  created_by   uuid not null references users(id) on delete cascade,
  created_at   timestamptz not null default now()
);

alter table trip_offers enable row level security;
revoke all on trip_offers from anon;
grant select, insert, update, delete on trip_offers to authenticated;

-- Le foyer du conducteur lit, crée, modifie et retire son offre. Les
-- autres familles n'y accèdent JAMAIS directement (le contact d'urgence
-- n'est remis qu'à la réservation) : trip_offer_preview choisit ses
-- colonnes.
drop policy if exists trip_offers_household_select on trip_offers;
create policy trip_offers_household_select on trip_offers for select
  using (exists (select 1 from trips t where t.id = trip_id
                  and t.household_id in (select auth_household_ids())));
drop policy if exists trip_offers_household_insert on trip_offers;
create policy trip_offers_household_insert on trip_offers for insert
  with check (created_by = auth.uid()
              and exists (select 1 from trips t where t.id = trip_id
                           and t.household_id in (select auth_household_ids())));
drop policy if exists trip_offers_household_update on trip_offers;
create policy trip_offers_household_update on trip_offers for update
  using (exists (select 1 from trips t where t.id = trip_id
                  and t.household_id in (select auth_household_ids())))
  with check (exists (select 1 from trips t where t.id = trip_id
                       and t.household_id in (select auth_household_ids())));
drop policy if exists trip_offers_household_delete on trip_offers;
create policy trip_offers_household_delete on trip_offers for delete
  using (exists (select 1 from trips t where t.id = trip_id
                  and t.household_id in (select auth_household_ids())));

-- Ce que voit une famille du cercle avant de réserver : lieu, heure,
-- rehausseurs. Ni contact, ni nom.
create or replace function trip_offer_preview(p_trip uuid)
returns table (pickup_label text, pickup_at timestamptz, boosters smallint)
language sql stable security definer set search_path = public as $$
  select o.pickup_label, o.pickup_at, o.boosters
    from trip_offers o
   where o.trip_id = p_trip and trip_open_in_my_hubs(p_trip)
$$;
revoke execute on function trip_offer_preview(uuid) from public, anon;
grant execute on function trip_offer_preview(uuid) to authenticated;

-- --- 2. Rehausseur obligatoire sous 1,35 m, quel que soit le chemin ---------
create or replace function trip_requests_guard_booster()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_needs boolean;
  v_booster text;
begin
  if new.status <> 'accepte' or old.status = 'accepte' then
    return new;
  end if;
  select c.booster_seat into v_needs from children c where c.id = new.child_id;
  if not coalesce(v_needs, false) then
    return new;
  end if;
  select pr.booster into v_booster from trip_request_proposals pr
   where pr.request_id = new.id and pr.rejected_at is null
   order by pr.version desc limit 1;
  if v_booster is null or v_booster = 'non_requis' then
    raise exception 'Cet enfant mesure moins de 1,35 m : indiquez qui fournit le rehausseur avant de réserver.';
  end if;
  return new;
end $$;
revoke execute on function trip_requests_guard_booster() from public, anon, authenticated;

drop trigger if exists trg_trip_requests_guard_booster on trip_requests;
create trigger trg_trip_requests_guard_booster
  before update of status on trip_requests
  for each row execute function trip_requests_guard_booster();

-- --- 3. Réserver en un appui -------------------------------------------------
create or replace function book_trip_offer(
  p_trip uuid, p_child uuid, p_dropoff_mode text, p_dropoff_label text,
  p_receiver_name text default null, p_booster text default 'non_requis')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  t trips%rowtype;
  o trip_offers%rowtype;
  v_household uuid;
  v_request uuid;
  v_proposal uuid;
  v_needs boolean;
  v_qui text;
  m record;
begin
  if auth.uid() is null then
    raise exception 'Connectez-vous d’abord.';
  end if;
  select c.household_id, c.booster_seat into v_household, v_needs
    from children c
   where c.id = p_child and c.household_id in (select auth_household_ids());
  if v_household is null then
    raise exception 'Choisissez un enfant de votre foyer.';
  end if;
  if not trip_open_in_my_hubs(p_trip) or not trip_request_allowed(p_trip, v_household) then
    raise exception 'Ce trajet n’est pas ouvert pour vous.';
  end if;
  select * into t from trips where id = p_trip for update;
  select * into o from trip_offers where trip_id = p_trip;
  if o.trip_id is null then
    raise exception 'Ce trajet se règle en discussion : demandez une place.';
  end if;
  if t.driver_id is null or coalesce(t.seats_available, 0) < 1 then
    raise exception 'Plus de place disponible sur ce trajet.';
  end if;
  if p_booster not in ('non_requis', 'fourni_par_conducteur', 'fourni_par_famille') then
    raise exception 'Indiquez qui fournit le rehausseur.';
  end if;
  if coalesce(v_needs, false) and p_booster = 'non_requis' then
    raise exception 'Cet enfant mesure moins de 1,35 m : indiquez qui fournit le rehausseur avant de réserver.';
  end if;
  if p_booster = 'fourni_par_conducteur' and o.boosters < 1 then
    raise exception 'Le conducteur n’a pas de rehausseur disponible : fournissez-le, ou demandez en discussion.';
  end if;

  insert into trip_requests (trip_id, requester_id, requester_household_id, child_id, status)
  values (p_trip, auth.uid(), v_household, p_child, 'en_discussion')
  returning id into v_request;

  -- Version 1 = l'offre du conducteur + le dépôt choisi. propose_* fait
  -- les contrôles (Domicile, mode, adulte nommé) et l'accord du demandeur.
  v_proposal := propose_trip_request_terms(v_request, o.pickup_label, o.pickup_at,
    p_dropoff_label, coalesce(p_receiver_name, ''), p_booster, o.emergency,
    'Réservé sur l’offre du conducteur.', null, null, null, p_dropoff_mode);

  -- L'accord du conducteur : son offre publiée, datée de sa publication.
  insert into trip_request_approvals (proposal_id, household_id, approved_by, approved_at)
  values (v_proposal, t.household_id, o.created_by, o.created_at)
  on conflict do nothing;

  perform reserve_trip_request(v_request);

  -- propose_* a prévenu le conducteur « une proposition vous attend » :
  -- faux ici, c'est déjà réservé. On remplace par le bon message.
  delete from notifications
   where request_id = v_request
     and user_id in (select user_id from household_members where household_id = t.household_id);

  if o.boosters > 0 and p_booster = 'fourni_par_conducteur' then
    update trip_offers set boosters = boosters - 1 where trip_id = p_trip;
  end if;

  select first_name into v_qui from users where id = auth.uid();
  for m in select user_id from household_members where household_id = t.household_id loop
    perform notify(m.user_id, 'demande_recue', p_trip, v_request,
      'Place réservée sur votre trajet',
      format('%s a réservé une place sur votre trajet du %s, sur votre offre. Ouvrez la demande pour voir le dépôt convenu.',
        coalesce(v_qui, 'Une famille'), brussels_label(t.scheduled_at)),
      format('offre:%s:%s', v_request, m.user_id));
  end loop;
  return v_request;
end $$;
revoke execute on function book_trip_offer(uuid, uuid, text, text, text, text) from public, anon;
grant execute on function book_trip_offer(uuid, uuid, text, text, text, text) to authenticated;
