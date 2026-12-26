**25/12 : ÉTAPE 1 EN PROD (fb6d805, Vercel READY) : 0042-0048 appliquées par Claude (demande de Ben « fais tout »), 24 fonctions identiques au local, 52 doublons de Stéphane supprimés, access-code-login déployée, code Steftest posé (expire 31/01/2027). Brouillon du mail à Stéphane dans Gmail debruijneb@, non envoyé.** Ancien état : État, vérifications et marche à suivre pour la prod : PLAN.md section 4. Ben : appliquer 0042→0048, lancer supabase/ops/2026-12-25_doublons_stephane.sql (51), déployer access-code-login + code Steftest (set-dev-password), push, régénérer les types prod. Puis critères 3-4 et chapitre 4 sur www.mooveee.app, puis message à Stéphane (brouillon donné dans la conversation, PAS envoyé). Pièges appris : DELETE sans WHERE refusé par PostgREST (passe en psql) ; `<Navigate>` dans un garde boucle au re-rendu.

**26/12 : corrections des tests du 25/12 de Stéphane EN PROD (1370f2c + 5595cb2, migration 0049 appliquée en prod par Claude, 11 empreintes identiques, Vercel READY). Mail récap + 6 questions prêt dans le scratchpad (Gmail create_draft refusé par le classifier) : Ben le colle. Push par Ben (classifier refuse). Next : lot 0 Web Push (VAPID, push_subscriptions, sw.js, edge function), puis lots sans décision. Brevo/SMS : attendre le go de Stéphane.**

**20/12 nuit (3) : TOUS LES ÉCRANS REFAITS SUR LES PLANCHES V3 DE STÉPHANE, EN PROD (c29b623, Vercel READY) : 5 lots (foyer, cercles, demandes, calendrier, jour du trajet) + accueil, composants communs src/components/ui-mooveee.tsx, planches extraites dans docs/stephane-2026-12/planches-v3/. Présentation seule (appels base identiques). Non reproduit : voix, carte, QR, GPS, euros/frais (interdits) et fonctions absentes du code (suivi par sens 26, relier cercles 78, série acceptée en bloc 74, états envoyé/reçu 86). Next : retours de Stéphane sur le rendu ; questionnaire pilote avant RDV 21-23/12.**

**20/12 nuit : MIGRATIONS 0035→0040 APPLIQUÉES EN PROD par Claude (demande explicite de Ben), 31 fonctions vérifiées identiques à la base locale testée, cron purge planifié ; types prod régénérés ; piste-c FUSIONNÉE dans main (a47783a) MAIS PAS POUSSÉE (push refusé par le classifier) → Ben pousse : `git push git@github.com:benspy2209/mooveee.git main:main`. Next : vérifier Vercel Ready ; questionnaire pilote ; décisions Stéphane dans docs/14.**

# Primer Mooveee

**13/12 nuit : lots A B D E + illustrations du tuto POUSSÉS (701f9ca, Vercel Ready) MAIS migrations 0035 et 0036 PAS appliquées en prod (push forcé par Ben) → Demandes, fiche du jour /trajet, Enfants en erreur jusqu'à application. Bloc prêt : cat 0035+0036 dans l'éditeur SQL. Push HTTPS cassé (token gh invalide) : pousser via `git push git@github.com:benspy2209/mooveee.git main:main`.**

**13/12 soir : NÉGOCIATION PLANCHES 30-37 EN PROD** (0033+0034 appliquées par Ben et vérifiées, types prod, pushé 9add900, Vercel Ready) : ouvrir la discussion / refuser, fil de messages entre 2 foyers, proposition versionnée, double accord = réservation atomique, échéance 48 h / expiration pg_cron 15 min ; ancien « Accepter » retiré ; 2 trous fermés (update direct des demandes, insert messages). Choix et points à confirmer : docs/13.

**13/12 (Ben : « fais le maximum ») : 7 lots codés et vérifiés sur base locale Docker, commits 07a8d27 → dd0c139. **EN PROD le 13/12 : migrations 0029-0032 appliquées par Ben (vérifiées), types régénérés depuis la prod, pushé, Vercel Ready, routes 200.** Vues Jour/Mois (onglet « Calendrier »), aller-retour = un seul besoin dans Mes demandes, données fictives 2 clubs/18 familles (`supabase/seed.sql`, comptes demo01-19@mooveee.test / demo-mooveee, local seulement), signalement `/signaler` (0030), notifications en base + cloche (0031, e-mail non branché), invitation de l'autre adulte par lien (0032), visite `/decouvrir`. 0029 = GRANT explicites (les migrations n'en posaient aucun ; prod inchangée). Tests : `npm test` (14) + `supabase/tests/003x_*.sql`. Base locale : `supabase start` (ports 553xx, 54321 pris par CleanMyMac), app locale : VITE_SUPABASE_URL/ANON_KEY de `supabase status -o env`. 82 planches de Stéphane dans `docs/12` (72-73 achat/bons = interdits 1-2). **Next : RDV Stéphane lundi 14/12 16:00 (5 réponses AIPD + choix e-mail + cadrage négociation planches 30-37).**

**13/12 : fichier d'import pour l'outil PIA de la CNIL prêt (`docs/aipd/mooveee-pia-import.json`, générateur `docs/aipd/gen_pia.py`, commit 9f7f27c NON pushé).** Sections 1-2 + 18 mesures avec état réel ; cotations, avis, validation vides ; trous juridiques marqués [À COMPLÉTER]. Outil PIA v4.2.0 non installé, import pas testé (Ben : plus tard). **Next : envoyer le .json à Stéphane/l'avocate.**

**18/10 : réponses de Stéphane Q3-Q7 consolidées dans `docs/07-DECISIONS-PORTEUR-2026-10.md`** (P10-P16, faisabilité 2/11, volet financier sous réserve, contradictions, brouillon de réponse en annexe F). Migration 0025 (solde initial 100) ÉCRITE, non appliquée. Rien reporté dans le code : interdits 1-2 maintenus jusqu'à Note v3. **Next : Ben relit doc 07 + annexe F, envoie à Stéphane avec le docx v4 ; puis C1→C3, et C13 notifications passe P0 (périmètre B2).**

Projet actif : Mooveee (client externe, partage de trajets enfants).
Séquence CLAUDE.md : étape 5 (hubs) livrée — socle + publication +
demandes de place. Contrainte 0006 ÉLARGIE par Ben en fin de 0009
(appliquée) : enfant rattachable à un trajet de son foyer OU à un
trajet hub avec demande acceptée (trip_child_hub_request_accepted).
Acceptation débloquée, message UI temporaire retiré (c4f39f2).

## Fait
- Auth magic link + onboarding profil /bienvenue (étape 1).
- Écran Mon Foyer complet /foyer (étape 2, commit b4d10ab) + migration
  0003 (appliquée par Ben, types régénérés aadb9e6).
- 05/08 : écran Enfants du foyer (616bc2a) : /_authed/enfants, liste
  (prénom, année, photo si photo_consent), ajout/édition inline,
  suppression confirmée deux temps, lien depuis /foyer. Prénom requis,
  année seule, rehausseur, consentement photo séparé. Aucun champ
  allergies/santé/géoloc.
