# Décisions de Stéphane du 26/12/2026 (réponse au mail des corrections du 25/12)

Font foi pour l'étape 2, avec le dossier de l'étape 2. Le complément et les
planches V5 sont « la vision » ; la liste de travail reste le dossier.

a. Brevo : go pour le plan gratuit, logo compris. Rien de payant sans accord
   écrit. Adresse du compte : « adresse Mooveee », sans préciser laquelle
   [UNCLEAR : à demander avant de créer le compte].
b. Blocage avec un trajet réservé : le trajet est annulé au moment du
   blocage, après une confirmation « Un trajet est réservé avec cette
   famille. Il sera annulé. ». L'autre famille reçoit seulement « Trajet
   annulé » (blocage invisible) et son besoin repart en recherche.
c. « Je passe par là » reste en lien sous le calendrier.
d. Animation de fin de trajet : « Aide apportée : +30 » (jamais « gagné »).
e. Lot 17 : l'équilibre n'est visible que par la famille elle-même. Aucun
   chiffre au niveau du cercle pour l'instant (à revoir après le pilote).
f. Lot 6 : « relance » = rappel automatique, jamais une acceptation ni une
   attribution à la place du conducteur.
g. Position du téléphone : utilisée sur le moment, jamais enregistrée.
   Photo, plaque et voiture visibles seulement par les familles qui ont un
   trajet réservé avec le conducteur. Numéro de téléphone demandé seulement
   si le parent active le SMS. Tout entre dans l'AIPD avant le pilote.

## Message suivant de Stéphane (26/12)

À faire juste après le lot 0, avant les autres lots (base de la navigation,
complément du dossier) :
1. Onglet Accueil en premier dans la barre du bas. Rouvrir l'app ramène
   toujours à l'accueil.
2. Flèche retour en haut à gauche, à côté du logo, sur tous les écrans sauf
   l'accueil.
3. Bouton retour du téléphone : écran précédent, puis accueil ; il ne ferme
   l'app que depuis l'accueil.
4. « L'essentiel d'abord » : un seul bouton principal par écran, le reste
   replié (accueil : trois boutons par trajet + deux tuiles ; le calendrier
   répète le bloc de l'accueil). Référence : planches V5.
Incohérences :
- Bandeau « 2 dépôts à confirmer » sur le trajet test du vendredi 25 alors
  que Demandes dit « Réservée » : le statut ne suit pas les déclarations.
- « Domicile » encore visible sur les anciens trajets (bandeau) : remplacer à
  l'affichage par le lieu convenu ou la commune.
Grille horaire et couleurs du calendrier : lot 11, ordre conservé.
V5 corrigée reçue : plus de « gagnés » ni de « solde » à l'écran.

## Messages de Stéphane du 26/12 soir (WhatsApp, 13:40 à 22:42)

Texte complet : `whatsapp-2026-12-26-soir.txt`. Pièce : `Mooveee Visite application.pdf`.

- Quatre remarques (Maison dans le calendrier, Domicile dans Demandes,
  bandeau du 25, « Nouveau » illisible) : corrigées dans 2a091b4, en ligne.
- Brevo : propriétaire du compte = contact@mooveee.app, boîte partagée,
  mot de passe dans un gestionnaire (jamais WhatsApp), double
  authentification sur la boîte et sur Brevo. Sert aussi de contact
  parents et RGPD. Expéditeur des alertes : alertes@mooveee.app proposé.
  Domaine et mails chez LWS.
- Question ouverte : le domaine est-il enregistré au nom de Stéphane ?
  (whois public muet, à vérifier dans le compte LWS.)
- AIPD : projet à venir de Stéphane, points techniques à compléter par Ben.
- Nouvelle visite en 8 écrans plein écran : à intégrer au lot 9, avant le
  pilote. Retirer la phrase « votre domicile reste “Domicile” »
  (decouvrir.tsx).
- Décision : tous les lots (0 à 17) faits avant le pilote. Gel une semaine
  avant ; pilote de six semaines, un seul cercle.
- Demande : estimation du nombre de paquets et des disponibilités de Ben.
  Proposition : 8 paquets.

## 27/12 : adresses et domaine (vérifié dans le panneau LWS)

- contact@mooveee.app et alertes@mooveee.app créées par Ben chez LWS.
- Le domaine mooveee.app appartient au compte LWS-119832, celui de Ben
  (pas de Stéphane). Changement de propriétaire possible par
  « Transmission Intra LWS Panel » vers un compte LWS de Stéphane.
- DNS actuel : SPF `-all` sans Brevo, DMARC `p=quarantine`. Avant le
  premier envoi Brevo : authentifier le domaine dans Brevo (code TXT +
  DKIM) et ajouter Brevo au SPF, sinon les alertes partent en spam.

## 27/12 : Brevo

- Compte Brevo créé par Ben avec contact@mooveee.app (plan gratuit).
- Domaine authentifié : TXT `brevo-code` sur @, CNAME `brevo1._domainkey`
  et `brevo2._domainkey` vers `b1/b2.mooveee-app.dkim.brevo.com`, ajoutés
  dans la zone LWS. DMARC existant (`p=quarantine`) gardé, accepté par Brevo.
- Expéditeur : alertes@mooveee.app, nom « Mooveee ».
- Reste : clé API Brevo, posée par Ben dans les secrets Supabase (jamais
  dans le chat ni le dépôt), au moment de brancher l'email des alertes.
