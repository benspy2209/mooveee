# Deck utilisateur V3 de Stéphane, comparé au code — planche par planche

Relevé du 20/12/2026, branche `piste-c`. Source : `docs/stephane-2026-12/deck-V3.txt`
(91 planches, 6 parcours). Les migrations 0035 à 0037 sont comptées comme faites
(présentes dans le dépôt, pas encore en prod).

Contexte : `docs/12` (82 planches précédentes), `PLAN.md` (lots A B C D E et
exclusions), `docs/13` (négociation), `docs/14` (demandes de décembre).

Statuts :
- **FAIT** : le code couvre la planche (preuve citée).
- **PARTIEL** : une partie existe, le manque est dit.
- **À FAIRE** : rien, ou presque, et aucune décision n'empêche de le coder.
- **EXCLU** : interdit de `CLAUDE.md` ou décision écrite dans `PLAN.md`.
- **À VALIDER** : décision produit ou juridique ouverte avant tout code.

Planches vocales : la voix est exclue (interdit n° 7, `docs/14` §4). Quand
l'équivalent au doigt existe, la planche est notée sur cet équivalent.

## Récapitulatif

| Statut | Nombre |
| --- | --- |
| FAIT | 49 |
| PARTIEL | 20 |
| À FAIRE | 4 |
| EXCLU | 15 |
| À VALIDER | 3 |
| **Total** | **91** |

## Parcours 1 — Accès au foyer (01-12)

| N° | Titre | Prio | Statut | Preuve ou manque |
| --- | --- | --- | --- | --- |
| 01 | Télécharger Mooveee et créer son compte | P0 | PARTIEL | Connexion par code e-mail et code d'accès (`src/routes/login.tsx:51`). Pas de vérification du téléphone (exclu, fournisseur SMS, `PLAN.md`). SMTP Brevo pas branché. Pas de choix de langue. |
| 02 | Créer le foyer et choisir les responsables | P0 | FAIT | Invitation d'un adulte avec rôle (`src/routes/_authed/foyer.tsx:397-506`). Droits par enfant : `AdultesAutorises` (0036). |
| 03 | Julie accepte de rejoindre le foyer | P0 | FAIT (0040, `foyer.tsx` : Refuser, Quitter ce foyer) | Acceptation par lien et geste explicite (0032 `accept_household_invitation`, `foyer.tsx:652-726`). Manque : bouton « refuser » et « quitter le foyer ». |
| 04 | Créer une fiche enfant minimale | P0 | FAIT | Prénom, année, rehausseur, photo avec consentement (`src/routes/_authed/enfants.tsx:75`). Rien de médical. |
| 05 | Remplir le calendrier du foyer | P0 | FAIT | Activités récurrentes (`activites.tsx`), conducteur par trajet (`semaine.tsx:1401`), statut « à organiser » (`src/lib/parcours.ts`). |
| 06 | Désigner les adultes autorisés | P0 | FAIT | Table `child_authorized_adults` (0036:19), rôles demander / conduire / recevoir, révocables. Écran : `enfants.tsx:393`. |
| 07 | Organiser son foyer, même seul | P1 | FAIT | Hub « En démarrage » sans plafond (`hubs.tsx:31`), rappels `notify_upcoming_trips` (0031:171), accompagnement `parcours.ts`. |
| 08 | Rejoindre le cercle de son club | P0 | FAIT | Code et lien `/rejoindre` (`src/routes/rejoindre.tsx`, `src/lib/invitation.ts`), pacte (`hubs.tsx:42`). |
| 09 | Le club valide l'accès de Marc | P0 | FAIT | Validation par le responsable (`hubs.tsx:1815`), journal `hub_membership_log` (0036:75). |
| 10 | Choisir ses cercles : club et quartier | P0 | PARTIEL | On rejoint plusieurs hubs, mais on cherche hub par hub. Manque : périmètre actif affiché avant la recherche, recherche sur plusieurs hubs. |
| 11 | Créer un cercle de quartier | P1 | PARTIEL | Tout parent crée un hub de type Quartier (`hubs.tsx:2190`) et transmet le rôle (`hubs.tsx:1743`). Manque : mention « non officiel », QR. Qui le gère : à valider (deck, diapo 103). |
| 12 | Régler confidentialité, localisation et micro | P0 | FAIT | Écran « Qui voit quoi » (`qui-voit-quoi.tsx`). Aucune position stockée, pas de micro : rien à couper. |

