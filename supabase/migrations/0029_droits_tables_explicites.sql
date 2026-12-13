-- 0029 — Droits sur les tables rendus explicites
--
-- Constat du 13/12/2026 en montant une base locale (`supabase start`) :
-- les migrations 0001 à 0028 ne posent aucun GRANT sur les tables. En
-- production, les droits existent parce que la plateforme Supabase les
-- accordait par défaut à la création du projet (août 2026). Un projet
-- neuf — base locale, projet de démonstration — ne les a plus : chaque
-- lecture renvoie « permission denied » et l'application est inutilisable.
--
-- Cette migration reproduit À L'IDENTIQUE l'état relevé en production le
-- 13/12/2026 (information_schema.role_table_grants) :
--   - authenticated, service_role : tous les droits sur les 34 tables et
--     sur hub_trips_view ;
--   - anon : tous les droits sur les 34 tables, AUCUN sur hub_trips_view.
-- En production, elle ne change donc rien. La sécurité reste portée par
-- la RLS (deny by default, activée sur toutes les tables) : un droit de
-- table sans policy ne renvoie aucune ligne.
--
-- Idempotente : GRANT et REVOKE se rejouent sans erreur.

grant select, insert, update, delete, truncate, references, trigger
  on all tables in schema public to authenticated, service_role;

grant select, insert, update, delete, truncate, references, trigger
  on all tables in schema public to anon;

-- La vue du hub ne s'ouvre qu'aux membres connectés (0024).
revoke all on public.hub_trips_view from anon;
