# PLAN — Étape 2 : tous les lots avant le pilote (27/12/2026)

Décision de Stéphane (26/12 soir) : les lots 0 à 17 du dossier étape 2
(`docs/stephane-2026-12/dossier-etape2.txt`, l. 279-480) sont faits avant le
pilote. Ordre et découpage laissés à Ben : 8 paquets, un compte rendu groupé
par paquet. Gel une semaine avant le pilote.

Fait : lot 0 (Web Push), lot 4 sauf bouton vocal, corrections 25-26/12,
« l'essentiel d'abord » accueil + calendrier, Brevo créé et domaine authentifié.

## Paquets (vérification = critère du dossier pour chaque lot)
1. [x] Email des alertes (0051 en prod, send-email déployée, essai reçu le 27/12)
   [x] Lot 1 vocabulaire et textes (hub et messages techniques : étape 1 ; « Proposition à valider », activité dans les demandes envoyées) · [x] Lot 2 partage WhatsApp (0052 en prod) · [x] Lot 3 dépôt unique, Mooves au dépôt (0053 en prod)
2. [x] Lot 4 bouton vocal « Bientôt » (0054) · [x] Lot 5 réservation en un appui, 1,35 m (0055) · [x] Lot 6 « Je ne peux plus » (0056 ; Ben redéploie send-email)
3. [x] Lot 7 notifications à deux niveaux (0057) · [x] Lot 8 conducteur, voiture, mot de passe, écran assurance (0058 ; /assurance en brouillon, lien masqué en prod tant que le juriste n’a pas validé)
   [x] Décision b : bloquer une famille annule le trajet réservé
4. [x] Lot 9 démarrage guidé + visite 8 écrans (PDF 26/12) · [x] Lot 10 style des planches (pictos illustrés ; palette et typo déjà conformes)
5. [x] Lot 11 calendrier en couleurs, grille horaire · [x] Lot 12 demande au foyer puis cercles · [x] Lot 13 récap de la semaine
6. [x] Lot 14 zone de départ, itinéraires (aucune donnée nominative vers Google) · [x] Lot 15 cercle de chemin
7. [x] Lot 16 cercle de proximité (élargissement toujours proposé) · [x] Lot 17 tour de rôle
8. [x] « L'essentiel d'abord » (accueil, calendrier, Mon foyer) · [x] notes AIPD (docs/stephane-2026-12/aipd-etape2.md) · [ ] corrections