## Parcours 2 — Besoin et recherche (13-32)

| N° | Titre | Prio | Statut | Preuve ou manque |
| --- | --- | --- | --- | --- |
| 13 | L'accueil met en avant le prochain trajet | P0 | FAIT | `accueil.tsx:250-280` (commit 829dff0) : aller et retour séparés, statut, chercher / proposer. Micro exclu. |
| 14 | Dicter son besoin en une phrase | P1 | EXCLU | Voix : interdit n° 7 (`docs/14` §4). |
| 15 | Relire ce que Mooveee a compris | P1 | EXCLU | Voix : interdit n° 7. |
| 16 | Transformer la demande dictée en fiche anonymisée | P1 | EXCLU | Voix : interdit n° 7. La règle « aucun prénom côté hub » est déjà tenue par `hub_trips_view` (0024). |
| 17 | Traiter les préférences dites à l'oral | P1 | À VALIDER | Le deck dit « règle à valider ». « Une conductrice » demande un genre déclaré : risque de discrimination (`docs/14` §4). Voix : interdit n° 7. |
| 18 | Choisir où chercher : club, quartier ou les deux | P1 | EXCLU | Voix : interdit n° 7. Le périmètre au doigt : voir 10. |
| 19 | Sans la voix : choisir le sens du trajet | P0 | FAIT | Aller et retour générés et liés (`src/lib/trips.ts:465`, `linked_trip_id`), regroupés par besoin (`src/lib/besoins.ts`). |
| 20 | Sélectionner les enfants concernés | P0 | FAIT | Choix des enfants du foyer dans la demande (`hubs.tsx:1052-1215`). |
| 21 | Décider si la fratrie voyage ensemble | P0 | FAIT | Ensemble ou séparément, contrôle des places (`hubs.tsx:1057`, `1104`). |
| 22 | Définir une fenêtre horaire réaliste | P0 | FAIT | Marges d'arrivée et de départ, temps de route (0026, `activites.tsx:32-98`). |
| 23 | Choisir des points de rendez-vous clairs | P0 | FAIT | Lieux publics nommés (0019, `PlaceField`), points du hub (`semaine.tsx:1713`). |
| 24 | Trajet direct ou relais | P0 | FAIT | Un relais : lieu, heure, adulte nommé (0036:310, `demande.$id.tsx:458`, `775`). |
| 25 | Vérifier les demandes avant publication | P0 | PARTIEL | Relecture côté offre (`semaine.tsx:1925`). Côté parent qui cherche, on ne publie pas de demande au hub : on demande une place sur une offre existante. |
| 26 | Suivre une recherche en cours | P0 | PARTIEL | Liste des demandes avec statut et échéance (`demandes.tsx:453`). Manque : recherche « en cours » sur plusieurs hubs, heure de dernière mise à jour. |
| 27 | Lire le macaron de compatibilité | P0 | À VALIDER | Macaron abandonné le 15/08 (`PLAN.md`). Le code trie par lieu puis écart horaire, fenêtre de 90 min (`hubs.tsx:141`, `209`). Le deck veut 15 min éliminatoires : seuil à trancher. |
| 28 | Explorer carte et liste sans exposer le domicile | P0 | EXCLU | Carte : fournisseur de fond de carte à choisir (`PLAN.md`). La liste existe. |
| 29 | Ouvrir le détail d'une possibilité | P0 | FAIT | Fiche de l'offre dans le hub (`HubTripCard`, `hubs.tsx:1033`). |
| 30 | Retour : aucun résultat dans le club | P0 | FAIT | Message sans culpabiliser, pistes, destination jamais changée (`hubs.tsx:994-1010`). « Prévenir le quartier » dépend de 31 et 80. |
| 31 | Demander de l'aide au cercle, à la voix | P1 | EXCLU | Voix : interdit n° 7. Diffusion au hub « à cadrer » (`PLAN.md`, planches 23 et 68). |
| 32 | Recevoir une réponse du cercle | P1 | À VALIDER | Suppose la demande diffusée au hub, encore à cadrer (`PLAN.md`). |