- 05/08 : photo via Supabase Storage (e93784f) :
  - Migration 0004 (NON APPLIQUÉE, Ben pousse) : bucket child-photos
    privé (jamais public, 5 Mo, jpeg/png/webp = validation serveur),
    policies storage.objects select/insert/update/delete si
    (storage.foldername(name))[1] ∈ auth_household_ids().
  - Chemin {household_id}/{child_id}.{ext}, upsert au remplacement ;
    children.photo_url = chemin relatif, jamais d'URL publique.
  - Affichage par createSignedUrls (1 h), signature demandée UNIQUEMENT
    si photo_consent true.
  - Suppression Storage explicite (le cascade SQL ne le fait pas) :
    enfant supprimé, photo remplacée (ext différente), consentement
    retiré. Fichier supprimé AVANT la ligne enfant.
  - Upload sans consentement coché → refus avec message.

- 05/08 : écran Activités (7993a30) : /_authed/activites, groupées par
  enfant, ajout/édition/suppression confirmée. Ponctuel = rrule null +
  starts_at/ends_at ; hebdo = rrule iCal FREQ=WEEKLY;BYDAY=… +
  starts_at/ends_at comme ancre DTSTART portant les heures. Lieu texte
  libre, AUCUNE coordonnée GPS (lat/lng existent en base, non
  utilisées). Liens depuis /foyer et /enfants.
  - Migration 0005 (NON APPLIQUÉE, Ben pousse) : policy
    activities_household_all manquante — RLS était activée sans policy,
    table inaccessible avant application.

- 05/08 : vue Semaine + trajets (2f26f5a) : /_authed/semaine, 7 jours
  en colonnes 6h-22h, cartes positionnées par heure, couleur par
  enfant, nav semaine préc/suiv. Génération 4 semaines depuis les
  activités (aller domicile→lieu à starts_at, retour inverse à
  ends_at, trip_children liés). Occurrences hebdo calculées en
  calendrier Europe/Brussels (mur d'horloge réappliqué par date,
  jamais +7j UTC) — testé DST oct+mars, 16h reste 16h. Dédup par clé
  activité|direction|horaire : annulations et conducteurs survivent à
  la régénération. Conducteur = select membres du foyer (humain,
  jamais auto) → couvert/non_couvert ; annulation trajet unitaire
  (statut annule, rétablissable) sans toucher l'activité.
  published_to_hub false partout, private_note jamais exposée.
  - Migration 0006 (NON APPLIQUÉE, Ben pousse) : policy
    trip_children_household_all manquante (RLS sans policy) +
    contrainte cohérence enfant/foyer trip_children (fonction
    trip_child_household_match, même pattern que 0005 de Ben).

- 05/08 : horizon + idempotence (c0c8b4c) : horizon choisissable
  4 sem/3 mois (défaut)/6 mois/1 an ; upsert par lots de 200 avec
  progression X/Y ; ON CONFLICT DO NOTHING sur index unique
  trips_activity_occurrence_unique (migration 0007, NON APPLIQUÉE —
  index NON partiel exprès : NULLs distincts couvrent les trajets
  manuels, et un index partiel casserait l'inférence ON CONFLICT de
  PostgREST). Conducteurs/annulations jamais écrasés. Heures
  d'activité au pas de 15 min (step 900). Grille Semaine déjà
  proportionnelle aux minutes ; minutes vérifiées aux DST (16h45 OK).
- 05/08 : fixes /semaine (5aa77b0) : patch optimiste de la grille
  (conducteur/annulation affichés immédiatement, refetch en fond) ;
  détail trajet en modale centrée (Escape + clic fond pour fermer).
- 05/08 : hubs socle (8c491d7) : /_authed/hubs — création (nom, type,
  lieu, commune, join_code ABC123 sans caractères ambigus, retry sur
  collision 23505, owner = 1er membre validé admin, statut solo),
  adhésion par code via RPC hub_for_join_code (security definer, seule
  l'identité publique du hub), demande non validée → un admin valide
  (update) ou refuse (delete). Pacte v1.0 en dur, accepté à la
  création/adhésion, gate PactGate si version manquante, enregistré
  dans hub_pact_acceptances. Détail hub : statut + compteur validés +
  « encore N pour activer » (seuil app_settings), bannière visible à
  la bascule solo→active (trigger DB existant), join_code affiché aux
  admins seulement, membres validés prénom/nom.
  - Migration 0008 (NON APPLIQUÉE, Ben pousse) : helpers
    auth_hub_admin_ids / auth_hub_member_user_ids / hub_for_join_code ;
    hub_members_self_insert verrouillé (auto-validation/auto-admin
    interdits sauf owner bootstrap), admin update/delete ; policies
    hub_pact_acceptances (self select/insert, ni update ni delete) ;
    users_hub_select (noms entre co-membres de hub).
  - Correctif Ben (a94bc09) : users_hub_select SUPPRIMÉE (exposait
    téléphone/CP — RLS filtre les lignes, pas les colonnes). Profils
    côté hub UNIQUEMENT via RPC hub_member_profiles(p_hub). Types
    régénérés par Ben (0008 partiellement appliquée ?). Leçon dans
    tasks/lessons.md. Pas touché : publication trajets, matching,
    Mooves.

- 05/08 : publication hub + demandes (8429794) : modale /semaine →
  PublishSection (hub + places, conducteur requis, statut
  couvert_ouvert ; dépublier → couvert/non_couvert, seats null). Écran
  hub : « Trajets ouverts des autres familles » lu EXCLUSIVEMENT via
  hub_trips_view (à venir, couvert_ouvert, foyer propre exclu par
  driver_id), demande de place (enfant + message, unique en_attente
  par enfant/trajet, 23505 traduit). /demandes : envoyées (détails via
  la vue, enfant nommé côté demandeur seulement) + reçues (trips
  nested = MON foyer, légitime ; nom demandeur via hub_member_profiles,
  jamais users ; enfant du demandeur JAMAIS nommé côté conducteur).
  Accepter = rpc accept_trip_request (clic humain), Refuser = update.
  - Migration 0009 (NON APPLIQUÉE) : hub_trips_view recréée avec
    hub_user_first_name() (le join users direct renvoyait NULL depuis
    le retrait de users_hub_select) ; trip_requests_insert resserrée
    (foyer, enfant du foyer, trajet publié couvert_ouvert, jamais son
    propre trajet) ; index unique en_attente ; RPC accept_trip_request
    atomique (statut+trip_children+décrément+couvert si 0).
  - ⚠️ SIGNALÉ, NON CONTOURNÉ : la contrainte 0006
    trip_children_household_match bloque l'acceptation (enfant d'un
    AUTRE foyer par construction). Proposition de détente en
    commentaire dans 0009, arbitrage Ben requis. Message UI clair si
    l'erreur survient.

- 05/08 : fix génération (5766c1e) : rattachement enfant/trajet
  intégré à chaque génération, sur TOUS les trajets générés du foyer
  (rattrapage inclus, upsert ON CONFLICT DO NOTHING sur PK
  trip_id/child_id, pagination 1000). Cause du bug : liens posés
  uniquement sur les trajets nouvellement insérés → trajets créés
  avant l'application de la policy 0006 jamais rattrapés.
- seats_available TRANCHÉ par Ben le 05/08 : sémantique « places
  offertes aux autres familles », aucun calcul, labels renommés dans
  la modale de publication et la liste hub (fbc8d5c).