## Garde-fous à relire avant chaque lot
- Les neuf interdits (CLAUDE.md), surtout 4 (jamais d'acceptation auto),
  6 (aucune position enfant stockée), 7 (rien d'enfant vers une API externe).
- Lot 3 : Mooves seulement au dépôt, rien sur une réservation annulée.
- Lot 14 : vers Google, uniquement des coordonnées arrondies, jamais nom ni adresse.
- Migrations : `ls supabase/migrations/` avant de numéroter.

---

# PLAN — Document unique de Stéphane (23/12/2026), étape 1

Source : `docs/stephane-2026-12/Mooveee - Document unique FINAL pour Benjamin.pdf`.
Il remplace tous les documents précédents de Stéphane. Son mode d'emploi :
comparer au code, proposer un plan pour l'étape 1 seulement, coder après
validation, tester, s'arrêter. Le plan précédent (branches A à E, 13/12) est
terminé, il reste dans l'historique git.

## 1. Comparaison avec le code (24/12, lecture du code + base prod)

### Ce qui existe déjà (chapitre 4, « à ne pas casser »)
Foyer seul, fiche enfant minimale, Qui voit quoi, export et suppression,
adhésion par code ou lien + pacte, validation et suspension avec journal,
publication avec aperçu, négociation numérotée (v2 qui ne remplace la v1
qu'après accord), refus sans motif, jour J (journal, retard, 112, pas
d'annulation après prise en charge), Mooves symétriques et privés. Tout est
en place ; à revérifier après chaque lot.

### Étape 1, partie A : les 7 bugs bloquants sont confirmés dans le code

| Bug | Cause trouvée |
|---|---|
| Activité modifiée = 2 séries | La génération ne fait qu'ajouter (clé activité + sens + heure). Rien ne retire ni ne déplace l'ancienne série. En prod : Solfège a 2 séries d'aller, Tennis jusqu'à 4. |
| Activité supprimée, trajets restent | `trips.activity_id on delete set null` : les trajets deviennent orphelins, restent publiés et réservables. |
| `/invitation-foyer` renvoie au foyer | Après connexion, l'app va à `/accueil` sans regarder l'invitation au foyer ; et si l'invité a déjà un foyer, la carte d'acceptation ne s'affiche jamais. |
| Redemander une place réservée, échéance après le départ | Aucun index n'empêche une nouvelle demande quand une est acceptée ; aucune vérification « trajet futur » ; l'échéance a un plancher `now()+30 min` qui dépasse le départ. |
| 08:30 convenu, 08:35 ailleurs | L'heure convenue est dans la proposition seulement ; fiche, titres et notifications lisent l'heure du trajet. |
| « Parking du club » pour le solfège | Le formulaire prend le premier hub du parent et son point par défaut, quelle que soit la destination. |
| Messages techniques en anglais | Environ 90 endroits affichent le message brut de Supabase (doublons, droits, réseau). Ex. réel : réinviter le même e-mail au foyer → « duplicate key value… ». |

Partie B (fuseau, e-mail, liens directs, notification au responsable) :
corrigée le 22/12, à retester en ligne par Stéphane.

### Parties C et D : toutes confirmées, sauf deux à préciser
- Confirmés : trajet bientôt sans conducteur, « Personne n'est disponible »,
  refus sans confirmation, champ adulte qui ressemble à une liste vide,
  rehausseur absent chez le conducteur, « Domicile » sans zone, code au lieu
  du nom du cercle, Mooves crédités à la réservation, déclarations acceptées
  2 h avant, blocage à sens unique, invitation foyer qui laisse croire à un
  e-mail, bandeaux qui restent, « en attente » ×3, trajets passés « À
  organiser », « En discussion » au lieu de « À vous de répondre », activité
  sans nom, « Proposer une place » vers 3 pages, « l'retour », « École »
  présélectionné.
- À préciser : l'écart d'une minute sur l'échéance (les deux écrans
  formatent pareil, l'échéance est recalculée à l'ouverture de la
  discussion : probablement une donnée périmée) ; « Trajets à venir » (le
  libellé n'existe pas tel quel).
- « hub » encore visible à environ 57 endroits, plus les textes de
  notification en base. Fond crème et Poppins : déjà en place.
- Qui a invité qui : seulement pour les invitations au foyer et les liens
  de partage. Rien pour une entrée par code tapé.
- Steftest : faisable avec le système de code d'accès existant (compte +
  mot de passe fixe + secret `ACCESS_CODE_EMAILS` en prod).

### Contradictions et risques
1. **Trajet réservé quand l'activité change** : le document veut une
   proposition de changement aux deux familles. Faisable avec la v2 de
   négociation existante, mais c'est le point le plus délicat du lot.
2. **Vacances scolaires** : rien n'existe. Il faut un calendrier (FWB ou
   Flandre ? ils diffèrent) et l'exclusion à la génération. Le document en
   parle en C (étape 1) et au chapitre 7 (étape 2, « garder une date »).
3. **Mooves après le dépôt** : déplacer le crédit de la réservation vers
   la remise déclarée par le conducteur (le document supprime la
   confirmation par l'autre famille). Conforme à la Note d'arbitrage.
4. **Page d'invitation lisible sans compte** : il faudrait une fonction
   ouverte aux visiteurs anonymes, ce que 0038 avait évité exprès. Proposé :
   afficher le nom du cercle et le trajet juste après la connexion.
5. **Zone de départ** : aucune zone n'existe sur les foyers. Proposé :
   afficher le point de rendez-vous s'il y en a un, sinon le code postal du
   conducteur. Le code postal est déjà la zone floutée autorisée par
   l'interdit 6, mais il devient visible du cercle : à valider.
6. **Suppression des anciens trajets de Stéphane** : un des Solfège 08:35
   est réservé. Il reste, conformément à « non réservés ».
7. **Copie avant de commencer** : tag git facile ; la copie de la base prod
   demande le mot de passe de la base ou un export depuis le tableau de
   bord Supabase.

## 2. Plan de l'étape 1 (en lots, chacun testé puis commité)

Chaque lot : test SQL en local (`supabase/tests/`) et/ou test unitaire,
écran vérifié sur le build de prod local, commit. Migrations à partir de
0042, appliquées en prod après le feu vert de Ben.

**Lot 0 — Sauvegarde.** Tag git `avant-etape-1`, export de la base prod.
Vérif : tag poussé, fichier d'export présent.

**Lot 1 — Activités sans doublon (0042).**
- Fonction `reschedule_activity_series` : supprime les trajets futurs sans
  autre famille, régénère, laisse le passé intact ; pour un trajet
  réservé, crée une proposition de changement (v2) aux deux familles.
- Fonction `delete_activity` : retire les trajets futurs ; si une autre
  famille est réservée, l'écran le dit avant, puis elle est prévenue.
- Nettoyage des doublons déjà en base (trajets futurs non réservés en
  dehors de l'heure actuelle de l'activité), dont ceux de Stéphane.
- Vérif : changer l'heure → un trajet par sens et par jour ; supprimer →
  rien dans le calendrier ni dans le cercle.

**Lot 2 — Demandes (0043).** Une demande active par enfant et par trajet,
y compris quand une est acceptée ; aucune demande après le départ ;
échéance jamais après le départ. Vérif : tests SQL des trois cas.

**Lot 3 — Heure convenue.** Fiche, titres, bandeaux et notifications
affichent l'heure de la proposition acceptée pour la famille concernée.
Vérif : proposition à 08:30 sur un trajet à 08:35 → 08:30 partout.

**Lot 4 — Invitation au foyer.** Après connexion, l'app ouvre
l'invitation en attente ; bandeau dans l'app ; cas « déjà dans un foyer »
expliqué ; écran qui dit qu'aucun e-mail ne part (WhatsApp). Vérif : lien
ouvert par un nouveau compte, sur téléphone, jusqu'au foyer rejoint.

**Lot 5 — Messages en français.** Traducteur général (doublon, droits,
contrainte, réseau, ligne introuvable), appliqué à tous les écrans.
Vérif : test unitaire + plus aucun `error.message` affiché brut.

**Lot 6 — « Cercle de confiance » partout.** Tous les libellés écran et
les textes de notification en base. Les noms dans le code restent.
Vérif : recherche de « hub » dans les textes visibles = 0.

**Lot 7 — Écarts C.** Notification sans conducteur ; un seul état de
trajet ; confirmation avant refus ; champ adulte libre ; rehausseur chez
le conducteur ; zone de départ ; nom du cercle sur l'invitation ; Mooves
après le dépôt, rien à l'annulation ; confirmation si déclaration plus de
15 min avant ; blocage dans les deux sens et « Débloquer » visible ;
point de rendez-vous lié à la destination ; vacances (selon réponse).

**Lot 8 — Finitions D.** Les 11 points de la liste, plus la vérification
du plantage à la déconnexion sur téléphone.

**Lot 9 — Les trois demandes annexes.** Compte Steftest à code fixe ;
« invité par » enregistré à chaque entrée dans un cercle (code, lien ou
invitation) ; suppression des anciens trajets de Stéphane (lot 1).

**Fin de l'étape 1 :** les 6 critères du document, plus tout le chapitre 4
repassé. Puis arrêt, en attendant que Stéphane valide.

## 3. Décisions de Stéphane (24/12, plan validé)

1. Vacances : reportées à l'étape 2 (familles des deux réseaux). Étape 1 :
   une option « Suspendre mes trajets du … au … », réglée par le parent.
2. Zone de départ : jamais le code postal. Point de rendez-vous
   obligatoire pour publier un trajet ; à défaut, le nom de la commune,
   seulement si le conducteur l'accepte.
3. Déclarations : aucune avant le jour du trajet (boutons grisés) ;
   confirmation au-delà de 15 min avant l'heure.
4. Blocage : seul celui qui bloque débloque ; tant que c'est bloqué, aucune
   des deux familles ne voit les trajets de l'autre ni ne lui fait de
   demande. La famille bloquée n'est pas prévenue.
5. Steftest : NE PAS toucher au secret `ACCESS_CODE_EMAILS`. Le compte
   existe (swauquaire+test@gmail.com). Exception limitée à cette adresse :
   code fixe valable pour elle seule, chaque connexion journalisée, retirée
   avant le pilote. Si impossible sans le réglage commun : en reparler.
6. « Trajets à venir » = le bandeau « Trajet(s) à venir prochainement ».
   Échéance : 10:17 dans la liste « Demandes » du conducteur, 10:18 dans le
   dossier de la demande.
7. Le Solfège 08:35 réservé est un test : à supprimer avec les doublons.

## 4. État au 25/12 : étape 1 codée, testée en local, pas en prod

Lots 0 à 9 commités (42fc1f2 → 759a516). Rien n'est poussé, aucune
migration n'est en prod.

**Vérifié** : tests SQL 0042 à 0048 verts en local ; 50 tests unitaires ;
dans le navigateur (build local contre la base locale) : changement
d'heure d'une activité → 13 allers et 13 retours, un par jour (critère 1) ;
suspension du … au … (4 trajets → 0 → 4) ; déconnexion sans plantage ;
écrans accueil, cercles, demandes, activités sans erreur ; fonction
access-code-login servie localement (bon code, mauvais code, journal).

**Trouvé en route** : `reconcile_activity_trips` faisait un DELETE sans
WHERE, refusé par l'API Supabase (passait en psql) — corrigé dans 0042 ;
`<Navigate>` dans le garde `_authed` bouclait à la déconnexion — remplacé.

**Pour la mise en prod (Ben)** :
1. Appliquer 0042 à 0048 dans l'ordre, puis régénérer les types prod.
2. Lancer `supabase/ops/2026-12-25_doublons_stephane.sql` (contrôle : 51).
3. Déployer `access-code-login` ; poser le code du compte Steftest avec
   `npm run set-dev-password` ; transmettre le code à Stéphane.
4. Pousser main (déploiement Vercel).

**Reste à vérifier après la mise en prod** : critères 3 et 4 (second
adulte sur téléphone par WhatsApp, même heure sur deux téléphones et un
ordinateur) et le chapitre 4 complet, sur www.mooveee.app.

**Ouvert** : date du pilote pour l'expiration de l'exception Steftest
(posée au 31/01/2027) ; la règle « remise confirmée par la famille » reste
affichée, le document semble la supprimer — à confirmer avec Stéphane.
