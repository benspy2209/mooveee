# Cartes et itinéraires (lot C du retour du 30/12/2026)

Note technique et budgétaire. Prix relevés le 30/12/2026 sur le web : les
pages officielles font foi, certains chiffres ci-dessous viennent de sites
tiers et sont signalés comme tels.

## Solution retenue

| Brique | Choix | Coût pilote |
| --- | --- | --- |
| Affichage de carte | MapLibre GL JS 6 (licence BSD-3-Clause), chargé à la demande | 0 € |
| Fond de carte | Tuiles vectorielles OpenFreeMap, style Mooveee (`src/lib/carte-style.ts`) | 0 € |
| Itinéraires par les rues | Edge Function `trace` → moteur OSRM (variable `OSRM_URL`) | 0 € au départ, voir plus bas |
| Durée « vaut un appel » | Fonction `itineraire` existante (Google Routes, plafond 4 000/mois) | inchangé |

Fichiers : `src/components/Carte.tsx`, `src/components/ListeCarte.tsx`,
`src/lib/carte-style.ts`, `src/lib/trace.ts` (+ tests),
`supabase/functions/trace/index.ts`.

## Fond de carte : OpenFreeMap

- Instance publique gratuite, sans clé, sans compte, sans cookie, sans
  limite annoncée de vues ou de requêtes ; fournie « en l'état », sans SLA.
  Une offre avec sous-domaine dédié et SLA existe pour les entreprises.
  Sources : [openfreemap.org](https://openfreemap.org),
  [conditions](https://openfreemap.org/tos/).
- Attribution obligatoire : « OpenFreeMap · © contributeurs OpenStreetMap »
  (déjà dans le style, en bas à droite de chaque carte).
- Plan B si l'instance publique tombe ou change de politique : MapTiler Cloud
  Flex, autour de 25 à 30 $/mois pour environ 25 000 sessions par mois
  (chiffres de sites tiers : [Stadia](https://stadiamaps.com/switch-to-stadia/from-maptiler/),
  [freetier.co](https://freetier.co/directory/products/maptiler) ; page
  officielle : [maptiler.com/cloud/pricing](https://www.maptiler.com/cloud/pricing/)).
  Le style Mooveee resterait le même (schéma OpenMapTiles) : seule l'URL de
  la source change.

## Itinéraires par les rues : OSRM

La fonction `trace` reçoit 2 à 4 points publics (coordonnées arrondies à
~100 m, rien d'autre), interroge OSRM et renvoie le trait (GeoJSON), la
durée et la distance, tronçon par tronçon. Le détour = trajet départ →
rendez-vous → activité moins trajet départ → activité
(`detour()` dans `src/lib/trace.ts`). Toujours affiché « environ ».

**Serveur par défaut : FOSSGIS (routing.openstreetmap.de).** Politique
d'usage ([about](https://routing.openstreetmap.de/about.html)) : au plus
une requête par seconde, pas d'usage intensif ni de moissonnage, un
User-Agent valide, l'attribution OpenStreetMap. La fonction respecte une
requête par seconde et limite chaque parent à 20 traces par minute.
Acceptable pour un pilote de quelques familles. **Pas pour la production.**

Options pour la suite, par ordre de préférence :

1. **OSRM auto-hébergé, extrait Belgique** (Geofabrik, ~600 Mo) sur un petit
   VPS. 4 Go de RAM suffisent pour la Belgique en profil voiture. Hetzner
   CX23 (2 vCPU, 4 Go) : environ 4 à 6 €/mois HT selon la date de
   l'augmentation 2026 ([annonce Hetzner](https://www.hetzner.com/pressroom/new-cx-plans),
   [comparatif août 2026](https://kimmo.suominen.com/stuff/cpc-2026-08.txt)).
   Données mises à jour par un cron hebdomadaire. Il suffit ensuite de
   poser `OSRM_URL` dans les secrets Supabase.
2. **OpenRouteService** : clé gratuite, 2 000 itinéraires par jour, 40 par
   minute ([plans](https://openrouteservice.org/plans/)). Gratuit mais
   demande d'adapter la fonction (format ORS, clé en secret).
3. **GraphHopper** : gratuit seulement en non commercial (500 crédits/jour) ;
   offre Basic autour de 69 €/mois selon des sites tiers
   ([prix officiels](https://www.graphhopper.com/pricing/)).

Estimation de volume pilote : une fiche ouverte = 1 à 2 traces (mises en
cache dans l'appareil), un macaron conducteur = 2 traces. Quelques centaines
de traces par jour au plus : l'option 1 ou 2 couvre largement.

## Position Google

- Google reste coupé pour les lieux (flags `VITE_LIEUX_GOOGLE` /
  `LIEUX_GOOGLE`) tant que la juriste n'a pas validé les conditions EEE.
- Les traits par les rues **ne peuvent pas** venir de la fonction
  `itineraire` (Google Routes) : les règles Google demandent que les
  résultats Routes affichés sur une carte le soient sur une carte Google, et
  les conditions EEE (depuis le 8 juillet 2025) restreignent encore l'usage
  « avec une carte quelle qu'elle soit »
  ([politique Routes API](https://developers.google.com/maps/documentation/routes/policies),
  [adaptations EEE](https://developers.google.com/maps/comms/eea/routes)).
  La fonction `itineraire` garde son usage actuel (une durée chiffrée, sans
  carte) ; tout ce qui est dessiné passe par OSRM.

## Règles tenues par les briques

- Seulement des points publics sur une carte : jamais un domicile, jamais
  une adresse de travail. Pas de géolocalisation automatique.
- Le demandeur ne voit que rendez-vous → activité, jamais le départ ni le
  trajet complet du conducteur (à faire respecter à l'intégration : ne
  passer à `<Carte>` que ces points-là côté demandeur).
- Liste et Carte montrent les mêmes informations et les mêmes boutons ; la
  vue choisie est mémorisée par écran sur l'appareil.
