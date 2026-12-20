# Demandes de Stéphane, 13 → 20 décembre 2026

Source : WhatsApp (export complet dans `docs/stephane-2026-12/whatsapp-stephane-13-20dec.txt`)
et pièces jointes rangées dans `docs/stephane-2026-12/`. Relevé le 20/12/2026.

Les demandes du 13/12 (82 planches, guide arborescence) sont déjà traitées :
lots A B C D E, `PLAN.md`.

## Pièces jointes téléchargées

| Date | Fichier | Contenu |
| --- | --- | --- |
| 14/12 | `Mooveee_82_parcours_utilisateur_design_C_v6_reviewed.pptx` (83 p.) | Les 82 planches dans le style « piste C » |
| 15/12 | `Mooveee Parcours utilisateur V2 (1).pptx` (102 p.) | Parcours V2 avec mode vocal (remplacé par la V3) |
| 17/12 | `Mooveee Parcours utilisateur V3.pptx` (103 p., 91 planches) | **Version de référence** : une famille, un jeudi, 6 parcours, 11 planches vocales |
| 19/12 | `Mooveee_Dossier_Benjamin_Version_discussion.pdf` (24 p.) | Dossier de lancement : société, parts, aides, concours |
| 19/12 | `Mooveee_Benjamin_Preparation_pilote_13_janvier_2027.pdf` (4 p.) | **Questionnaire pilote à remplir par Ben** |

Textes extraits : `deck-V3.txt`, `deck-design-C-v6.txt`, `dossier.txt`, `pilote.txt`.
Non téléchargé : l'album de 6 vidéos du 17/12 et la vidéo du 15/12 (démo du mode
vocal, 41 s). Je peux les récupérer si besoin.

## Ce que Stéphane demande, et où on en est

### 1. Questionnaire pilote du 13 janvier (19/12) — réponse attendue de Ben, RDV 21-23/12

C'est la seule demande avec une échéance. Brouillon de réponse en bas de ce document.

### 2. Accueil « piste C » (14/12) — à coder

Accueil centré sur la prochaine activité de l'enfant → aller / retour / les deux →
pour chacun « Chercher une place » ou « Proposer une place » → statut clair
(à organiser, proposition envoyée, réponse attendue, confirmé). Il reprend
l'activité, le lieu et l'heure déjà connus. Sans activité : « Ajouter une activité »
ou ouvrir le calendrier. Branche séparée, la version actuelle reste récupérable.

État : rien. Les briques existent (activités, trajets générés, besoins, négociation).
C'est un écran d'accueil de plus, pas une refonte. Effort estimé : 1 à 2 jours.

### 3. Boucle d'invitation entre parents (18/12) — à coder, par étapes

Ordre proposé par Stéphane : (1) écran A « Personne n'est disponible » + message B
(feuille de partage native) + lien C unique par demande, sans page web ;
(2) mesure des événements ; (3) arrivée directe dans le cercle + validation ;
(4) page web D, relance F, récompense G.

État : le lien d'invitation au hub existe (`/rejoindre`, `src/lib/invitation.ts`).
Pas de lien par demande, pas d'écran A, pas de mesure.

Points à trancher, conformes à nos règles :
- La page web D affiche une demande hors cercle : même filtre que `hub_trips_view`
  (interdit 9), jamais de prénom, d'âge exact ni d'adresse.
- La récompense G en Mooves pour une invitation n'est pas une valeur monétaire,
  mais ce gain n'est pas indexé sur un trajet : à faire valider dans la Note
  d'arbitrage avant de le coder.
- Ses 5 questions (délai, page web ou boutique, qui valide, combien de Mooves,
  prénom visible) restent à trancher.

### 4. Assistant vocal IA (14/12, deck V3 : 11 planches) — ne pas coder en l'état

