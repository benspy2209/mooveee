# Étape 2 : traitements à ajouter à l'AIPD (27/12/2026)

À transmettre au professionnel qui valide l'AIPD. Aucun de ces traitements
ne touche une donnée d'enfant au-delà de ce qui existait déjà (prénom dans
le foyer, rattachement à un trajet réservé).

## Lot 14 · Zone de départ et itinéraires
- Donnée : commune choisie par le parent, centre public arrondi à 2
  décimales (environ 1 km), rayon. Consentement explicite et daté, retrait
  en un appui (« Retirer »). Jamais d'adresse.
- Itinéraires (Edge Function `itineraire`, pas encore déployée) : vers
  Google Routes, uniquement des coordonnées arrondies de lieux publics ou
  de communes, sans nom, sans identifiant, sans enfant. Compteur mensuel
  d'appels sans donnée personnelle. Sans clé Google, estimation locale.
- Transfert hors UE possible (Google) : base légale et clauses à vérifier.

## Lot 15 · Cercle de chemin
- Deux cercles reliés par leurs deux responsables. Les familles d'un
  cercle relié voient un trajet publié : prénom du conducteur, lieux
  publics (jamais un domicile : seulement le point de rendez-vous),
  nombre d'enfants (un compte, pas de prénom).

## Lot 16 · Élargissement par un intermédiaire
- Montré à une famille hors des cercles : prénom du conducteur, distance
  arrondie au km entre deux communes, prénom de l'intermédiaire et nom du
  cercle commun.
- Lien calculé à chaque lecture à partir de « invité par » (0048) : il
  tombe dès que l'intermédiaire quitte le cercle.
- Refus réciproque dans Mon foyer (accepté par défaut, décision 15).
  [À trancher par l'AIPD : accepté par défaut ou consentement préalable.]
- « Écrire à l'intermédiaire » : un message privé de 500 caractères au
  plus, en notification.

## Lot 17 · Tour de rôle
- Accord entre 2 et 4 familles, accepté par chacune. Les familles de
  l'accord voient « Famille de <prénom> » et qui conduit quel jour.
- Équilibre : chaque famille ne voit que le sien, en mots (« Équilibré »,
  « un peu plus », « un peu moins »), jamais le compte des autres.

## Lots 12-13 · Demande au foyer, récapitulatif, suspension
- Dates de suspension d'un parent (sans motif), réglages d'heure du
  récapitulatif. Visibles par le foyer seulement.

## Recherche des lieux : Google coupé (28/12, dossier budget de Stéphane)

Suite au dossier « Estimation des coûts techniques » du 27/12 : la recherche
de lieux passe par l'annuaire Mooveee (table `places`), puis OpenStreetMap
(Photon). Google est coupé côté application (`VITE_LIEUX_GOOGLE`) et côté
serveur (`LIEUX_GOOGLE` dans la fonction `lieux`) tant que la juriste n'a
pas confirmé les conditions Google EEE. Aucun lieu Google n'a jamais été
enregistré en prod (vérifié le 28/12 : 0 ligne `coords_source = google`).
La fonction `itineraire` (Google Routes) n'est appelée par aucun écran :
2 appels de test en décembre.

## Recherche Google des lieux et points de rendez-vous (27/12, 0068)
- Ce qui part chez Google pendant la recherche : le texte tapé (100
  caractères au plus) et un centre arrondi à deux décimales (un
  kilomètre), via la fonction Edge `lieux`, jamais depuis le navigateur.
  Aucun nom, aucun enfant, aucun foyer. Journaux : longueur et statut,
  jamais le texte. Google voit l'IP de Supabase, pas celle du parent.
- Une saisie qui ressemble à une adresse de maison (« rue des Lilas 12 »)
  n'est envoyée nulle part. Les résultats Google de type adresse précise
  sont écartés. La base refuse tout point de rendez-vous avec un numéro
  de maison (trigger), quel que soit le chemin d'écriture.
- Conservé : place_id Google, adresse publique du lieu, position, date.
  Les conditions Google limitent la conservation des coordonnées (30
  jours dans la version consultée) : rafraîchissement à prévoir ou
  coordonnées OpenStreetMap. [À trancher.]
- Points de rendez-vous : auteur et foyer de l'auteur gardés pour la
  modération ; choix des familles (point × foyer) gardés pour décider
  quand suggérer un point. Lisibles par le foyer seulement.
- Secours sans Google : Photon (OpenStreetMap, §3.3 de l'inventaire).
- Plafond mensuel dans la fonction (8 000 recherches, 4 000 fiches) :
  au-delà, retour automatique sur OpenStreetMap.

## Durées de conservation à fixer
- Relations entre cercles, accords de tour de rôle terminés, compteur
  d'appels mensuel : proposer une purge (par exemple 12 mois après la fin).