## Parcours 3 — Proposer une place (33-47)

| N° | Titre | Prio | Statut | Preuve ou manque |
| --- | --- | --- | --- | --- |
| 33 | Sophie dicte son offre | P1 | EXCLU | Voix : interdit n° 7. |
| 34 | Publier volontairement un trajet | P0 | PARTIEL | Choix du trajet, du hub, des places (`semaine.tsx:1689`). Manque : brouillon, publication sur une période (aujourd'hui trajet par trajet). |
| 35 | Déclarer places et siège adapté | P0 | PARTIEL | Places offertes (`semaine.tsx:1770`). Le siège est convenu dans la proposition (champ `booster`, 0034). Manque : rehausseur déclaré dans l'offre. |
| 36 | Vérifier ce que les familles verront | P0 | FAIT | Aperçu exact avant publication (`semaine.tsx:1925-1960`). |
| 37 | Recevoir une demande côté conducteur | P0 | FAIT | Un enfant, horaire, pas de prénom (`demandes.tsx:571`, `demande.$id.tsx`). |
| 38 | Accepter, demander une précision ou refuser | P0 | FAIT | `open_trip_request_discussion`, `refuse_trip_request` (0034:187, 211 ; `demande.$id.tsx:341-351`). |
| 39 | Demander l'ouverture du contact | P0 | FAIT | La demande vaut demande de contact, échéance visible (0034:28-30). |
| 40 | Accepter ou refuser le contact | P0 | FAIT | Fil Mooveee ; canal d'urgence facultatif dans la proposition (0034). |
| 41 | Continuer après un refus ou un silence | P0 | FAIT | `expire_trip_requests` (0034:415). |
| 42 | Discuter, puis revenir à l'accord | P0 | FAIT | Messages par demande (0034:123), récapitulatif seule référence (`demande.$id.tsx:1030`). |
| 43 | Construire la proposition structurée | P0 | FAIT | `propose_trip_request_terms` (0034:239, 0036:325) avec relais et receveur. Écart : le prénom est révélé à la réservation, le deck le veut à la proposition. |
| 44 | Relire le même récapitulatif des deux côtés | P0 | FAIT | Accord par numéro de version (`trip_request_approvals`, 0034:95 ; `demande.$id.tsx:549`). |
| 45 | Finaliser la réservation | P0 | FAIT | `reserve_trip_request` en une opération (0034:296). |
| 46 | Gérer un conflit de place ou une expiration | P0 | FAIT | Échec clair, demande ouverte (0034:308-313). |
| 47 | Participer aux frais du trajet | P1 | EXCLU | Interdits n° 1, 2 et 3 (0,43 €/km, 10 Mooves = 1 €, frais de 15 %). |

## Parcours 4 — Jour du trajet (48-65)

| N° | Titre | Prio | Statut | Preuve ou manque |
| --- | --- | --- | --- | --- |
| 48 | Ouvrir la fiche du jour | P0 | FAIT | `/trajet/:id` (`trajet.$id.tsx`), `trip_day_sheet` (0035:242, 0036:540). |
| 49 | Arriver au rendez-vous | P0 | FAIT | Événement `arrive_rdv` (`trajet.$id.tsx:326`), responsable inchangé. |
| 50 | Confirmer la prise en charge | P0 | FAIT | `prise_en_charge` (`trajet.$id.tsx:257`), attribuée au déclarant. |
| 51 | Partager sa progression (facultatif) | P2 | EXCLU | Position du conducteur : interdit n° 6, avis juridique (`PLAN.md`). |
| 52 | Suivre l'itinéraire convenu | P0 | PARTIEL | Points et relais dans la fiche ; changement de lieu = nouvelle version (0036). Pas de carte (fond de carte à choisir). |
| 53 | Le QR, une aide et pas une preuve | P2 | EXCLU | Avis juridique requis (`PLAN.md`). |
| 54 | Arriver au club et confier Emma | P0 | FAIT | `remise_declaree` puis `arrivee_finale` (`trajet.$id.tsx:271`, `298`). Confirmation par le club dans l'app : non prévue. |
| 55 | Le conducteur n'est pas là | P0 | FAIT | `absence` avec motif fermé (`trajet.$id.tsx:344`, 0037). Pas de transfert. |
| 56 | Annoncer un retard hors marge, à la voix | P0 | FAIT (0039 `trip_arrival_margin`, `src/lib/retard.ts`) | Retard avec heure estimée (`trajet.$id.tsx:334`). Voix exclue. Manque : comparaison avec la marge (« hors marge, décidez »). |
| 57 | Retour : récupérer Emma au club | P0 | FAIT | Le retour est un trajet séparé, avec son propre journal. |
| 58 | Recevoir Emma à la maison | P0 | FAIT | `remise_confirmee` par l'adulte qui reçoit (`trajet.$id.tsx:285`). |
| 59 | Le receveur est absent | P0 | FAIT | Responsable déduit des événements (`trip_child_custody`, 0035:77), adultes autorisés, plan de secours (`trajet.$id.tsx:216`). |
| 60 | Annuler avant la prise en charge (conducteur) | P0 | FAIT | Trajet annulé, familles prévenues (`notify_trip_cancelled`, 0031:138). Défaut : le mouvement Mooves de la réservation n'est pas contre-passé. |
| 61 | Annuler côté parent : Emma est malade | P0 | À FAIRE | `withdraw_trip_request` refuse une demande réservée (0034:225). Manque : annuler aller et retour réservés en un geste, place libérée, Mooves non débités. |
| 62 | Panne ou urgence après la prise en charge | P0 | FAIT | Annulation bloquée enfant à bord (`trips_guard_cancel_onboard`, 0035:216), incident, 112 (`trajet.$id.tsx:352-364`). |
| 63 | Continuer sans réseau ni batterie | P0 | PARTIEL | Copie locale de la fiche (`src/lib/fiche-trajet.ts:77`), bandeau hors ligne (`trajet.$id.tsx:151`). Manque : chiffrement, suppression après le trajet, actions en attente de synchro. |
| 64 | Clore la journée et son journal | P0 | FAIT | Journal en ajout seul, correction tracée (0035:22, `trajet.$id.tsx:481-542`). |
| 65 | Signaler un incident et bloquer | P0 | FAIT | `/signaler` à catégories fermées (`signaler.tsx:26`, 0030, 0037), blocage `block_household_from_request` (0036:243). |

## Parcours 5 — Ajuster et répéter (66-77)

| N° | Titre | Prio | Statut | Preuve ou manque |
| --- | --- | --- | --- | --- |
| 66 | Proposer un changement essentiel | P0 | FAIT | Nouvelle version après réservation, l'ancien plan reste en vigueur (0036:325). |
| 67 | Comparer et accepter la nouvelle version | P0 | FAIT (`src/lib/proposition.ts`, « Ce qui change ») | Plan en vigueur et version proposée affichés ensemble (`demande.$id.tsx:529-549`). Manque : différences surlignées en texte. |
| 68 | Refuser sans perdre le plan | P0 | FAIT | `reject_trip_request_proposal` (0036:434). |
| 69 | Petit retard dans la marge, à la voix | P0 | FAIT | Retard = simple estimation, sans nouvel accord. Voix exclue. |
| 70 | Proposer de garder un lien | P1 | FAIT | `propose_family_link` (0036:211). « Après trois trajets réussis » : paliers de confiance à définir. |
| 71 | Accepter le lien sans rien réserver | P1 | FAIT | `accept_family_link` (0036:229), `RelationsFamilles` dans `foyer.tsx:359`. |
| 72 | Retirer un lien ou bloquer | P1 | FAIT | Retrait (`fl_member_delete`) et blocage séparés (0036:147-190). |
| 73 | Créer une série à la voix | P1 | EXCLU | Voix : interdit n° 7. Les séries au doigt existent (activités récurrentes). |
| 74 | Accepter les dates d'une série | P1 | À FAIRE | Chaque date se négocie seule. Manque : accepter une liste de dates explicites en un geste. |
| 75 | Modifier une seule date | P1 | FAIT | `move_trip_occurrence` (0036:478) ; si une autre famille est concernée, modification versionnée. |
| 76 | Modifier ou arrêter les dates futures | P1 | PARTIEL | Arrêt : `stop_activity_series` (0036:504, `activites.tsx:598`). Manque : changer l'heure des dates futures avec la liste exacte et de nouveaux accords. |
| 77 | Fin de saison : tout arrêter proprement | P2 | PARTIEL | Arrêt de la série. Manque : un geste qui ferme aussi les offres et propose de quitter le hub. |

## Parcours 6 — Vie du cercle (78-91)

| N° | Titre | Prio | Statut | Preuve ou manque |
| --- | --- | --- | --- | --- |
| 78 | Relier le club et le quartier | P1 | EXCLU | Liens entre hubs gelés (`CLAUDE.md`, v4 §6 ; `hub_relations` en `prepared`, 0020). |
| 79 | Voir d'où vient une possibilité | P1 | EXCLU | Dépend de 78. Aujourd'hui chaque offre est listée dans la page de son hub. |
| 80 | Demande urgente ciblée, à la voix | P1 | À FAIRE | Version au doigt, voix exclue. `PLAN.md` la disait « à cadrer » ; `docs/14` la range dans le code sans décision à attendre. |
| 81 | Modérer le cercle et suspendre un accès | P1 | FAIT | `ModerationHub` (`hubs.tsx:948`), `hub_member_suspensions` (0036:53), `trip_request_allowed` (0036:283). |
| 82 | Consulter ses Mooves | P1 | FAIT | `equilibre.tsx` : journal privé, aucun classement. Le mot « solde » du deck reste interdit dans l'interface. |
| 83 | Être créditée après le trajet | P1 | À FAIRE | Le mouvement se fait à la réservation (0034:330-340). Le deck le veut à la remise confirmée (point « à confirmer » de `docs/13`). Le deck dit 25 Mooves, le barème commence à 30. |
| 84 | Solde insuffisant | P2 | EXCLU | Paiement : interdits n° 1 et 2. |
| 85 | Convertir ses Mooves en bon | P2 | EXCLU | Bon d'achat, valeur : interdits n° 1 et 2. |
| 86 | Comprendre l'état d'une notification | P0 | PARTIEL | Cloche et « vu » (`seen_at`, 0031 ; `notifications.tsx:77`). Manque : états envoyé / reçu, push et e-mail, renvoi. |
| 87 | Le mode accessible, voix comprise | P0 | FAIT, voix exclue (`src/lib/affichage.ts`, carte Affichage du Foyer) | Libellés `aria`, statuts en texte. Manque : écran de réglages (taille, contraste, animations, langue). Voix exclue. |
| 88 | Le tableau du gestionnaire de cercle | P0 | PARTIEL | Membres, demandes en attente, journal, suspensions (`ModerationHub`). Manque : signalements (lisibles par leur seul auteur, 0001:685), indicateurs. |
| 89 | Mesurer l'impact collectif | P1 | PARTIEL | Calcul en base `compute_impact_snapshots` (0023:91), aucun écran. Ni km ni CO₂ : aucune distance sur les trajets. |
| 90 | Gérer ses données et supprimer son compte | P0 | FAIT (export 0037 + demande de suppression traitée par une personne) | Export (0037:105, `qui-voit-quoi.tsx:106`), retrait du consentement photo. Suppression : demande via `/signaler`, faite par l'opérateur (`erase_user`, 0021). Manque : bouton dédié, délais affichés, politique de conservation validée. |
| 91 | Se préparer sans compter sur les notifications | P0 | FAIT (0039 `note_call_attempt`, « J’ai tenté d’appeler ») | Appel direct, plan de secours, copie hors ligne (`trajet.$id.tsx:216`). Manque : noter l'appel tenté. |

## 1. Planches À FAIRE, par priorité

| Priorité | N° | Travail | Taille |
| --- | --- | --- | --- |
| P0 | 61 | Annulation par le parent d'une réservation, aller et retour en un geste, avant la prise en charge. Place libérée, conducteur prévenu, Mooves contre-passés. Corriger au passage la planche 60 (même contre-passation). | M |
| P1 | 83 | Déplacer le mouvement Mooves de la réservation à la remise confirmée. Dédoublonnage, correction tracée. À confirmer avec Stéphane (`docs/13`). | M |
| P1 | 80 | Demande urgente ciblée au doigt : destinataires, échéance, arrêt des notifications, sans adresse ni prénom. Cadrer la sur-sollicitation. | M |
| P1 | 74 | Accepter une série de dates en un geste, chaque date gardant son statut et son historique. | L |

Partiels P0 qui pèsent le plus pour le pilote :

| N° | Manque | Taille |
| --- | --- | --- |
| 86 | Push PWA et e-mail, états envoyé / vu | L |
| 01 | SMTP Brevo (e-mail réel) | S |
| 10, 25, 26 | Périmètre de recherche affiché, recherche sur plusieurs hubs | M |
| 88 | Signalements du hub visibles du gestionnaire | S |
| 90 | Bouton « Supprimer mon compte », délais affichés | S |
| 63 | Copie hors ligne supprimée après le trajet | S |
| 67 | Différences surlignées entre versions | S |
| 56 | Retard comparé à la marge | S |
| 03 | Refuser l'invitation, quitter le foyer | S |
| 35 | Rehausseur déclaré dans l'offre | S |

## 2. Planches qui contredisent un interdit de CLAUDE.md

| N° | Ce que dit la planche | Interdit |
| --- | --- | --- |
| 47 | 0,43 €/km, 10 Mooves = 1 €, frais de service de 15 % | n° 1 (valeur, taux de conversion), n° 2 (paiement), n° 3 (montant indexé sur le trajet) |
| 84 | Payer quand le solde ne couvre plus la participation | n° 1 et n° 2 |
| 85 | Convertir ses Mooves en bon chez un partenaire | n° 1 (convertibles, valeur) et n° 2 (bon d'achat) |
| 51 | Partager la position du conducteur pendant le trajet | n° 6 (zéro géolocalisation enfant), avis juridique |
| 14, 15, 16, 17, 18, 31, 33, 56, 69, 73, 80 | Voix transcrite et interprétée (prénom de l'enfant dans la phrase) | n° 7, sauf transcription sur le téléphone et rien d'identifiant vers une IA |
| 17 | Trier par « conductrice » | Pas un interdit numéroté : demande un genre déclaré, risque de discrimination (`docs/14` §4) |
| 82, 84 | Le mot « solde » à l'écran | Vocabulaire imposé de `CLAUDE.md` (pas un des neuf interdits) |

> Mise à jour du 20/12 au soir : planches 03, 56, 67, 87, 90 et 91 passées de PARTIEL à FAIT (branche `piste-c`).