Ça bloque sur l'**interdit n° 7** : « Je cherche quelqu'un pour le retour du tennis
de Zoé » envoie le prénom d'un enfant à une API de transcription ou d'IA externe.
Pour le rendre possible :
- transcription sur le téléphone (API vocale du navigateur ou de l'OS) ;
- seul un texte sans prénom part vers l'IA, ou rien du tout (extraction par règles) ;
- audio jamais conservé.

Le critère « une conductrice » demande un champ genre déclaré et pose une question
de discrimination (question 3 du dossier RGPD). À sortir du pilote.

Réponse proposée : hors pilote du 13/01, calendrier séparé après avis juridique.
Le dossier de lancement le dit déjà (« ne pas annoncer cette fonction »).

### 5. Dossier RGPD (15/12) — corrections dans le code

| Recommandation | État dans le code | Action |
| --- | --- | --- |
| Motif d'annulation sans texte libre (pl. 60) | L'annulation n'a pas de motif. Mais `trip_events.note` (incident, retard, absence) est en texte libre, 500 car. | Remplacer par des catégories fermées, note facultative bornée et signalée « pas d'info de santé » |
| Tranche d'âge au lieu de l'âge exact (pl. 15, 24) | Année de naissance stockée. À vérifier : ce que voit le hub | Le hub ne voit pas l'âge aujourd'hui → rien à faire, à confirmer |
| Signalements par catégories (pl. 64) | `/signaler` (0030) | Vérifier que la catégorie est fermée et le texte libre borné |
| Purges automatiques selon le registre | Crons existants : notifications, métriques, négociation. Pas de purge des demandes à 90 j ni des messages à 6 mois | Migration de purge |
| Contact d'urgence = adulte + numéro, sans info médicale | Lot D | Ajouter l'aide au champ |
| Export des données du foyer (portabilité, pl. 89) | `erase_user` existe, pas d'export | Écran « Télécharger mes données » |
| Relecture humaine des règles d'accès + test d'intrusion | Audit étape 12 fait le 15/08 | Test d'intrusion externe : hors code |

Le reste du dossier (entité juridique, juriste, AIPD, contrats art. 28, politique de
confidentialité, procédure de violation) n'est pas du code. L'import PIA de la CNIL
est prêt (`docs/aipd/`).

### 6. Deck V3 (17/12) — écart avec le code

91 planches en 6 parcours. Par rapport aux 82 planches déjà traitées :
- **Interdits rencontrés** : « Participation aux frais 0,43 €/km, 15 % de frais,
  crédit en Mooves (10 = 1 €) » (pl. 47) viole les interdits 1, 2 et 3. Position
  P10-P16 du doc 07 maintenue tant que la Note v3 n'existe pas.
- Position du conducteur en direct (pl. 50) : interdit 6 dans sa lecture actuelle
  (jamais de géolocalisation enfant). Avis juridique requis, comme avant.
- Déjà couvert : foyer d'abord, Julie accepte (invitation de l'autre adulte),
  « Enfant 1 », séries avec date exclue, fin de saison (arrêt des dates futures),
  annulation parent sans Moove débité, marges.
- Nouveau à vérifier écran par écran : seuil d'écart de 15 min (pl. 27), cercle de
  quartier non officiel (pl. 11), confiance progressive (pl. 70, paliers à
  définir), mode accessible.

Un tableau planche par planche reste à faire. C'est le travail du RDV 21-23/12.

### 7. Dossier de lancement (19/12) — ce qui concerne Ben

- Liste écrite de ses contributions, droits d'usage, bibliothèques et accès
  (code, Supabase, Vercel, Cloudflare, GitHub, domaine), puis transfert ou licence
  vers la future SRL. Rien à signer avant d'avoir clarifié les engagements.
- Checklist « feu vert » technique (p. 11) : couverte par le questionnaire pilote.
- Parts, statut de Ben, rôle du commercial : discussion, pas du code.

### 8. Toujours bloquant de notre côté

Les migrations **0035 et 0036 ne sont pas appliquées en prod** (vérifié le 20/12) :
Demandes, la fiche du jour `/trajet` et Enfants sont en erreur en production.
C'est le premier geste avant toute démo.

## Brouillon de réponse au questionnaire pilote

