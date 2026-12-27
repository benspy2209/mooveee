-- 0062 — Lot 14 (étape 2) : zone de départ et appels d'itinéraire.
-- - Zone de départ : une COMMUNE (centre public de la commune, jamais un
--   domicile) et un rayon au-dessus d'un minimum adapté au lieu (ville
--   2 km, campagne 5 km, maximum 50 km), avec l'accord explicite du
--   parent (zone_consent_at). Écrite seulement par set_departure_zone,
--   qui arrondit le centre à deux décimales. Jamais exposée aux cercles :
--   les fonctions de cercle choisissent leurs colonnes.
-- - api_calls_monthly : nombre d'appels mensuels au service d'itinéraire.
--   Lecture opérateur uniquement (RLS sans policy, voulu). Écrite par
--   record_api_call, révoquée pour les clients (la fonction Edge appelle
--   avec la clé de service).
-- Aucune instruction destructive. Idempotente.

alter table users add column if not exists zone_commune text;
alter table users add column if not exists zone_lat numeric(6, 2);
alter table users add column if not exists zone_lng numeric(6, 2);
alter table users add column if not exists zone_type text;
alter table users add column if not exists zone_rayon_km numeric(4, 1);
alter table users add column if not exists zone_consent_at timestamptz;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'users_zone_check') then
    alter table users add constraint users_zone_check check (
      zone_commune is null
      or (zone_consent_at is not null
          and zone_type in ('ville', 'campagne')
          and zone_lat is not null and zone_lng is not null
          and zone_rayon_km <= 50
          and zone_rayon_km >= case when zone_type = 'ville' then 2 else 5 end));
  end if;
end $$;

create or replace function set_departure_zone(p_commune text, p_lat numeric,
  p_lng numeric, p_type text, p_rayon numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  if p_commune is null then
    update users set zone_commune = null, zone_lat = null, zone_lng = null,
           zone_type = null, zone_rayon_km = null, zone_consent_at = null,
           updated_at = now()
     where id = auth.uid();
    return;
  end if;
  if p_type not in ('ville', 'campagne') then
    raise exception 'Type de lieu inconnu';
  end if;
  if p_rayon < (case when p_type = 'ville' then 2 else 5 end) or p_rayon > 50 then
    raise exception 'Rayon hors limites pour ce lieu';
  end if;
  update users set zone_commune = left(p_commune, 80),
         zone_lat = round(p_lat, 2), zone_lng = round(p_lng, 2),
         zone_type = p_type, zone_rayon_km = p_rayon,
         zone_consent_at = now(), updated_at = now()
   where id = auth.uid();
end $$;
revoke execute on function set_departure_zone(text, numeric, numeric, text, numeric) from public, anon;
grant execute on function set_departure_zone(text, numeric, numeric, text, numeric) to authenticated;

create table if not exists api_calls_monthly (
  month date not null,
  service text not null,
  calls integer not null default 0,
  primary key (month, service)
);
alter table api_calls_monthly enable row level security;
-- Aucune policy : lecture par l'opérateur en SQL, écriture par la fonction.

create or replace function record_api_call(p_service text)
returns integer language sql security definer set search_path = public as $$
  insert into api_calls_monthly (month, service, calls)
  values (date_trunc('month', now())::date, p_service, 1)
  on conflict (month, service) do update set calls = api_calls_monthly.calls + 1
  returning calls
$$;
revoke execute on function record_api_call(text) from public, anon, authenticated;
