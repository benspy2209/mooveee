-- 0072 — « Vous ne trouvez pas ? Ajouter ce lieu » (topo de Stéphane,
-- points 9 et 10, décembre 2026).
--
-- Quand ni l'annuaire Mooveee ni OpenStreetMap ne trouvent un lieu, le
-- parent l'ajoute : nom courant, autres noms, type de lieu, rue (géocodée
-- par Photon côté client), site web facultatif.
--
-- Règles :
-- - Jamais un domicile. Un lieu ajouté par un parent n'est d'abord visible
--   que par son foyer. Il devient visible par tous dès qu'une deuxième
--   famille le choisit (favori ou activité). Même logique que les points
--   de rendez-vous de quartier (0068).
-- - Jamais de numéro de maison, ni dans le nom, ni dans les autres noms, ni
--   dans la rue (libelle_avec_numero_maison, 0068).
-- - Pas de doublon : un lieu existant à moins de 100 m est renvoyé au lieu
--   d'être créé (« Vouliez-vous dire … ? »), sauf si le parent confirme
--   que c'est un autre lieu (p_force).
-- - Site web : https uniquement. Conservé mais PAS encore affiché : il le
--   sera après validation par un responsable de cercle
--   (website_validated_at, aucun chemin de validation pour l'instant).
-- - Recherche : l'annuaire comprend aussi « piscine waterloo » (chaque mot
--   retrouvé dans le nom, un surnom, la commune ou le type du lieu).
-- Idempotente.

-- 1. Colonnes ----------------------------------------------------------------
alter table places add column if not exists added_by_household uuid
  references households(id) on delete set null;
alter table places add column if not exists place_type text;
alter table places add column if not exists website text;
alter table places add column if not exists website_validated_at timestamptz;
alter table places add column if not exists visibility text not null default 'public';

alter table places drop constraint if exists places_place_type_check;
alter table places add constraint places_place_type_check
  check (place_type is null or place_type in
    ('piscine', 'ecole', 'club_sport', 'salle_sport', 'stade', 'academie_musique', 'autre'));
alter table places drop constraint if exists places_website_check;
alter table places add constraint places_website_check
  check (website is null or (website ~ '^https://[^[:space:]<>"'']+$' and length(website) <= 300));
alter table places drop constraint if exists places_visibility_check;
alter table places add constraint places_visibility_check
  check (visibility in ('household', 'public'));

comment on column places.visibility is
  'household : lieu ajouté par un parent, visible par son seul foyer. '
  'public : visible par tous (OSM, ou choisi par une deuxième famille).';
comment on column places.website is
  'https uniquement. Affiché seulement après website_validated_at.';

-- 2. Lecture : un lieu privé n'est lu que par son foyer ------------------------
drop policy if exists places_select on places;
create policy places_select on places
  for select to authenticated
  using (visibility = 'public'
         or added_by_household in (select auth_household_ids()));

-- Insertion directe (autocomplete OSM) : lieu public, sans foyer ni site.
-- Un lieu de parent passe uniquement par add_parent_place.
drop policy if exists places_insert on places;
create policy places_insert on places
  for insert to authenticated
  with check (created_by = auth.uid()
              and visibility = 'public'
              and added_by_household is null
              and website is null
              and website_validated_at is null);

-- 3. Deuxième famille : le lieu devient visible par tous -----------------------
create or replace function places_choix_deuxieme_famille()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.place_id is not null and new.household_id is not null then
    update places
       set visibility = 'public'
     where id = new.place_id
       and visibility = 'household'
       and added_by_household is distinct from new.household_id;
  end if;
  return new;
end;
$$;
revoke execute on function places_choix_deuxieme_famille() from public, anon, authenticated;

drop trigger if exists places_choix_deuxieme_famille on household_places;
create trigger places_choix_deuxieme_famille
  after insert on household_places
  for each row execute function places_choix_deuxieme_famille();

drop trigger if exists places_choix_deuxieme_famille on activities;
create trigger places_choix_deuxieme_famille
  after insert or update of place_id on activities
  for each row execute function places_choix_deuxieme_famille();