À relire et compléter par Ben. Les dates dépendent de son temps disponible :
**à partir du 01/01/2027, mission UCB à 40 h/semaine** [À COMPLÉTER : heures Mooveee
réalistes par semaine].

### Fonctionnalités : état au 20/12

| Fonctionnalité | Opérationnel | Reste | Date réaliste |
| --- | --- | --- | --- |
| Compte, connexion, profils | Connexion par code d'accès et lien e-mail, profil, foyer, enfants, autre adulte invité par lien | E-mail réel (SMTP Brevo pas branché), récupération de compte | [À COMPLÉTER] |
| Hubs et invitations | Création, code, lien `/rejoindre`, pacte, validation, journal, retrait, suspension, partage d'une demande sans réponse avec lien mesuré (branche piste-c) | Réponses de Stéphane aux 5 questions ; arrivée directe sur la demande (étape 3) | [À COMPLÉTER] |
| Mode Solo / communauté | Hub « En démarrage » sans plafond (interdit 8) | Rien | Fait |
| Calendrier familial | Semaine / Jour / Mois, couleurs, statuts, récurrences, marges, génération jusqu'à 1 an, accueil « piste C » (branche piste-c) | Retours de Stéphane sur l'accueil | [À COMPLÉTER] |
| Trajets et demandes | Besoin, plusieurs enfants, relais, publication avec relecture, négociation, double accord, modification versionnée, annulation, une date déplacée, arrêt de série | Demande urgente ciblée (SOS) | [À COMPLÉTER] |
| Matching | Détection d'opportunités en observation, recherche dans les hubs | Proximité géographique (aucune distance calculée aujourd'hui) | À trancher |
| Carte / géolocalisation | Lieux publics (Photon/OSM) | Fond de carte à choisir ; position en direct = avis juridique | Hors pilote |
| Notifications | En base + cloche | Push PWA et e-mail pas branchés | [À COMPLÉTER] |
| Mooves | Barème distance, journal, écran équilibre privé, fonds de solidarité, aucune conversion monétaire | Rien | Fait |
| Assistant vocal / IA | Rien | Bloqué par l'interdit 7 (données enfant vers une IA externe) | Hors pilote |
| Administration et mesure | Signalement, métriques agrégées avec seuil de réidentification, Concierge | Tableau de bord du pilote | [À COMPLÉTER] |

### Réponses aux 8 questions

1. **Démo suffisamment complète** : la base de démonstration existe (2 clubs,
   18 familles fictives, en local). La mettre en ligne sur un projet Supabase de
   démo séparé de la prod → [À COMPLÉTER, proposition : 29/12].
2. **Test de bout en bout par des parents fictifs** : [À COMPLÉTER].
3. **Lien d'invitation et inscription prêts pour le mailing** : le lien de hub
   existe. Manque l'envoi d'e-mails réels (SMTP) → [À COMPLÉTER].
4. **Reste à développer ou stabiliser** : application de 0035-0036 en prod,
   notifications push/e-mail, accueil piste C, boucle d'invitation étape 1,
   corrections RGPD (section 5), tests Android/iPhone. Carte et voix hors pilote.
5. **Temps disponible d'ici le 13/01** : [À COMPLÉTER].
6. **Coûts, dépendances, validations** : SMTP (Brevo), éventuellement un fournisseur
   de SMS, Supabase payant pour les sauvegardes quotidiennes (à vérifier), comptes
   développeur Apple et Google seulement si on sort de la PWA. Validations hors code :
   entité responsable du traitement, AIPD, assurance des trajets, accord avec le club.
7. **13 janvier** : techniquement possible pour un périmètre réduit si les points 4
   sont faits. Mais le dossier RGPD de Stéphane lui-même met l'entité juridique et
   l'AIPD avant le pilote. Sans eux, **démo fictive le 13/01, pilote réel décalé**.
   [À TRANCHER avec Stéphane]
8. **Assistance pendant le pilote** : [À COMPLÉTER : canal (WhatsApp dédié ?),
   délai de correction, qui répond aux familles].

## État au 20/12 soir (branche `piste-c`, version de référence : tag `reference-2026-12-20`)

