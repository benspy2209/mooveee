-- 0052 — Lot 2 (étape 2) : la page d'invitation montre le cercle et le
-- trajet demandé, même à un visiteur sans compte.
--
-- Dossier étape 2, lot 2 : « la page d'invitation montre le nom du cercle
-- et le trajet demandé (jour, heure), sans prénom d'enfant ni adresse ».
-- Vérification demandée : ouvrir le lien depuis un téléphone sans compte.
--
-- Seule exception à la règle « anon n'exécute aucune fonction » (0021),
-- tenue volontairement étroite :
-- - il faut le jeton du lien (32 caractères aléatoires, 0038), jamais
--   devinable, et un lien non expiré ;
-- - la fonction ne rend que ce que le message partagé disait déjà : le nom
--   du cercle, le sens, le jour et l'heure, le lieu de l'activité ;
-- - jamais de prénom d'enfant, de nom de parent, de code d'adhésion, de
--   contact, ni « Domicile » (remplacé par rien) ;
-- - un trajet annulé ou passé ne montre que le nom du cercle.
-- L'adhésion elle-même reste derrière la connexion, le pacte et la
-- validation par un responsable (0038).
--
-- Idempotente.

create or replace function share_link_preview(p_token text)
returns table (hub_name text, direction trip_direction, scheduled_at timestamptz, lieu text)
language sql stable security definer set search_path = public as $$
  select h.name,
         t.direction,
         t.scheduled_at,
         nullif(case when t.direction = 'aller' then t.destination_label
                     else t.origin_label end, 'Domicile')
    from share_links l
    join hubs h on h.id = l.hub_id
    left join trips t on t.id = l.trip_id
                     and t.status <> 'annule'
                     and t.scheduled_at > now()
   where length(coalesce(p_token, '')) >= 20
     and l.token = lower(trim(p_token))
     and l.expires_at > now()
$$;

revoke execute on function share_link_preview(text) from public;
grant execute on function share_link_preview(text) to anon, authenticated;
