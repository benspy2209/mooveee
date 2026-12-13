# Négociation d'un trajet — planches 30 à 37

Cadrage du 13/12/2026. Ben a délégué l'arbitrage (« fais au mieux toi »).
Les choix ci-dessous sont **réversibles**, et les points à confirmer par
Stéphane sont marqués **[À CONFIRMER]**.

## Le parcours

| Étape | Avant (jusqu'au 13/12) | Maintenant |
| --- | --- | --- |
| 1. Demande (planche 30) | Demande de place, en attente | Inchangée. Elle vaut **demande de contact**, avec une **échéance visible** |
| 2. Réponse du conducteur (29, 31) | Accepter = place réservée tout de suite | **Ouvrir la discussion** ou **Refuser** (sans motif). Ouvrir ne réserve rien |
| 3. Discussion (31, 33) | — | Fil de messages dans Mooveee, entre les deux foyers seulement. Téléphone ou WhatsApp restent facultatifs ; Mooveee ne les lit pas |
| 4. Proposition (34) | — | Un adulte remplit le récapitulatif : point et heure de prise en charge, point d'arrivée, adulte qui reçoit l'enfant, siège, canal d'urgence. Chaque proposition porte un **numéro de version** |
| 5. Double accord (35) | — | Chaque foyer approuve **une version précise**. Toute nouvelle version annule les accords précédents. Un accord peut être retiré tant que rien n'est réservé |
| 6. Réservation (36) | — | Quand les deux foyers ont approuvé la même version, le serveur vérifie et décompte la place **en une seule opération**. « Réservé » ne s'affiche qu'après |
| 7. Échec, expiration (32, 37) | — | Plus de place : la réservation échoue, c'est dit clairement, et la demande reste ouverte. Échéance dépassée : la demande expire, la place n'est jamais bloquée |

## Décisions prises

- **Une demande = un enfant sur un trajet**, comme aujourd'hui. Les
  fratries (planche 12) restent deux demandes.
- **Échéances.** Sans réponse du conducteur : 48 heures, et au plus tard
  2 heures avant le trajet. En discussion : jusqu'à 2 heures avant le
  trajet. Paramètre `trip_request_expiry_hours` dans `app_settings`.
  **[À CONFIRMER]** les durées.
- **Le proposant approuve sa propre version** en la proposant (planche 34 :
  « l'autre parent reçoit le récapitulatif pour l'accepter »).
- **La réservation n'est déclenchée que par un clic humain** : le second
  accord. Interdit n° 4 respecté : rien ne passe en réservé sans que le
  conducteur ait approuvé explicitement la version finale.
- **Mooves** : le mouvement se fait à la réservation, exactement comme
  l'ancien « Accepter » (même logique, même dédoublonnage). La planche 71
  (crédit seulement après le trajet réalisé) est un changement séparé,
  non fait. **[À CONFIRMER]**
- **Coordonnées** : aucun téléphone n'est montré automatiquement. Le canal
  d'urgence est un champ de la proposition, rempli par les adultes, que
  seuls les deux foyers voient.
- **Prénom de l'enfant** : la règle actuelle tient. Le conducteur le voit
  à partir de la réservation, pas avant. La proposition dit « 1 enfant »
  et le besoin de rehausseur.
- **Messages** : texte libre, entre deux foyers seulement. C'est un
  nouveau traitement à déclarer dans l'AIPD, avec une durée de
  conservation à fixer. **[À CONFIRMER avec l'avocate]**
- **L'ancien « Accepter » direct est retiré** de l'interface, et la
  fonction `accept_trip_request` n'est plus appelable par les parents.

## Corrections de sécurité faites en même temps

- `trip_requests_driver_update` autorisait le foyer conducteur à passer
  une demande en « acceptée » par une simple mise à jour, sans décompter
  la place ni rattacher l'enfant. **Supprimée** : toute transition passe
  par une fonction qui vérifie l'appelant.
- `messages_author_insert` ne vérifiait que l'auteur : n'importe qui
  pouvait écrire dans le fil d'un autre foyer. **Resserrée.**

## Hors champ

Relais à plusieurs segments (planche 15), versions après réservation
(55 à 57), arrivée et remise séparées (39, 41, 45), ces lots viennent
ensuite. Le récapitulatif réservé est la base qu'ils modifieront.
