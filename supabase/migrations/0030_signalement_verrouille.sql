-- 0030 — Signalement : l'auteur ne choisit ni le statut ni le hub d'autrui
--
-- reports_insert (0001) ne vérifiait que reporter_id = auth.uid(). Règle
-- du projet (« une policy d'auto-insertion verrouille les colonnes de
-- privilège ») : un parent pouvait créer un signalement directement en
-- statut « resolu » ou « clos », et le rattacher à un hub dont il n'est
-- pas membre. Le statut appartient à la personne qui traite, jamais à
-- l'auteur. Écran de signalement ajouté le 13/12 (planche 54).
--
-- trip_id reste libre : un identifiant de trajet ne donne accès à rien
-- (aucune policy de lecture n'en découle), et un parent doit pouvoir
-- signaler un trajet d'un autre foyer auquel son enfant a participé.
--
-- Idempotente.

drop policy if exists reports_insert on reports;
create policy reports_insert on reports for insert
  with check (
    reporter_id = auth.uid()
    and status = 'ouvert'
    and (hub_id is null or hub_id in (select auth_hub_ids()))
  );
