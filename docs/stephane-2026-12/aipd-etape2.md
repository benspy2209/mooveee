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

## Durées de conservation à fixer
- Relations entre cercles, accords de tour de rôle terminés, compteur
  d'appels mensuel : proposer une purge (par exemple 12 mois après la fin).