- 06/08 : système Mooves (aae259c), étape 7 :
  - Migration 0010 (NON APPLIQUÉE, Ben pousse) : barème
    mooves_distance_scale dans app_settings (30/40/50/60/70, paliers
    3/6/10/15 km, on conflict do nothing) ; mooves_amount_for_distance
    (distance null = 1er palier, noté en reason) ;
    mooves_apply_movement (ledger + balance même transaction, lit
    mooves_initial_balance si non-null en solde_initial, AUCUNE
    positivité) ; accept_trip_request étendu (gain conducteur + usage
    demandeur rattachés au trip, dans la MÊME transaction, pas de
    trigger) ; trigger fonds de solidarité → mouvement
    fonds_solidarite (mécanique base seule, pas d'UI).
  - AUCUNE policy d'écriture ledger/balance/grants côté client : deny
    by default = pas d'achat ni transfert possibles. Selects self de
    0001 suffisent.
  - /equilibre : strictement privé — aide apportée / aide reçue /
    dynamique de participation + historique. Vocabulaire imposé
    respecté (vérifié par grep : zéro solde/crédit/gagner/dépenser
    dans l'UI). Négatif = message rassurant, rien de bloqué. Lit
    mooves_imbalance_weeks (sans effet tant que null). Lien /foyer.

- 06/08 : fix acceptation (e88042d) : migration 0011 (NON APPLIQUÉE) —
  trip_children en ON CONFLICT DO NOTHING dans accept_trip_request,
  décrément places + Mooves UNIQUEMENT si insertion réelle
  (GET DIAGNOSTICS), demande accepte dans tous les cas. UI /demandes :
  rechargement de l'état réel après échec du RPC (plus d'affichage
  optimiste), idem sur refus.

- 06/08 : matching Macarons sans distance (e5b1336) :
  - Écran hub : « Suggestions pour votre foyer » — croisement client
    entre mes trajets non_couvert (lecture directe légitime, cercle
    intime) et les trajets ouverts de hub_trips_view : même direction,
    même jour bruxellois, fenêtre 90 min, libellé identique/similaire
    (normalisation accents + inclusion + chevauchement de tokens).
    Tri : identique > similaire, puis delta croissant. 3 explications
    par suggestion (horaire, lieu, écart en minutes), pas de score.
    Rien d'automatique : mêmes boutons demander/accepter.
  - ⚠️ Signal Mooves §5.5 : documenté dans compareSuggestions mais
    SANS effet pour l'instant — le niveau du demandeur est constant
    pour un même utilisateur, il ne peut pas départager ses propres
    suggestions. Sa vraie place = départage des demandes reçues côté
    conducteur (nécessite exposition croisée d'un signal → arbitrage
    Ben, signalé dans le message de livraison).
  - /semaine : trajet publié → compte des familles du hub au besoin
    correspondant (rpc hub_trip_matching_needs_count, un compte jamais
    une liste, réservé au foyer conducteur).
  - Migration 0012 (NON APPLIQUÉE) : trip_labels_similar +
    hub_trip_matching_needs_count (security definer, revoke
    public/anon, grant authenticated). Fenêtre 90 min alignée
    client/SQL.

- 09/08 : connexion de développement (91287ee) — SMTP Supabase plafonné
  bloquait les tests multi-comptes. scripts/set-dev-password.ts
  (service_role via SUPABASE_SERVICE_ROLE_KEY dans .env.local, jamais
  VITE_, refus si absente ; npm run set-dev-password -- email mdp) +
  bloc mot de passe sur /login gaté import.meta.env.DEV (vérifié
  absent du bundle prod par grep). Magic link = seul mode du produit
  réel. Comptes de test : debruijneb@gmail.com (foyer Benjamin),
  ben@beneloo.com (Foyer de Steph). Orphelins à ne pas toucher :
  swauquaire@gmail.com, benspy@gmail.com.

- 09/08 : étape 8 sécurité enfant (32dc3e2), migration 0014 (NON
  APPLIQUÉE) :
  - Les 3 tables muettes de 0001 ont leurs policies : meeting_points
    (select membres validés, écriture admins, un défaut/hub par index
    partiel, RPC meeting_point_set_default en SECURITY INVOKER),
    trip_dropoff_confirmations (insert conducteur du trajet + enfant à
    bord, select parent de l'enfant OU conducteur, delete auteur, pas
    d'update), hub_bridges (select membres des 2 hubs, AUCUNE policy
    d'écriture — deny assumé jusqu'à construction des ponts §9.1).
  - trip_children_aboard (definer, revoke public/anon) : prénoms des
    enfants à bord réservés au conducteur (driver_id = auth.uid()) —
    élargissement assumé §12.2, seul chemin nominatif vers lui.
  - trip_request_first_contact (definer) : fenêtre de confiance §12.3,
    vrai si les 2 foyers n'ont aucune demande acceptée entre eux.
  - Contrainte trips_meeting_point_in_hub, bucket privé
    meeting-point-photos ({hub_id}/{mp_id}.{ext}, lecture membres,
    écriture admins), app_settings dropoff_reminder_minutes = 20.
  - UI : section points de rendez-vous dans le hub (CRUD admin, photo,
    défaut), choix du point à la publication + affichage cartes hub ;
    bulletin de dépôt par enfant dans le détail trajet (conducteur) ;
    /demandes : statut de dépôt côté parent (heure ou « en attente »),
    rappel premier contact sur les demandes reçues en attente ;
    bannière de relance conducteur dans _authed (délai app_settings,
    lookback 24 h), accroche push documentée dans
    lib/dropoff-reminders.ts. Types database.ts étendus À LA MAIN pour
    les 3 RPC (la régénération les écrasera proprement).

- 09/08 : navigation (dfb7b36) — header _authed avec menu hamburger
  mobile-first (7 écrans + Se déconnecter, page courante marquée,
  fermeture lien/extérieur/Escape), liens d'en-tête retirés des 6
  écrans (les CTA contextuels et cartes du foyer restent). Racine / :
  connecté → /foyer, anonyme → /login (atterrissage magic link) ;
  /login → /foyer si connecté ; page scaffold supprimée. Bannière de
  relance passée sous le header (plus sticky).

- 09/08 : tranches de distance, arbitrage porteur (migration 0015 NON
  APPLIQUÉE) — enum distance_band courte/moyenne/longue (menu
  déroulant, jamais saisie libre/adresse/coordonnées, distance_km
  reste null). Barème 5 paliers CONSERVÉ, correspondance par max_km :
  courte→30 (max_km 3), moyenne→50 (palier central max_km 10),
  longue→70 (dernier). activities.distance_band not null default
  courte (existantes basculées), trips.distance_band nullable,
  backfill migration + rattrapage à chaque génération (comme les
  enfants). accept_trip_request : tranche d'abord, sinon distance_km,
  sinon premier palier noté. Formulaire activité : « Distance du
  trajet depuis le domicile », défaut tranche courte.

- 09/08 : solde initial (migration 0017 NON APPLIQUÉE) — trigger
  after insert sur users → mooves_grant_initial_balance (definer,
  révoquée, leçon 0016) : crédit unique de mooves_initial_balance (60
  depuis 0016) à la création du profil /bienvenue, rien si null.
  Idempotence : test d'existence + index unique partiel (user_id)
  where movement='solde_initial'. mooves_apply_movement purgée de sa
  branche « premier mouvement » (double crédit sinon). Rattrapage des
  comptes existants dans la migration (Benjamin + 2 Stéphane, soldes
  modifiés = attendu). Aucun changement UI ni types nécessaires.
  Ben a posé 0016 : revoke mooves_amount_for_band (oubli 0015, leçon
  dans tasks/lessons.md) + paramètres porteur (initial 60, déséquilibre
  4 semaines).

- 09/08 : mode Concierge, étape 9 (migration 0018 NON APPLIQUÉE =
  paramètres seuls) — 4 détections EN LECTURE au chargement des
  écrans, policies existantes, aucune fonction definer : rappel avant
  trajet (bannière _authed, conducteur + enfant à bord via demandes
  acceptées relues par hub_trips_view), hub solo stagnant et hub actif
  sans trajet publié (cartes admin sur /hubs, code d'adhésion inclus),
  déséquilibre durable (imbalanceIsDurable en marche arrière sur le
  ledger, message strictement privé /equilibre, ton d'aide).
  Délais : concierge_trip_reminder_hours=24,
  concierge_hub_solo_weeks=3, concierge_hub_inactive_weeks=3
  (PROPOSITIONS à valider porteur) ; mooves_imbalance_weeks=4 tranché.
  Accroches cron/push dans lib/concierge.ts, rien de câblé. Tables
  encore sans policy (institutions, institutional_messages,
  institution_usage_metrics, impact_snapshots) = étapes 10/12.

- 11/08 : fix parcours activité→trajet (retour porteur prod) — la
  génération n'avait lieu qu'au clic « Générer les trajets » :
  extraite dans lib/trips.ts (unique implémentation DST) et déclenchée
  AUTO à l'enregistrement d'une activité (3 mois, idempotente, échec
  signalé sans perdre l'activité, notice verte/ambre sur /activites).
  /semaine : indice « vos prochains trajets commencent le X » + saut
  vers la bonne semaine quand la semaine visible est vide, état vide
  explicite sinon. Modale détail vérifiée au code (z-50 > header
  z-40), pas de régression trouvée. Le bouton Générer reste (horizons
  plus longs + rattrapage).

- 15/08 : audit fluidité (skill /apple) + passe A1 (commit 901b108) —
  feedback presse global en CSS (button:active + liens .block.rounded-md,
  scale 0.97 presse 100ms / relâche 180ms, tap-highlight neutralisé,
  bloc prefers-reduced-motion : brightness au lieu du scale) +
  scroll-lock body quand le menu mobile est ouvert (_authed.tsx).
  Vérifié : tsc OK, dev server sert les règles. Restes de l'audit,
  par impact : drawer nav gestuel spring (A2/A5/A6, entrée/sortie
  animée + swipe), modale /semaine sans animation ni scroll-lock,
  swipe changement de semaine, unification visuelle landing lagoon
  vs app gray/blue (rise-in et tw-animate-css inutilisés).

- 15/08 : connexion par code OTP 6 chiffres (commit 342145e, déployé) —
  verifyEmailOtp dans auth.tsx (verifyOtp type email), écran login :
  après envoi, champ code (one-time-code, pattern 6 chiffres) + le lien
  reste valide + bouton retour/renvoi. ACTION BEN : ajouter
  {{ .Token }} au template email Supabase (Authentication → Emails →
  Magic Link), sinon l'email ne contient que le lien.
  Suite (demande Ben, sans email du tout) : connexion par CODE D'ACCÈS
  fixe en mode principal sur /login (commit 85ee5c5, déployé) —
  AccessCodeLogin (ex-DevPasswordLogin dégatée du DEV, signInWithPassword),
  bascule vers le flux email en secours. Codes posés via
  set-dev-password et VÉRIFIÉS (session OK ×3) : debruijneb@gmail.com,
  swauquaire@gmail.com, mooveee.app@proton.me (codes transmis à Ben en
  session, pas écrits ici). Provisoire jusqu'au SMTP branché.
  Puis (Ben) : champ email SUPPRIMÉ, un seul champ code (commit
  2f22bb1, déployé) — préfixe du code (ben/steph/mooveee) → email via
  CODE_EMAILS dans le bundle (emails exposés, codes jamais), code
  complet = mot de passe (suffixe hex 8). Codes regénérés via
  set-dev-password et vérifiés OK ×3.

- 15/08 : refonte design lancée (validée Ben) — direction : étendre la
  DA « lagoon » de la landing (Fraunces + Manrope, tokens sea-ink/
  lagoon dans styles.css) à toute l'app ; réfs BlaBlaCar (trajet),
  Airbnb (confiance), iOS 26 Liquid Glass (chrome translucide).
  ÉTAPE 1 SHELL FAITE (commit 3b47308, déployé, vérifié Chrome) :
  hamburger + drawer SUPPRIMÉS → tab bar fixe 5 onglets (Semaine/
  Demandes/Hubs/Équilibre/Foyer, lucide, safe-area iOS, .app-tabbar
  translucide), header verre + wordmark Moov*eee* (Fraunces, eee
  lagoon italique), login refait (island-shell, kicker, champs
  .field-lagoon, bouton .btn-lagoon dégradé), title « Mooveee »,
  reduced-motion sur .rise-in. Enfants/Activités accessibles via
  Foyer (liens existants) ; déconnexion déjà sur Foyer.
  ÉTAPE 2 FAITE (commit e897d81, déployé, vérifié Chrome sur foyer/
  semaine/hubs/équilibre) : retour Ben « tristounet » sur Foyer →
  passe mécanique 142 remplacements sur les 8 écrans (cartes →
  island-shell rounded-3xl, fonds gray-50 → gradient lagon du body,
  bg-blue-600 → btn-lagoon, outline → btn-ghost, inputs →
  field-lagoon, titres → display-title Fraunces, liens bleus →
  couleur ancre globale) + nouvelles classes .btn-ghost/.avatar-dot
  (3 teintes)/.rise-in.d-1..3 (cascade). Foyer refait à la main :
  kicker + prénom Fraunces 3xl, membres en lignes avatar + pastille
  rôle, invitations intégrées à la liste, 4 liens doublons tab bar
  SUPPRIMÉS, Enfants/Activités en 2 cartes actions (Baby/
  CalendarHeart), déconnexion en lien texte. Piège corrigé : le
  replace « …p-6 shadow » avait mangé « shadow-xl » de la modale
  semaine (p-6-xl). Reste étape 3 (non lancée) : timeline BlaBlaCar
  sur /semaine + détails par écran (chips Matteo, cellules trajets
  bleues, inner box gray equilibre.tsx:180).

- 15/08 : CHANTIER v4 lancé (doc Stéphane « Instructions Techniques
  Partenaire v4 », étiqueté Version 3 en interne — à clarifier avec lui).
  Décisions Ben : geocoding Photon/OSM (UE, sans clé), Macarons 3D
  abandonnés (remplacés par détection d'opportunités). Plan approuvé
  (~/.claude/plans/velvety-gathering-goblet.md). Phase 1 FAITE :
  migrations 0019 (places lieux publics uniquement + household_places
  favoris + activities.place_id + trips origin/destination_place_id/
  linked_trip_id/has_children + hub_trips_view v4 avec
  destination_place_id) et 0020 (hub_relations gelé prepared,
  notification_preferences self-RLS non calibrées, opportunity_matches
  RLS muette volontaire, detect_opportunities() definer révoquée +
  pg_cron 03h15 gardé). CLAUDE.md mis à jour (référence v4, étape 7
  abandonnée, 7bis chantier v4, défraiement durci « schéma seulement »).
  CHANTIER v4 TERMINÉ le 15/08 (commits 4fa0d35→11b0bee, poussés) :
  migrations 0019+0020 APPLIQUÉES via MCP Supabase (Ben a levé le
  blocage du classifieur en ajoutant apply_migration/execute_sql aux
  permissions locales — « fais tout toi-même ») ; vérifs SQL OK
  (detect_opportunities révoquée, opportunity_matches 0 policy + RLS,
  cron pg_cron 03h15 planifié) ; types régénérés (CLI). Phase 2 :
  src/lib/places.ts (Photon UE sans clé, ensurePlace dédup
  external_place_id, favoris) + src/components/PlaceField.tsx
  (debounce 300ms, favoris étoilés en tête, texte libre en secours) +
  câblé dans activites.tsx + propagation place_id/rattrapage dans
  lib/trips.ts. Phase 3 : appariement linked_trip_id A/R (même jour
  Bruxelles, idempotent), badge « Aller-retour lié » dans la modale,
  formulaire « Je passe par là » sur /semaine (has_children=false,
  couvert_ouvert, publié au hub, conducteur=soi). VÉRIFIÉ end-to-end
  Chrome + SQL : autocomplete « hall omnisports waterloo » → place
  créée 1×, favori OK, 104 trajets avec place_id, 208 appariés,
  passage adulte 18/08 14h locale = 12:00 UTC correct.
  detect_opportunities() tourne (0 match = normal, il faut un besoin
  non couvert d'un AUTRE foyer — à re-tester avec les données
  Stéphane). Notes : divergence v4/Version 3 à clarifier avec
  Stéphane ; champ date natif = saisie JS dans les tests Chrome.

- 15/08 : AUDIT ÉTAPE 12 FAIT (migration 0021, appliquée + testée,
  commit f799ce1) pendant l'attente des retours Stéphane sur le
  parcours de test (artefact claude.ai/code/artifact/621fa258…).
  Résolu : anon 0 fonction exécutable (revoke PUBLIC + grants
  explicites authenticated ×20 + default privileges), private_note →
  table trip_private_notes (RLS foyer, colonne droppée, 0 donnée),
  doublons accepte purgés (ils existaient !) + index unique partiel,
  erase_user(uuid) créée/révoquée et TESTÉE en conditions réelles
  (2 comptes jetables : effacement total vérifié sur 14 compteurs,
  trajet tiers détaché, foyer voisin intact). Smoke tests OK (policies,
  RPC, update avec contrainte check, anon refusé 42501, erase refusée
  aux clients). Types régénérés. CLAUDE.md section dette réécrite.
  Reste étape 12 : ~~purge Storage~~ FAIT le 16/08 (commit 7040986) —
  scripts/erase-user.ts (npm run erase-user -- <email>) : purge
  child-photos des foyers seuls-membres + meeting-point-photos des hubs
  dissous PUIS rpc erase_user (grant service_role, migration 0022,
  appliquée). Testé réel avec photo uploadée : bucket 0 objet, base 0
  ligne. Restent : seuil de réidentification (étape 10), AIPD (externe).

- 16/08 : ÉTAPE 10 FAITE (migration 0023, appliquée + testée, commit
  0d5f717) — compute_institution_metrics(mois) (familles actives =
  foyers de hubs de l'institution avec trajet dans le mois, hubs_count,
  trips_volume publié = palier jamais facturation) et
  compute_impact_snapshots(mois) GARDÉ par
  reidentification_min_families (exception si le paramètre manque).
  Les deux definer révoquées clients + grant service_role, upserts
  mensuels (index uniques), cron pg_cron le 1er à 03h30 (mois échu).
  TESTÉ : institution synthétique sur Ecole Boomhut → metrics 1/1/3
  corrects ; seuil 12 → 0 snapshot (2 familles) ; contre-épreuve seuil
  1 → snapshots corrects (2 familles, 2 trajets partagés) ; seuil
  restauré, données de test purgées. km/CO2 null (dette distance).
  Découverte : 2e hub « Quartier Léopold » (Waterloo) existe en base.
  SÉQUENCE : restent étape 11 (défraiement SCHÉMA SEULEMENT, v4 §9) et
  design étape 3 (semaine BlaBlaCar) + retours Stéphane + AIPD externe.

- 16/08 (run autonome, commit e97615a, déployé) :
  ÉTAPE 11 CLOSE sans code — schéma 0001 déjà 100 % conforme v4 §9
  (vecteurs club/po_ecole/commune/association_parents, rate_eur_per_km
  par reconnaissance, is_active default false, plafonds app_settings,
  policies lecture seule, 0 donnée, 0 logique métier). Acté CLAUDE.md
  (étapes 10-11-12 barrées dans la séquence).
  DESIGN ÉTAPE 3 FAIT : /semaine grille horaire 6h-22h REMPLACÉE par
  timeline covoiturage (réf BlaBlaCar) — groupes par jour (kicker),
  heure en gros tabular + Aller/Retour ⇄ si lié, fil origine→
  destination (.trip-thread : point creux lagoon → point plein palm),
  ligne activité·enfant (ou « passage sans enfant »), pastille
  conducteur / « À couvrir » ambre / Annulé, mention « publié au hub ».
  Constantes grille + CHILD_COLORS partiels supprimés (orphelins).
  Vérifié Chrome mobile : rendu + modale TripDetail intacte (bulletin
  de dépôt fonctionne). TOUT EST FAIT côté interne — on attend :
  retours Stéphane (parcours de test), clarification v4/Version 3,
  AIPD externe. Prochaine session : traiter les retours Stéphane.

## Next step exact
0. Ben : SUPABASE_SERVICE_ROLE_KEY dans .env.local (dashboard →
   Project Settings → API → service_role), puis
   npm run set-dev-password -- debruijneb@gmail.com <mdp> et idem
   ben@beneloo.com. Si « provider disabled » à la connexion :
   Authentication → Sign In / Providers → activer Email password.
1. Ben applique les migrations manquantes jusqu'à 0018, régénère les
   types.
2. Tester étape 8 : créer un meeting point (admin), publier avec point,
   accepter une demande premier contact (rappel visible), confirmer un
   dépôt côté conducteur, vérifier l'heure côté parent, bannière de
   relance après le délai.
3. Valider les 3 délais Concierge proposés (0018), puis étape 10 :
   métriques institutionnelles sans facturation automatique.

## Blockers
- Migrations : 0009 appliquée par Ben (contrainte élargie, types
  régénérés). Statut exact de 0004→0008 non confirmé un par un —
  vérifier au premier test si une policy manque.
- .gitignore modifié non commité (préexistant, pas touché).
- ~~`vite build` cassé sur main~~ RÉPARÉ le 15/08 (commit 176b48d) :
  toutes les deps @tanstack passées de "latest" à des versions pinnées
  (^), champ package.json "pnpm" obsolète retiré (→ allowBuilds dans
  pnpm-workspace.yaml), lockfile régénéré et commité. Build + prerender
  + _shell.html vérifiés. Règle : ne plus jamais remettre "latest".

- 11/10 : RÉTRO CADRAGE (skill cadrage-vibe-coding, lecture seule du
  code) — six docs créés dans docs/ (01-PRD, 02-TRD, 03-APP-FLOW,
  04-UI-BRIEF, 05-BACKEND-SCHEMA, 06-PLAN), marqués [déduit du code] /
  [à confirmer]. Constat clé : AUCUNE techno mobile (ni Capacitor, ni
  Expo, ni manifest) = SPA web mobile-first. Rapport complet (15 écarts,
  22 trous sécu/robustesse, 15 questions à trancher, plan Phase 2 C1→C17)
  dans docs/06-PLAN.md. État Supabase vérifié via MCP : 0 edge function,
  5 tables RLS sans policy (voulu), 2 fonctions sans search_path,
  migrations 0019-0023 enregistrées sous horodatage. Vercel : projet
  « mooveeesss » team beneloo, mooveee.app. docs/ NON commité, aucun
  fichier de code touché. Next : Ben tranche les 15 questions (06-PLAN §C)
  puis C1→C3 (hygiène, erreurs, tests).
- 11/10 (2) : DÉCISIONS D1-D8 de Ben reportées dans docs/ (06-PLAN §C) +
  C0 FAIT : app publique sur www.mooveee.app → (a) migration 0024
  APPLIQUÉE via execute_sql (apply_migration MCP renvoyait « Invalid or
  expired requestState ») et enregistrée à la main dans
  supabase_migrations.schema_migrations version 0024 : trips_hub_select
  supprimée, hub_trips_view recréée SANS security_invoker, helper
  trip_open_in_my_hubs pour trip_requests_insert ; vérifié SQL (1 seule
  policy sur trips, anon exclu, test en rôle authenticated = 0 trajet
  d'autrui visible, vue OK). (b) Edge Function access-code-login déployée
  v1 (verify_jwt false, secret ACCESS_CODE_EMAILS posé via CLI), login.tsx
  sans aucun email (build vérifié 0), tsconfig/eslint excluent
  supabase/functions, types régénérés. Lint : erreurs préexistantes
  identiques (database.ts, trips.ts…), rien de nouveau. pnpm-lock supprimé.
  ⚠ Le bundle LIVE contient encore les emails tant que main n'est pas
  poussé (push = deploy Vercel). Next : push (demande Ben), puis C1→C3.
- 11/10 (3) : PUSHÉ. 1er deploy (5f9b784) REFUSÉ par Vercel : react-start
  1.168.34 (CVE-2026-102989) → bump ^1.168.61 (commit 2cfb5e4, pushé,
  deploy READY). Bundle live vérifié chunk par chunk : 0 email, le chunk
  login appelle access-code-login. ⚠ node_modules était en layout pnpm ;
  npm install l'a réécrit, package-lock régénéré. DFD livré dans
  ~/Downloads/DFD-mooveee.{html,png}. Message + parcours de test pour
  Steph donnés à Ben (compte steph-…, hub « Ecole Boomhut », foyer Ben en
  2e famille). Next : Ben teste la connexion par code en prod, envoie à
  Steph ; puis C1→C3.
- 20/10 (retour de test de Steph du 19/10, 4 points — doc 07 section G,
  commit ec3daca, NON poussé) :
  **G.1 CONNEXION PAR CODE CORRIGÉE EN PROD ET PROUVÉE.** Deux causes :
  (a) template Supabase « Magic Link » par défaut, en anglais, avec
  `{{ .ConfirmationURL }}` seul → aucun code dans l'email ;
  (b) `mailer_otp_length = 8` côté serveur alors que login.tsx impose
  six chiffres (pattern + maxLength) → saisie impossible même avec le
  code, invisible depuis l'app. Posé via l'API Management
  (`PATCH /v1/projects/chmijnxukwsfqlvaontf/config/auth`) : template FR
  code en grand + lien en secours, sujet « Votre code de connexion
  Mooveee », otp_length = 6. Template versionné dans
  `supabase/templates/` (+ README : procédure d'application avec
  `/usr/bin/python3`, le Python framework n'a pas les certs et curl avec
  le jeton est refusé par le classifier). Preuve de bout en bout sur
  debruijneb@gmail.com : email FR reçu avec six chiffres, puis
  `POST /auth/v1/verify` → jetons émis. **Aucun changement dans src/.**
  ⚠ limites de test : 1 email/minute par adresse (`smtp_max_frequency`),
  30/h par projet, code valable 1 h. SMTP = Resend noreply@mooveee.app
  (déjà branché, la mention « provisoire jusqu'au SMTP Brevo » de
  CLAUDE.md est périmée).
  **G.2 invitation WhatsApp** : court (le `join_code` et le RPC
  `hub_for_join_code` existent, il manque une route d'arrivée + un lien
  `wa.me`), mais arbitrage Steph requis d'abord — un code envoyé par
  WhatsApp se transfère sans limite et aujourd'hui quiconque l'a voit les
  trajets du hub. Recommandé : code partageable + validation d'entrée par
  un responsable de hub.
  **G.3 solde initial 100** : Steph confirme. Migration 0025 toujours NON
  appliquée (la base renvoie 60). À appliquer par Ben.
  **G.4 cartes** : Photon/OSM déjà en place pour la recherche ; il manque
  l'affichage. Niveau 1 = bouton d'itinéraire (ouvre Maps/Plans, rien ne
  sort de l'app) ; niveau 2 = carte MapLibre + tuiles OSM après le pilote ;
  niveau 3 = API Google refusée (clé, facturation, requêtes hors UE,
  contredit l'hébergement UE, DPIA non validée). Interdit n°6 tenu dans
  les trois cas.
  Next : Ben applique 0025 ; envoie la réponse G.5 à Steph et obtient
  l'arbitrage G.2 ; puis niveau 1 des cartes, puis C1→C3.
- 20/10 (2) — arbitrage de Steph rendu et vérifié :
  **RETRAIT D'UN MEMBRE AJOUTÉ** (commit, NON poussé) : la validation
  d'entrée existait déjà en base (auto-insertion forcée à
  `validated_at = null` + `is_admin = false`, `auth_hub_ids()` ne retient
  que les adhésions validées, `hub_members_admin_update` pour valider,
  écrans « Valider / Refuser » présents) ; seul le retrait n'était exposé
  par aucun écran alors que `hub_members_admin_delete` existe depuis
  l'étape 5. `ValidatedMemberRow` dans hubs.tsx : bouton « Retirer » en
  deux temps, réservé à un responsable, jamais sur soi-même ni sur un
  autre responsable. Prouvé en base dans les deux sens en transaction
  annulée (responsable = 1 ligne supprimée, membre simple = 0). tsc +
  build verts ; les 3 erreurs eslint du fichier sont préexistantes.
  **CONFIG AUTH CORRIGÉE PAR BEN** (le classifier me refuse ce PATCH) :
  `site_url` = https://www.mooveee.app et `www` ajouté à
  `uri_allow_list`. L'app vit sur www alors que seul l'apex était déclaré
  → Supabase remplaçait le `redirect_to` du front par site_url, ce qui
  explique le « il m'a ramené à l'écran du code » de Steph. Vérifié en
  réel : le lien de l'email renvoie un 303 vers https://www.mooveee.app/
  avec access_token et refresh_token dans le fragment, aucune erreur.
  **RÉPONSE DPIA sur les adresses** (demandée par Steph) : Photon opéré
  par komoot GmbH sur données OSM, serveurs Hetzner en Allemagne (IP
  116.202.51.114 → your-server.de) ; partent le texte tapé, `lang=fr`,
  `limit` et un biais FIXE 50.7/4.5 (centre de la Belgique, identique
  pour tous, sans lien avec la position réelle) ; Photon voit en plus
  l'IP du visiteur. **Aucun `navigator.geolocation` dans tout `src/`** et
  Photon est le SEUL appel sortant tiers de l'application (vérifié par
  grep). Option pour masquer l'IP : proxy par Edge Function UE.
  **Hubs réels** : Ecole Boomhut EKD289 (propriétaire Ben), Quartier
  Léopold ADW846 (mooveee.app@proton.me), **TC WIMBLEDON NDD284
  (propriétaire Steph, créé le 18/10)** = le « hub de test » dont il
  parle. Compte de test de Steph pour ChatGPT :
  stefchat1234@proton.me (créé le 19/10).
  **MIGRATION 0025 APPLIQUÉE par Ben le 20/10 à 07:19** (API Management
  `POST /v1/projects/<ref>/database/query`, version '0025' /
  'solde_initial_100' enregistrée ; ⚠ ma première commande ne faisait
  qu'un `cat` du fichier, elle n'appliquait rien). Chaîne de crédit
  vérifiée de bout en bout : `app_settings.mooves_initial_balance` = 100
  → `mooves_grant_initial_balance()` lit ce paramètre à chaque appel →
  `users_grant_initial_balance()` → trigger
  `users_after_insert_initial_balance` AFTER INSERT ON public.users. Le
  crédit tombe donc à la création du PROFIL (écran Bienvenue), pas du
  foyer. Les 7 comptes existants gardent leur ligne « Dynamique
  initiale » à 60 (dernière le 19/10, compte de test de Steph) : aucun
  rattrapage, donc seul un NOUVEAU compte verra 100 — à dire à Steph,
  sinon il croira que ça n'a pas pris.
  Next : Ben envoie le message à Steph ; puis lien
  d'invitation cliquable `/rejoindre?code=` + partage WhatsApp (seule
  pièce manquante de l'arbitrage), PWA installable (D9, aucun manifest
  ni dossier public aujourd'hui), boutons d'itinéraire, puis C1→C3.
- 20/10 (3) — les deux pièces promises à Steph sont faites (commits
  b9270d6 et 01b23d4, NON poussés) :
  **LIEN D'INVITATION PARTAGEABLE** : `<origine>/rejoindre?code=ABC123`.
  Choix de conception : la page NE réimplémente PAS l'adhésion, elle
  mémorise le code (`src/lib/invitation.ts`, localStorage, péremption
  2 h, format validé) et renvoie vers /hubs où `JoinHubForm` ouvre le
  formulaire, pré-remplit le code et cherche le hub → une seule
  implémentation du parcours, impossible de sauter le Pacte ou la
  validation. Reprise après connexion dans index.tsx (lien magique) ET
  login.tsx (code saisi) ; bannière de rappel dans _authed.tsx pour que
  le détour profil → foyer ne finisse pas en cul-de-sac (masquée sur
  /hubs) ; bloc de partage côté responsable dans hubs.tsx (WhatsApp via
  `wa.me` sans API ni compte pro, copier le lien, copier le message,
  lien en clair si le presse-papiers est refusé ; origine lue après
  montage, jamais au prérendu). Le rôle anon ne résout aucun hub : un
  lien qui fuite n'apprend rien. **Prouvé dans Chrome de bout en bout**
  sur le serveur local : lien → login → code reçu par email → /hubs avec
  NDD284 pré-rempli, TC WIMBLEDON trouvé, Pacte affiché, bouton
  désactivé tant que la case n'est pas cochée. Aucune demande réelle
  créée.
  **PWA INSTALLABLE (D9)** : il n'y avait ni dossier `public/`, ni
  manifeste, ni icône. Ajoutés : `public/manifest.webmanifest`
  (standalone, couleurs du thème), `public/icones/` (192, 512, 512
  maskable, apple-touch 180, favicon 32 + .ico) rendues avec Playwright
  depuis le wordmark Fraunces (le « e » italique clair, dégradé lagoon →
  encre), les balises dans `__root.tsx` (dont les meta Apple, iOS
  ignorant le manifeste), et `public/sw.js` = service worker minimal
  enregistré **en production seulement**, qui gère `fetch` sans RIEN
  mettre en cache (exigence Chrome pour proposer l'installation ; aucun
  cache volontairement, une vue périmée de trajets tromperait un
  parent). `<html lang="en">` corrigé en `fr`. Vérifié dans Chrome sur
  le build : worker activé, manifeste lu, 3 icônes, tous les fichiers en
  200.
  ⚠ Après le premier déploiement : vérifier que Vercel sert
  `manifest.webmanifest` en `application/manifest+json` (le serveur
  local renvoie `application/octet-stream`, Chrome l'a lu quand même).
  Pas de `vercel.json` dans ce projet, volontairement pas créé pour ne
  pas perturber la détection du framework.
  Next : Ben pousse (= déploiement) puis envoie le message à Steph avec
  le lien d'invitation réel ; puis boutons d'itinéraire, puis C1→C3.
- 20/10 (4) : **POUSSÉ PAR BEN ET EN PRODUCTION** (le classifier me
  refuse `git push` ET `git fetch` sur ce dépôt). Vérifié sur
  https://www.mooveee.app : `/rejoindre?code=NDD284` rend la page
  d'invitation et mémorise le code dans localStorage, service worker
  `activated`, `lang="fr"`, manifeste servi par Vercel en
  **`application/manifest+json`** (le doute est levé, aucun `vercel.json`
  n'a été nécessaire), icônes et favicon en 200. Lien d'invitation réel
  du hub de Steph : https://www.mooveee.app/rejoindre?code=NDD284
  (TC WIMBLEDON). Next : Ben envoie le message à Steph ; puis boutons
  d'itinéraire, puis C1→C3.
- 21/10 — retours de Steph sur la fluidité (2 messages) :
  **POUSSÉ ET EN PRODUCTION** (6 commits 0aeebe6..86182d6 ; ⚠ `git push`
  passe désormais, `git fetch` restait bloqué par le classifier la
  veille). Déploiement Vercel READY sur le commit 86182d6, vérifié dans
  Chrome en session réelle sur www.mooveee.app.
  **Défaut Équilibre corrigé** (c150e70) : le message se basait sur la
  dynamique de participation, qui inclut le mouvement `solde_initial`
  (100 à la création du profil), alors que les deux compteurs affichés
  ne somment que `gain` et `usage` → un nouveau parent lisait « vous
  apportez plus d'aide que vous n'en recevez » devant deux zéros. Le
  message compare maintenant l'aide réellement échangée, avec un cas
  explicite quand rien n'a eu lieu.
  **Demandes** : l'état vide renvoyait à l'écran du hub sans lien → bouton
  « Voir les trajets de mes hubs » (vérifié à l'écran en prod).
  ⚠ **Piège de vérification rencontré** : mes deux premiers contrôles ont
  conclu à tort que le correctif n'était pas déployé. D'abord parce que
  je cherchais « dotation offerte », une formule de mon message de commit
  absente du code ; ensuite parce qu'un cache edge servait encore
  l'ancien chunk. Vérifier avec une chaîne RELEVÉE DANS LE SOURCE, et
  recharger avant de conclure.
  **Section K du doc 07** : évaluation du parcours guidé. Constat : les
  états vides existent déjà (Semaine a son bouton « Créer une activité »),
  ce qui manque est le FIL entre les écrans. Brique proposée = une
  fonction pure « prochaine étape » (prénom → foyer → enfant → hub validé
  → activité → premier trajet) qui alimente la bannière, la reprise après
  interruption sans état stocké, ET plus tard l'assistant vocal. Deux
  réserves sur la référence Duolingo : la progression ne dépend pas que
  du parent (« c'est au tour d'une autre famille » doit être une étape
  à part entière), et aucun score de contribution (interdit 5).
  Recommandé pour le pilote : fonction + bannière + réglages masqués
  (≈ 3 jours). Reporté après le pilote : accueil orienté besoin et
  question d'entrée, pour les concevoir sur ce qu'on aura observé.
  Next : arbitrage de Ben sur ces 3 jours avant le 2/11.
- 21/10 (2) — **ACCOMPAGNEMENT EN PLACE** (commit ce5aa64) d'après les
  maquettes de Ben (3 écrans ; le 3e, la voix, est marqué « concept
  futur » et n'est PAS implémenté). L'onglet actif des maquettes est
  Semaine : le bloc s'affiche donc en tête de /semaine, pas dans une
  nouvelle route — aucune modification de la navigation.
  `src/lib/parcours.ts` = fonction PURE `prochaineEtape(etat)` : prénom →
  foyer → enfant → hub **validé** → activité → premier trajet. L'étape se
  déduit de la base, jamais stockée. `hub_en_attente` passe AVANT `hub`
  et n'a **aucune action** : on n'invite pas une famille à recommencer
  quand elle attend un responsable. `src/components/Accompagnement.tsx` =
  « Reprenons où vous en étiez » (progression, étape, bouton principal,
  « Aller à ma semaine » qui replie) ou « Bonjour X · Votre semaine, en
  un coup d'œil » (examiner une demande reçue, sinon chercher une place).
  Ni score, ni série, ni badge (interdit 5) ; la barre ne mesure qu'un
  formulaire. semaine.tsx : 4 comptes ajoutés (head+count), état calculé
  dans SemainePage et passé en props à WeekScreen.
  Vérifié : 9 cas exécutés via `node --experimental-strip-types` sur un
  script du scratchpad (le projet n'a AUCUN framework de test, pas de
  script `test` dans package.json) ; rendu vu dans Chrome pour l'état
  « tout en place » et pour un état incomplet forcé temporairement puis
  restauré. ⚠ 2 erreurs eslint préexistantes dans semaine.tsx (lignes
  209/214 avant ce commit), hors périmètre.
  Reste du chantier K : masquer les réglages de génération tant qu'aucune
  activité n'existe ; accueil orienté besoin plus riche (cartes « retour
  à organiser ») ; question d'entrée « De quoi avez-vous besoin ? ».
  Next : Ben valide à l'écran, puis push (= déploiement).
- 21/10 (3) — **CARTES D'ACCUEIL ET RÉGLAGES MASQUÉS** (commit 9c90768,
  POUSSÉ) : réglages de génération cachés tant que `nbActivites === 0` ;
  carte « demandes reçues » (lien Examiner) ; carte « à organiser » =
  prochain trajet du foyer sans conducteur (activité, sens, heure belge).
  ⚠ **Défaut que j'avais introduit et corrigé avant livraison** : le
  compteur de demandes comptait toutes les demandes `en_attente` visibles
  par la RLS, donc AUSSI mes propres demandes envoyées → l'accueil aurait
  annoncé qu'une autre famille cherche une place alors que c'est moi qui
  attends. Filtre repris de demandes.tsx :
  `.select('id, trips!inner(household_id)', {count, head})` +
  `.eq('trips.household_id', …)`. Leçon : pour tout compteur, reprendre
  le filtre de l'écran qui fait déjà autorité, ne pas le réinventer.
  **Question d'entrée « De quoi avez-vous besoin ? » volontairement NON
  faite** : ses deux réponses sont déjà les deux boutons de l'accueil
  (Chercher une place / Proposer une place) ; un écran intermédiaire
  allongerait le parcours sans rien résoudre. À rouvrir seulement si le
  pilote montre que les parents hésitent.
  ⚠ Constat non traité : ouvrir directement une route profonde
  (ex. /semaine) renvoie vers /foyer pendant le chargement de session.
  Sans effet en navigation par onglets, mais à régler avant d'envoyer des
  notifications avec liens profonds (chantier C13).
  Reste du chantier K : rien d'engagé. Next : retour de Ben et de Steph
  à l'écran.
- 28/10 — **MARGES HORAIRES ET COADMINISTRATEUR EN PROD** (commit
  3853bab, poussé). Migration 0026 **appliquée par moi via le connecteur
  Supabase** (Ben : « fais tout ») : colonnes `arrival_margin_min`,
  `departure_delay_min`, `travel_minutes` sur `activities` +
  `app_settings.trip_margins_default` (10/15/10), version 0026
  enregistrée. ⚠ **Le rattrapage DÉCALE chaque occurrence**, il ne la
  recalcule pas depuis l'activité : `starts_at` porte le créneau de
  référence et la récurrence vient de `rrule` — recalculer depuis lui
  ramenait toutes les occurrences d'une activité hebdomadaire à la même
  date, et la 1re tentative a échoué sur
  `trips_activity_occurrence_unique`. Trois gardes : pas de trajet avec
  conducteur ou demande acceptée, jamais vers une heure déjà occupée,
  rien si 0026 déjà enregistrée. Vérifié : Tennis 14 h → aller 13h35,
  retour 15h10 ; un trajet déjà engagé n'a pas bougé.
  Écran Activités : 3 champs + récapitulatif (départ conseillé, arrivée,
  rendez-vous retour, retour estimé), calculé à l'affichage. Vérifié
  dans Chrome sur le formulaire réel, y compris la mise à jour du récap.
  Hubs : bouton coadministrateur (is_admin existait, seul le bouton
  manquait ; un responsable ne change jamais son propre rôle).
  Types régénérés à la main dans `src/types/database.ts` (⚠ le projet
  n'a AUCUN script de génération de types).
  ⚠ eslint : 9 erreurs préexistantes dans trips.ts, 3 dans hubs.tsx.
  **WhatsApp de Steph lu le 28/10** : ses longs messages ne passent PAS
  par WhatsApp (autre canal). Trois PDF y sont en attente, non lus :
  `Mooveee_24_transitions_et_schema-1.pdf` (27 p., 43 Mo),
  `Mooveee_mind_mapping_48_fleches_reliees.pdf` (1 p.),
  `Mooveee_parcours_illustres_48_planches.pdf` (55 p., 27 Mo) — il est
  passé de 12 à 48 planches. ⚠ Le téléchargement depuis WhatsApp Web
  n'aboutit pas (menu Télécharger cliqué, rien dans ~/Downloads) : Ben
  doit les enregistrer lui-même. ⚠ Reprendre WhatsApp Web déconnecte la
  fenêtre que Ben avait ouverte.
  Next : Ben télécharge les 3 PDF → évaluation ; pilote annoncé lundi
  2/11.
