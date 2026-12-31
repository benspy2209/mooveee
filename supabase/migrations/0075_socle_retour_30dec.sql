-- 0075 (30/12/2026) : socle commun du retour complet de Stéphane.
-- C4 : point habituel du foyer (un lieu PUBLIC de l'annuaire, jamais le
--      domicile ; montré à une autre famille seulement après acceptation,
--      via les RPC de fiche, jamais par policy).
-- E1 : trajets réguliers du parent (facultatifs, privés au foyer, une zone
--      ou un lieu de l'annuaire, jamais une adresse).
-- G1 : code de remise à 4 chiffres, nouveau à chaque trajet, porté par le
--      besoin confirmé (lu par RPC par les deux foyers concernés seulement).

alter table households
  add column if not exists usual_place_id uuid references places(id) on delete set null;

create table if not exists regular_trips (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid references users(id) on delete cascade,
  label text not null check (length(label) between 1 and 60),
  weekdays smallint[] not null check (array_length(weekdays, 1) between 1 and 7),
  depart_time time not null,
  from_place_id uuid references places(id) on delete set null,
  to_place_id uuid references places(id) on delete set null,
  to_zone text check (to_zone is null or length(to_zone) <= 80),
  seats smallint not null default 1 check (seats between 0 and 8),
  only_week_of date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (to_place_id is not null or to_zone is not null)
);
create index if not exists regular_trips_household_idx on regular_trips (household_id);

alter table regular_trips enable row level security;
drop policy if exists regular_trips_household on regular_trips;
create policy regular_trips_household on regular_trips
  for all to authenticated
  using (household_id in (select auth_household_ids()))
  with check (household_id in (select auth_household_ids()));

alter table trip_needs
  add column if not exists handover_code text
  check (handover_code is null or handover_code ~ '^[0-9]{4}$');
