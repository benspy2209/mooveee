# PLAN — Branches A à E du guide (13/12/2026)

Demande de Ben : « va au bout, ABCDE ». Source : `docs/12` (82 planches) et
le guide « arborescence et index » de Stéphane. Branche C faite le 13/12
(négociation, `docs/13`).

Chaque lot : migration testée en local (`supabase/tests/`), écran vérifié
dans le navigateur sur la base locale, commit. Les migrations sont
appliquées en prod par Ben, puis push.

## Lot D — Jour du trajet (planches 38-52) — sécurité de l'enfant

- [ ] Journal d'événements par trajet, en ajout seul (52) : arrivée au
      rendez-vous (39), prise en charge (41), remise déclarée et remise
      confirmée par l'adulte qui reçoit (45), arrivée finale (47), retard
      avec heure estimée (48, 58), absence (40, 46), incident (50),
      correction tracée (52). Vérif : tests SQL des droits par rôle.
- [ ] Adulte responsable calculé à partir des événements (38, 41, 45).
- [ ] Interdiction d'annuler un trajet après une prise en charge sans
      remise confirmée (50). Vérif : test SQL.
- [ ] Fiche du jour `/trajet/:id` pour le conducteur et les familles à
      bord : récapitulatif réservé, contacts d'urgence, adulte
      responsable, actions, chronologie (38). Copie hors ligne (51).
- [ ] Notifications des événements aux autres participants.

## Lot A — Accès (planches 05, 06, 08)

- [ ] Adultes autorisés par enfant, avec rôles demander / conduire /
      recevoir, révocables (05). Utilisés dans la proposition.
- [ ] Journal des validations et retraits d'un hub (06).
- [ ] Écran « Qui voit quoi » (08).

## Lot B — Besoin (planches 11-12, 15, 17, 22)

- [ ] Demander pour plusieurs enfants, ensemble ou séparément, contrôle
      des places (11-12).
- [ ] Un relais dans la proposition : lieu, heure, adulte nommé (15).
- [ ] Relecture avant publication d'un trajet : ce que verra le hub (17, 27).
- [ ] Recherche sans résultat : sorties claires (22).

## Lot E — Modifier et recommencer (planches 55-65, 69)

- [ ] Modification versionnée après réservation : l'ancien plan reste en
      vigueur tant que la nouvelle version n'est pas approuvée par les
      deux (55-57).
- [ ] Liens entre familles et blocage (59-61).
- [ ] Déplacer une seule date, arrêter les dates futures d'une série (64-65).
- [ ] Suspendre les nouvelles demandes d'un membre du hub (69).

## Exclu, avec la raison

- 16, 75 voix ; 42, 44, 76, 77 QR et suivi en direct : avis juridique
  requis (interdit n° 6, transferts).
- 19 macaron : abandonné le 15/08 (décision de Ben).
- 20, 43 carte : fournisseur de fond de carte à choisir.
- 07, 66, 67 hubs de proximité et liens entre hubs : gelés (CLAUDE.md, v4 §6).
- 02 vérification du téléphone : demande un fournisseur de SMS.
- 23, 68 demande diffusée au hub : à cadrer (risque de sur-sollicitation).
- 72, 73 achat de Mooves, bons d'achat : interdits n° 1 et 2.