-- 4. Recherche dans l'annuaire -------------------------------------------------
-- Comme 0069 (nom ou surnom, sans accents ni espaces), plus : une saisie de
-- deux mots ou plus est trouvée si CHAQUE mot (3 lettres et plus, pluriel
-- toléré) figure dans le nom, un surnom, la commune ou le type du lieu.
-- « piscine waterloo » retrouve un lieu de type piscine à Waterloo.
-- Les lieux privés ne sont rendus qu'à leur foyer (RLS + filtre explicite).
create or replace function rechercher_annuaire(
  p_texte text,
  p_lat numeric default null,
  p_lng numeric default null
)
returns table (
  id uuid,
  external_place_id text,
  label text,
  postal_code text,
  municipality text,
  address text,
  lat numeric,
  lng numeric,
  surnom text
)
language sql
stable
security invoker
set search_path = public
as $$
  with q as (select normaliser_lieu(p_texte) as n),
  mots as (
    select distinct case when length(m) > 4 and m ~ '[sx]$'
                         then left(m, -1) else m end as m
    from (select normaliser_lieu(w) as m
          from regexp_split_to_table(coalesce(p_texte, ''), '[[:space:],;/''’-]+') w) x
    where length(m) >= 3
  ),
  nb as (select count(*) as c from mots)
  select p.id, p.external_place_id, p.label, p.postal_code, p.municipality,
         p.address, p.lat, p.lng,
         case when normaliser_lieu(p.label) like '%' || q.n || '%' then null
              else (select a from unnest(p.aliases) a
                    where normaliser_lieu(a) like '%' || q.n || '%' limit 1)
         end as surnom
  from places p, q, nb
  where length(q.n) >= 2
    and p.external_place_id is not null
    and p.external_place_id not like 'google:%'
    and (p.visibility = 'public'
         or p.added_by_household in (select auth_household_ids()))
    and (normaliser_lieu(p.label) like '%' || q.n || '%'
         or exists (select 1 from unnest(p.aliases) a
                    where normaliser_lieu(a) like '%' || q.n || '%')
         or (nb.c >= 2 and not exists (
               select 1 from mots
               where normaliser_lieu(
                       p.label || ' ' || array_to_string(p.aliases, ' ') || ' '
                       || coalesce(p.municipality, '') || ' '
                       || case p.place_type
                            when 'piscine' then 'piscine natation'
                            when 'ecole' then 'ecole'
                            when 'club_sport' then 'club sport'
                            when 'salle_sport' then 'salle sport gym fitness omnisport'
                            when 'stade' then 'stade terrain'
                            when 'academie_musique' then 'academie musique conservatoire'
                            else '' end
                     ) not like '%' || mots.m || '%')))
  order by case when p_lat is null or p.lat is null then 1e9
                else distance_km(p_lat, p_lng, p.lat, p.lng) end
  limit 8
$$;