Fait et vérifié en local (base Docker, navigateur, tests SQL) :
- **0037 RGPD** (`38b56ef`) : motif d'absence en liste fermée (base + écran),
  signalement à catégorie fermée et 1 000 caractères max, purges quotidiennes
  (demandes non abouties 90 j, messages de négociation 6 mois, notifications
  30 j, durées dans `app_settings`, à valider par le juriste), bouton
  « Télécharger mes données » sur Qui voit quoi. Aide « un adulte, aucune
  information médicale » sur le champ urgence (`ee61704`).
- **Accueil piste C** (`829dff0`) : `/accueil` devient l'atterrissage, prochaine
  activité, aller et retour séparés avec statut, « Chercher / Proposer une place »
  par trajet, état vide. Le Calendrier ouvre directement le trajet choisi.
- **Boucle d'invitation, étape 1 + mesure** (`e557e53`, migration 0038) : dans un
  hub où aucun trajet ne correspond au prochain besoin, encadré « Personne n'est
  disponible », message modifiable sans donnée de l'enfant, partage natif /
  WhatsApp / copie, lien unique par trajet et par parent (expire au trajet, 7 j
  max), mesure partage → lien ouvert → adhésion demandée → adhésion validée.
  Choix provisoires : proposition immédiate, pas de page web, validation par les
  responsables, aucune récompense.

- **Deck V3, planches sans décision à attendre** (`af7e2c1`, `1888946`,
  `394e8b9`, `c7ed938`, migrations 0039-0040) : 03 refuser une invitation et
  quitter un foyer ; 56 retard lu contre la marge ; 67 ce qui change entre deux
  versions ; 87 réglages d'affichage ; 90 demande de suppression du compte ;
  91 noter un appel tenté.

Écarté exprès :
- Demande urgente ciblée (planches 68 / 80) : déjà exclue dans `PLAN.md`
  (« à cadrer, risque de sur-sollicitation »). Décision de Stéphane requise.
- Assistant vocal (interdit 7), participation aux frais (interdits 1-3), carte
  et position en direct (interdit 6, fournisseur).

Défaut repéré, hors périmètre : le hub de démo du `seed.sql` a le code
« DEMOTENNIS », qui ne respecte pas le format réel (3 lettres + 3 chiffres) ;
un lien d'invitation vers ce hub est refusé par `/rejoindre`.

Reste, dans l'ordre :
1. **Ben** : appliquer 0035 à 0040 en prod, dans l'ordre (éditeur SQL), puis je
   régénère les types depuis la prod et on fusionne `piste-c` dans main.
2. **Ben** : compléter les `[À COMPLÉTER]` du questionnaire pilote et répondre à
   Stéphane avant le RDV 21-23/12.
3. **Stéphane** : répondre aux 5 questions de la boucle (les choix provisoires
   ci-dessus changent alors) ; trancher la demande urgente ; et surtout
   **le moment où les Mooves sont attribués** (planche 83 : à la remise
   confirmée, pas à la réservation). Ce choix débloque un vrai trou P0 relevé
   dans `docs/15` : un parent ne peut pas annuler une place déjà réservée
   (planche 61, `withdraw_trip_request` refuse le statut `accepte`), et
   l'annulation par le conducteur ne reprend pas les Mooves (planche 60).
   Autres écarts de `docs/15` : accepter toute une série en un geste (74),
   seuil d'écart 15 min du deck contre 90 min dans le code (27).
4. **Ben, puis code** : notifications push PWA (clés VAPID + fonction Edge à
   déployer) et e-mail (compte Brevo SMTP) ; démo en ligne (projet Supabase
   séparé à créer). Je ne code pas sans pouvoir tester de bout en bout.
5. **Juriste / avocate** : durées de purge, voix IA, critère « conductrice »,
   position en direct, frais 0,43 €/km, rôle du club, entité responsable du
   traitement, AIPD.
6. **Hors code** : liste des contributions et droits de Ben sur le code pour la
   future SRL ; parts et statut à discuter.
