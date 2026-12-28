-- 0069 — Surnoms de lieux (dossier budget de Stéphane, 27/12/2026, p. 8).
-- « Watducks » tapé en deux mots, « Wim » pour Wimbledon : l'annuaire
-- Mooveee retrouve un lieu par son nom OU par un surnom, sans tenir compte
-- des accents, majuscules, espaces et tirets. Aucun appel extérieur.
--
-- Qui ajoute un surnom : un parent dont le foyer UTILISE le lieu (favori,
-- activité) ou membre d'un cercle qui a un point de rendez-vous à ce lieu.
-- Jamais de numéro de maison (même règle que 0068). 10 surnoms maximum.
-- Idempotente.

alter table places add column if not exists aliases text[] not null default '{}';

-- 1. Forme comparable : minuscules, sans accents, lettres et chiffres seuls.
create or replace function normaliser_lieu(p text)
returns text
language sql
immutable
set search_path = public
as $$
  select regexp_replace(
    translate(
      lower(coalesce(p, '')),
      'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœæ',
      'aaaaaaceeeeiiiinooooouuuuyyoa'
    ),
    '[^a-z0-9]', '', 'g'
  )
$$;

-- 2. Recherche dans l'annuaire : nom ou surnom, les plus proches d'abord.
-- security invoker : places est lisible par tout authentifié (0019).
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
  with q as (select normaliser_lieu(p_texte) as n)
  select p.id, p.external_place_id, p.label, p.postal_code, p.municipality,
         p.address, p.lat, p.lng,
         case when normaliser_lieu(p.label) like '%' || q.n || '%' then null
              else (select a from unnest(p.aliases) a
                    where normaliser_lieu(a) like '%' || q.n || '%' limit 1)
         end as surnom
  from places p, q
  where length(q.n) >= 2
    and p.external_place_id is not null
    and p.external_place_id not like 'google:%'
    and (normaliser_lieu(p.label) like '%' || q.n || '%'
         or exists (select 1 from unnest(p.aliases) a
                    where normaliser_lieu(a) like '%' || q.n || '%'))
  order by case when p_lat is null or p.lat is null then 1e9
                else distance_km(p_lat, p_lng, p.lat, p.lng) end
  limit 8
$$;

-- 3. Ajout d'un surnom, par un parent qui utilise le lieu.
create or replace function add_place_alias(p_place uuid, p_surnom text)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_surnom text := btrim(regexp_replace(coalesce(p_surnom, ''), '\s+', ' ', 'g'));
  v_place places%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise.' using errcode = '42501';
  end if;

  select * into v_place from places where id = p_place;
  if not found then
    raise exception 'Lieu introuvable.' using errcode = 'P0002';
  end if;

  if not (
    exists (select 1 from household_places
            where place_id = p_place and household_id in (select auth_household_ids()))
    or exists (select 1 from activities
               where place_id = p_place and household_id in (select auth_household_ids()))
    or exists (select 1 from meeting_points
               where place_id = p_place and hub_id in (select auth_hub_ids()))
  ) then
    raise exception 'Seul un parent qui utilise ce lieu peut lui donner un surnom.'
      using errcode = '42501';
  end if;

  if length(v_surnom) < 2 or length(v_surnom) > 40 then
    raise exception 'Un surnom fait entre 2 et 40 caractères.' using errcode = '22023';
  end if;
  if libelle_avec_numero_maison(v_surnom) then
    raise exception 'Pas de numéro de maison dans un surnom.' using errcode = '23514';
  end if;

  if normaliser_lieu(v_surnom) = normaliser_lieu(v_place.label)
     or exists (select 1 from unnest(v_place.aliases) a
                where normaliser_lieu(a) = normaliser_lieu(v_surnom)) then
    return v_place.aliases;
  end if;
  if cardinality(v_place.aliases) >= 10 then
    raise exception 'Ce lieu a déjà 10 surnoms.' using errcode = '22023';
  end if;

  update places set aliases = aliases || v_surnom where id = p_place
  returning aliases into v_place.aliases;
  return v_place.aliases;
end;
$$;

-- 4. Droits : anon n'exécute rien ; authenticated appelle les trois.
revoke execute on function normaliser_lieu(text) from public, anon;
revoke execute on function rechercher_annuaire(text, numeric, numeric) from public, anon;
revoke execute on function add_place_alias(uuid, text) from public, anon;
grant execute on function normaliser_lieu(text) to authenticated;
grant execute on function rechercher_annuaire(text, numeric, numeric) to authenticated;
grant execute on function add_place_alias(uuid, text) to authenticated;