-- 5. Ajout d'un lieu par un parent --------------------------------------------
-- Renvoie {id, label, doublon} : doublon = true si un lieu existant à moins
-- de 100 m a été trouvé (rien n'est créé, l'interface demande « Vouliez-vous
-- dire … ? »). Sinon le lieu est créé privé et ajouté aux favoris du foyer.
create or replace function add_parent_place(
  p_label text,
  p_aliases text[],
  p_type text,
  p_street text,
  p_lat double precision,
  p_lng double precision,
  p_website text,
  p_force boolean default false,
  p_municipality text default null,
  p_postal_code text default null,
  p_household uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_label text := btrim(regexp_replace(coalesce(p_label, ''), '\s+', ' ', 'g'));
  v_street text := btrim(regexp_replace(coalesce(p_street, ''), '\s+', ' ', 'g'));
  v_site text := nullif(btrim(coalesce(p_website, '')), '');
  v_aliases text[] := '{}';
  v_alias text;
  v_household uuid;
  v_existant record;
  v_id uuid := gen_random_uuid();
begin
  if auth.uid() is null then
    raise exception 'Connexion requise.' using errcode = '42501';
  end if;

  if p_household is not null then
    if p_household not in (select auth_household_ids()) then
      raise exception 'Ce foyer n''est pas le vôtre.' using errcode = '42501';
    end if;
    v_household := p_household;
  else
    select household_id into v_household
      from household_members where user_id = auth.uid()
     order by joined_at limit 1;
    if v_household is null then
      raise exception 'Aucun foyer.' using errcode = '42501';
    end if;
  end if;

  if length(v_label) < 2 or length(v_label) > 80 then
    raise exception 'Le nom du lieu fait entre 2 et 80 caractères.' using errcode = '22023';
  end if;
  if length(v_street) < 3 or length(v_street) > 120 then
    raise exception 'Indiquez la rue et la commune du lieu.' using errcode = '22023';
  end if;
  if libelle_avec_numero_maison(v_label) or libelle_avec_numero_maison(v_street) then
    raise exception 'Pas de numéro de maison : un lieu public, jamais un domicile.'
      using errcode = '23514';
  end if;
  if p_type is null or p_type not in
     ('piscine', 'ecole', 'club_sport', 'salle_sport', 'stade', 'academie_musique', 'autre') then
    raise exception 'Choisissez le type de lieu.' using errcode = '22023';
  end if;
  if p_lat is null or p_lng is null
     or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Adresse introuvable : précisez la rue et la commune.' using errcode = '22023';
  end if;
  if v_site is not null
     and (v_site !~ '^https://[^[:space:]<>"'']+$' or length(v_site) > 300) then
    raise exception 'Le site doit commencer par https://' using errcode = '22023';
  end if;

  foreach v_alias in array coalesce(p_aliases, '{}') loop
    v_alias := btrim(regexp_replace(coalesce(v_alias, ''), '\s+', ' ', 'g'));
    continue when v_alias = '';
    if length(v_alias) < 2 or length(v_alias) > 40 then
      raise exception 'Un autre nom fait entre 2 et 40 caractères.' using errcode = '22023';
    end if;
    if libelle_avec_numero_maison(v_alias) then
      raise exception 'Pas de numéro de maison dans un autre nom.' using errcode = '23514';
    end if;
    continue when normaliser_lieu(v_alias) = normaliser_lieu(v_label)
      or exists (select 1 from unnest(v_aliases) a
                 where normaliser_lieu(a) = normaliser_lieu(v_alias));
    v_aliases := v_aliases || v_alias;
  end loop;
  if cardinality(v_aliases) > 10 then
    raise exception 'Dix autres noms au maximum.' using errcode = '22023';
  end if;

  -- Doublon : le lieu le plus proche à moins de 100 m.
  if not coalesce(p_force, false) then
    select p.id, p.label,
           distance_km(p_lat::numeric, p_lng::numeric, p.lat, p.lng) as d
      into v_existant
      from places p
     where p.lat is not null and p.lng is not null
       and p.lat between p_lat - 0.002 and p_lat + 0.002
       and p.lng between p_lng - 0.003 and p_lng + 0.003
       and distance_km(p_lat::numeric, p_lng::numeric, p.lat, p.lng) < 0.1
     order by 3
     limit 1;
    if found then
      return jsonb_build_object('id', v_existant.id, 'label', v_existant.label,
                                'doublon', true);
    end if;
  end if;

  insert into places (id, label, external_place_id, lat, lng, postal_code,
                      municipality, address, coords_source, coords_at,
                      created_by, aliases, added_by_household, place_type,
                      website, visibility)
  values (v_id, v_label, 'mooveee:' || v_id, p_lat, p_lng,
          nullif(btrim(coalesce(p_postal_code, '')), ''),
          nullif(btrim(coalesce(p_municipality, '')), ''),
          v_street, 'osm', now(), auth.uid(), v_aliases, v_household,
          p_type, v_site, 'household');

  insert into household_places (household_id, place_id)
  values (v_household, v_id)
  on conflict do nothing;

  return jsonb_build_object('id', v_id, 'label', v_label, 'doublon', false);
end;
$$;

-- 6. Droits : anon n'exécute rien ---------------------------------------------
revoke execute on function rechercher_annuaire(text, numeric, numeric) from public, anon;
grant execute on function rechercher_annuaire(text, numeric, numeric) to authenticated;
revoke execute on function add_parent_place(text, text[], text, text, double precision,
  double precision, text, boolean, text, text, uuid) from public, anon;
grant execute on function add_parent_place(text, text[], text, text, double precision,
  double precision, text, boolean, text, text, uuid) to authenticated;
