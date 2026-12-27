-- 0068 — Points de rendez-vous visibles tout de suite, recherche Google
-- des lieux (demande de Stéphane du 27/12/2026).
--
-- Règles :
-- - Un point de rendez-vous est un lieu PUBLIC : école, parking, place,
--   commerce, croisement de deux rues, arrêt de bus, repère connu.
--   Jamais un numéro de maison : « rue des Lilas 12 » est refusé par la
--   base elle-même (trigger), quel que soit le chemin d'écriture.
-- - Club (tout cercle qui n'est pas un quartier) : l'adresse du club est
--   le premier point ; un membre peut en proposer un autre, que le
--   responsable du cercle valide.
-- - Quartier : tout membre propose un point. Il est utilisable tout de
--   suite par son foyer, et suggéré aux autres familles seulement après
--   avoir servi à un vrai trajet (passé, non annulé) ou après qu'une
--   deuxième famille l'a choisi.
-- - Doublon : un point existant à moins de 100 m est proposé à la place.
-- - Les libellés ne sont pas secrets (lieux publics, lus par les membres
--   du cercle comme avant) : la règle porte sur la SUGGESTION, calculée
--   par hub_meeting_points_for_me.
-- - Lieux Google : place_id conservé, coordonnées datées (coords_at) :
--   les conditions Google limitent leur conservation (à rafraîchir).

-- 1. Lieux : adresse publique du lieu et provenance des coordonnées --------
alter table places add column if not exists address text;
alter table places add column if not exists coords_source text;
alter table places add column if not exists coords_at timestamptz;
alter table places drop constraint if exists places_coords_source_check;
alter table places add constraint places_coords_source_check
  check (coords_source is null or coords_source in ('osm', 'google'));

-- 2. Points : statut, auteur, lieu ---------------------------------------
alter table meeting_points add column if not exists statut text not null default 'valide';
alter table meeting_points drop constraint if exists meeting_points_statut_check;
alter table meeting_points add constraint meeting_points_statut_check
  check (statut in ('propose', 'valide'));
alter table meeting_points add column if not exists proposed_by uuid
  references users(id) on delete set null;
alter table meeting_points add column if not exists proposed_household uuid
  references households(id) on delete set null;
alter table meeting_points add column if not exists place_id uuid
  references places(id) on delete set null;

-- 3. Jamais de numéro de maison --------------------------------------------
create or replace function libelle_avec_numero_maison(p text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(
    -- « rue des Lilas 12 », « rue des Lilas 12b, Waterloo », « … 12 bte 3 »
    p ~* '(^|[^[:alpha:]])(rue|avenue|av|chauss[ée]e|ch[ée]e|dr[èe]ve|boulevard|bd|chemin|clos|square|all[ée]e|impasse|sentier|place|quai|route|straat|laan|weg|plein|dreef|steenweg|lei|baan)([^[:alpha:]]|$)[^0-9]*[^0-9[:alpha:]][0-9]+ *[a-z]? *(,|$|bte|bus|bo[iî]te|/)'
    -- « 12 rue des Lilas »
    or p ~* '^ *[0-9]+ *[a-z]? *,? *(rue|avenue|av|chauss[ée]e|dr[èe]ve|boulevard|bd|chemin|clos|square|all[ée]e|impasse|sentier|place|quai|route)([^[:alpha:]]|$)'
    -- « Kerkstraat 14 », « Stationslaan 3 bus 2 » (noms néerlandais soudés)
    or p ~* '[[:alpha:]](straat|laan|weg|plein|dreef|steenweg|lei|baan|kaai|singel) *[0-9]+ *[a-z]? *(,|$|bte|bus|/)'
    -- « n° 12 », « numéro 12 »
    or p ~* '(n°|num[ée]ro) *[0-9]+',
    false)
$$;
grant execute on function libelle_avec_numero_maison(text) to authenticated;

create or replace function meeting_points_sans_numero()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if libelle_avec_numero_maison(new.label) then
    raise exception 'Pas de numéro de maison : choisissez un croisement, un parking ou un repère connu.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists meeting_points_sans_numero on meeting_points;
create trigger meeting_points_sans_numero
  before insert or update of label on meeting_points
  for each row execute function meeting_points_sans_numero();

-- 4. Choix des familles ------------------------------------------------------
create table if not exists meeting_point_choices (
  meeting_point_id uuid not null references meeting_points(id) on delete cascade,
  household_id uuid not null references households(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (meeting_point_id, household_id)
);
alter table meeting_point_choices enable row level security;

-- Lecture : son propre foyer seulement. Aucune écriture côté client : les
-- choix sont posés par le trigger des trajets et par propose_meeting_point.
drop policy if exists meeting_point_choices_select on meeting_point_choices;
create policy meeting_point_choices_select on meeting_point_choices
  for select to authenticated
  using (household_id in (select auth_household_ids()));

create or replace function trips_note_choix_point()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.meeting_point_id is not null and new.household_id is not null then
    insert into meeting_point_choices (meeting_point_id, household_id)
    values (new.meeting_point_id, new.household_id)
    on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function trips_note_choix_point() from public, anon, authenticated;

drop trigger if exists trips_note_choix_point on trips;
create trigger trips_note_choix_point
  after insert or update of meeting_point_id on trips
  for each row execute function trips_note_choix_point();

-- Rattrapage : les trajets existants comptent comme des choix.
insert into meeting_point_choices (meeting_point_id, household_id)
select distinct meeting_point_id, household_id
  from trips
 where meeting_point_id is not null and household_id is not null
on conflict do nothing;

-- 5. Distance à vol d'oiseau (km) ------------------------------------------
create or replace function distance_km(a_lat numeric, a_lng numeric, b_lat numeric, b_lng numeric)
returns numeric
language sql
immutable
set search_path = public
as $$
  select case when a_lat is null or a_lng is null or b_lat is null or b_lng is null then null
  else (2 * 6371 * asin(sqrt(
    power(sin(radians((b_lat - a_lat)::float8) / 2), 2) +
    cos(radians(a_lat::float8)) * cos(radians(b_lat::float8)) *
    power(sin(radians((b_lng - a_lng)::float8) / 2), 2))))::numeric
  end
$$;
grant execute on function distance_km(numeric, numeric, numeric, numeric) to authenticated;

-- 6. Points du cercle pour le parent connecté --------------------------------
-- suggere : point validé, ou (quartier) servi à un vrai trajet, ou choisi
-- par deux familles. mien : proposé par mon foyer. Les responsables voient
-- aussi les propositions en attente. Distance depuis la zone du parent.
create or replace function hub_meeting_points_for_me(p_hub uuid)
returns table (
  id uuid, label text, description text, photo_url text,
  lat numeric, lng numeric, is_default boolean, statut text,
  mien boolean, suggere boolean, distance_km numeric, rayon_km numeric,
  familles integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_admin boolean;
  v_kind hub_kind;
  v_lat numeric;
  v_lng numeric;
  v_rayon numeric;
begin
  if p_hub is null or p_hub not in (select auth_hub_ids()) then
    raise exception 'Cercle introuvable';
  end if;
  v_admin := p_hub in (select auth_hub_admin_ids());
  select h.kind into v_kind from hubs h where h.id = p_hub;
  select u.zone_lat, u.zone_lng, u.proximite_rayon_km
    into v_lat, v_lng, v_rayon
    from users u where u.id = auth.uid();

  return query
  with base as (
    select mp.*,
           (mp.proposed_household in (select auth_household_ids())) as est_mien,
           (select count(*)::integer from meeting_point_choices c
             where c.meeting_point_id = mp.id) as nb_familles,
           exists (select 1 from trips t
                    where t.meeting_point_id = mp.id
                      and t.scheduled_at < now()
                      and t.status <> 'annule') as a_servi
      from meeting_points mp
     where mp.hub_id = p_hub
  )
  select b.id, b.label, b.description, b.photo_url, b.lat, b.lng, b.is_default,
         b.statut,
         coalesce(b.est_mien, false),
         (b.statut = 'valide'
           or (v_kind = 'quartier' and (b.a_servi or b.nb_familles >= 2))),
         round(distance_km(v_lat, v_lng, b.lat, b.lng), 1),
         v_rayon,
         b.nb_familles
    from base b
   where b.statut = 'valide'
      or coalesce(b.est_mien, false)
      or v_admin
      or (v_kind = 'quartier' and (b.a_servi or b.nb_familles >= 2))
   order by b.is_default desc,
            distance_km(v_lat, v_lng, b.lat, b.lng) asc nulls last,
            b.created_at;
end;
$$;
revoke execute on function hub_meeting_points_for_me(uuid) from public, anon;
grant execute on function hub_meeting_points_for_me(uuid) to authenticated;

-- 7. Proposer un point ------------------------------------------------------
-- Tout membre validé. Responsable : validé d'office. Club : en attente du
-- responsable. Quartier : proposé (utilisable par son foyer, suggéré selon
-- l'usage). Un point à moins de 100 m est renvoyé à la place, sauf p_force.
create or replace function propose_meeting_point(
  p_hub uuid,
  p_label text,
  p_description text default null,
  p_lat numeric default null,
  p_lng numeric default null,
  p_place uuid default null,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_household uuid;
  v_admin boolean;
  v_label text := btrim(coalesce(p_label, ''));
  v_proche record;
  v_id uuid;
  v_statut text;
  v_premier boolean;
begin
  if v_user is null or p_hub is null or p_hub not in (select auth_hub_ids()) then
    raise exception 'Cercle introuvable';
  end if;
  if v_label = '' or length(v_label) > 120 then
    raise exception 'Donnez un nom court au point de rendez-vous.';
  end if;
  if libelle_avec_numero_maison(v_label) then
    raise exception 'Pas de numéro de maison : choisissez un croisement, un parking ou un repère connu.';
  end if;
  if (p_lat is null) <> (p_lng is null)
     or (p_lat is not null and (p_lat not between 47 and 54 or p_lng not between 1.5 and 9.5)) then
    raise exception 'Position du lieu invalide.';
  end if;

  select hm.household_id into v_household
    from hub_members hm
   where hm.hub_id = p_hub and hm.user_id = v_user and hm.validated_at is not null
   limit 1;
  v_admin := p_hub in (select auth_hub_admin_ids());

  if p_lat is not null and not coalesce(p_force, false) then
    select mp.id, mp.label,
           round(distance_km(p_lat, p_lng, mp.lat, mp.lng) * 1000) as metres
      into v_proche
      from meeting_points mp
     where mp.hub_id = p_hub and mp.lat is not null
       and distance_km(p_lat, p_lng, mp.lat, mp.lng) < 0.1
     order by distance_km(p_lat, p_lng, mp.lat, mp.lng)
     limit 1;
    if found then
      return jsonb_build_object('statut', 'existant', 'id', v_proche.id,
        'label', v_proche.label, 'metres', v_proche.metres);
    end if;
  end if;

  v_statut := case when v_admin then 'valide' else 'propose' end;
  select not exists (select 1 from meeting_points where hub_id = p_hub and is_default)
    into v_premier;

  insert into meeting_points (hub_id, label, description, lat, lng, place_id,
                              statut, proposed_by, proposed_household, is_default)
  values (p_hub, v_label, nullif(btrim(coalesce(p_description, '')), ''),
          p_lat, p_lng, p_place, v_statut, v_user, v_household,
          v_premier and v_statut = 'valide')
  returning id into v_id;

  if v_household is not null then
    insert into meeting_point_choices (meeting_point_id, household_id)
    values (v_id, v_household) on conflict do nothing;
  end if;

  return jsonb_build_object('statut', 'cree', 'id', v_id, 'etat', v_statut);
end;
$$;
revoke execute on function propose_meeting_point(uuid, text, text, numeric, numeric, uuid, boolean) from public, anon;
grant execute on function propose_meeting_point(uuid, text, text, numeric, numeric, uuid, boolean) to authenticated;

-- 8. Valider une proposition (responsable) ---------------------------------
create or replace function validate_meeting_point(p_mp uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hub uuid;
begin
  select hub_id into v_hub from meeting_points where id = p_mp;
  if v_hub is null or v_hub not in (select auth_hub_admin_ids()) then
    raise exception 'Seul un responsable du cercle valide un point de rendez-vous.';
  end if;
  update meeting_points set statut = 'valide' where id = p_mp;
  update meeting_points set is_default = true
   where id = p_mp
     and not exists (select 1 from meeting_points where hub_id = v_hub and is_default);
end;
$$;
revoke execute on function validate_meeting_point(uuid) from public, anon;
grant execute on function validate_meeting_point(uuid) to authenticated;

-- L'auteur d'une proposition encore en attente peut la retirer.
drop policy if exists meeting_points_author_delete on meeting_points;
create policy meeting_points_author_delete on meeting_points for delete
  using (proposed_by = auth.uid() and statut = 'propose'
         and not exists (select 1 from trips t where t.meeting_point_id = meeting_points.id));

-- 9. Premier point d'un club à sa création --------------------------------
-- Appelée par le créateur juste après la création : l'adresse du lieu du
-- cercle devient « Entrée du club » (ou de l'école…), validée, par défaut.
create or replace function hub_create_first_meeting_point(p_hub uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hub record;
  v_id uuid;
  v_label text;
begin
  if p_hub is null or p_hub not in (select auth_hub_admin_ids()) then
    raise exception 'Cercle introuvable';
  end if;
  select * into v_hub from hubs where id = p_hub;
  if v_hub.kind = 'quartier' or v_hub.place_lat is null then
    return null;
  end if;
  if exists (select 1 from meeting_points where hub_id = p_hub) then
    return null;
  end if;
  v_label := case v_hub.kind
    when 'club' then 'Entrée du club'
    when 'ecole' then 'Entrée de l''école'
    when 'conservatoire' then 'Entrée du conservatoire'
    else 'Entrée du lieu' end;
  insert into meeting_points (hub_id, label, description, lat, lng, statut,
                              proposed_by, is_default)
  values (p_hub, v_label, v_hub.place_label || ', ' || v_hub.municipality,
          v_hub.place_lat, v_hub.place_lng, 'valide', auth.uid(), true)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function hub_create_first_meeting_point(uuid) from public, anon;
grant execute on function hub_create_first_meeting_point(uuid) to authenticated;

-- 10. Compteurs des appels Google (aucun texte saisi n'est journalisé) -----
comment on column places.coords_at is
  'Date des coordonnées. Source google : à rafraîchir (conditions Google, conservation limitée).';

-- 11. anon n'exécute aucune fonction (règle 0021) : les fonctions SQL
-- héritent du droit implicite de PUBLIC.
revoke execute on function libelle_avec_numero_maison(text) from public, anon;
grant execute on function libelle_avec_numero_maison(text) to authenticated;
revoke execute on function distance_km(numeric, numeric, numeric, numeric) from public, anon;
grant execute on function distance_km(numeric, numeric, numeric, numeric) to authenticated;
revoke execute on function meeting_points_sans_numero() from public, anon, authenticated;
