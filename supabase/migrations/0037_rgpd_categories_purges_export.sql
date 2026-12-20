-- 0037 — Corrections du dossier RGPD de Stéphane (15/12/2026)
--
-- 1. Absence d'un enfant : motif choisi dans une liste fermée, jamais en
--    texte libre. « Emma est malade » est une donnée de santé (art. 9).
-- 2. Signalement : catégorie fermée côté base (elle ne l'était que dans
--    l'écran) et description bornée à 1 000 caractères (art. 10).
-- 3. Purges automatiques selon le registre proposé par Stéphane. Les
--    durées sont des PROPOSITIONS à valider par le juriste : elles vivent
--    dans app_settings, jamais en dur.
-- 4. Export des données du foyer (droit d'accès et portabilité, art. 15
--    et 20). Fonction security INVOKER : elle s'exécute sous la RLS de
--    l'appelant et ne peut donc rien renvoyer qu'il ne voie déjà.
--
-- Contraintes posées NOT VALID : elles s'appliquent à toute nouvelle
-- ligne sans échouer sur d'éventuelles lignes de test existantes.
--
-- Idempotente.

-- --- 1. Motif d'absence fermé ---------------------------------------------
alter table trip_events drop constraint if exists trip_events_absence_motif;
alter table trip_events add constraint trip_events_absence_motif
  check (kind <> 'absence' or note in (
    'Enfant indisponible',
    'Changement de programme',
    'Enfant pas au rendez-vous',
    'Autre raison'
  )) not valid;

-- --- 2. Signalement : catégorie fermée, description bornée -----------------
alter table reports drop constraint if exists reports_category_fermee;
alter table reports add constraint reports_category_fermee
  check (category in (
    'securite_enfant', 'mauvaise_remise', 'statut_errone',
    'comportement_adulte', 'autre',
    -- Planche 90 : demande d'effacement (art. 17), exécutée par
    -- l'opérateur avec erase_user (0021), jamais automatiquement.
    'suppression_compte'
  )) not valid;

alter table reports drop constraint if exists reports_body_longueur;
alter table reports add constraint reports_body_longueur
  check (length(body) <= 1000) not valid;

-- --- 3. Purges automatiques -----------------------------------------------
insert into app_settings (key, value, description) values
  ('purge_demandes_non_abouties_jours', '90',
   'RGPD : jours après la date du trajet avant suppression d''une demande '
   'refusée, annulée ou expirée (avec ses messages et propositions). '
   'Proposition du dossier RGPD du 15/12/2026, à valider par le juriste.'),
  ('purge_messages_trajet_mois', '6',
   'RGPD : mois après la date du trajet avant suppression des messages '
   'échangés entre deux foyers pour une demande. Proposition du dossier '
   'RGPD du 15/12/2026, à valider par le juriste.'),
  ('purge_notifications_jours', '30',
   'RGPD : jours avant suppression d''une notification. Proposition du '
   'dossier RGPD du 15/12/2026, à valider par le juriste.')
on conflict (key) do nothing;

create or replace function purge_donnees_expirees()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_jours_demandes int := (select (value #>> '{}')::int from app_settings
                            where key = 'purge_demandes_non_abouties_jours');
  v_mois_messages  int := (select (value #>> '{}')::int from app_settings
                            where key = 'purge_messages_trajet_mois');
  v_jours_notifs   int := (select (value #>> '{}')::int from app_settings
                            where key = 'purge_notifications_jours');
  n_demandes int := 0;
  n_messages int := 0;
  n_notifs   int := 0;
begin
  -- Un paramètre absent ou null = pas de purge pour cette catégorie.
  if v_jours_demandes is not null then
    delete from trip_requests r
     using trips t
     where t.id = r.trip_id
       and r.status in ('refuse', 'annule', 'expire')
       and t.scheduled_at < now() - make_interval(days => v_jours_demandes);
    get diagnostics n_demandes = row_count;
  end if;

  if v_mois_messages is not null then
    delete from messages m
     using trip_requests r, trips t
     where m.trip_request_id = r.id
       and t.id = r.trip_id
       and t.scheduled_at < now() - make_interval(months => v_mois_messages);
    get diagnostics n_messages = row_count;
  end if;

  if v_jours_notifs is not null then
    delete from notifications
     where created_at < now() - make_interval(days => v_jours_notifs);
    get diagnostics n_notifs = row_count;
  end if;

  return jsonb_build_object('demandes', n_demandes, 'messages', n_messages,
                            'notifications', n_notifs);
end $$;

revoke execute on function purge_donnees_expirees() from public, anon, authenticated;

select cron.schedule('purge-donnees-expirees', '45 3 * * *',
                     'select purge_donnees_expirees()');

-- --- 4. Export des données du foyer ---------------------------------------
-- security invoker : chaque sous-select subit la RLS de l'appelant.
create or replace function export_mes_donnees()
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'genere_le', now(),
    'profil', (select to_jsonb(u) from users u where u.id = auth.uid()),
    'foyers', (select coalesce(jsonb_agg(to_jsonb(h)), '[]') from households h
                where h.id in (select auth_household_ids())),
    'membres_du_foyer', (select coalesce(jsonb_agg(to_jsonb(m)), '[]') from household_members m
                where m.household_id in (select auth_household_ids())),
    'enfants', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from children c
                where c.household_id in (select auth_household_ids())),
    'activites', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from activities a
                where a.household_id in (select auth_household_ids())),
    'trajets', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from trips t
                where t.household_id in (select auth_household_ids())),
    'demandes_de_place', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from trip_requests r
                where r.requester_household_id in (select auth_household_ids())),
    'hubs', (select coalesce(jsonb_agg(to_jsonb(hm)), '[]') from hub_members hm
                where hm.user_id = auth.uid()),
    'equilibre_entraide', (select coalesce(jsonb_agg(to_jsonb(l)), '[]') from mooves_ledger l
                where l.user_id = auth.uid()),
    'notifications', (select coalesce(jsonb_agg(to_jsonb(n)), '[]') from notifications n
                where n.user_id = auth.uid()),
    'signalements', (select coalesce(jsonb_agg(to_jsonb(s)), '[]') from reports s
                where s.reporter_id = auth.uid())
  )
$$;

revoke execute on function export_mes_donnees() from public, anon;
grant execute on function export_mes_donnees() to authenticated;
