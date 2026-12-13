# Les 82 cas de figure (planches) — envoyés par Stéphane, reçus le 13/12/2026

Texte transmis par Ben le 13 décembre 2026, recopié tel quel. Priorités
P0 / P1 / P2 telles qu'indiquées par le porteur.

**Écarts avec les règles du projet, à trancher avant tout code** (voir
`CLAUDE.md`, les neuf interdits) :

- **Planche 72** (achat de Mooves, prix, paiement) et **planche 73**
  (excédent converti en bon d'achat) contredisent les interdits n° 1 et 2
  et la Note d'arbitrage Mooves v2 §5. Elles sont marquées P2 par le
  porteur. **Non codables en l'état.**
- **Planche 71** parle de « montant » et de « reçu » associés au trajet :
  compatible seulement si « montant » désigne le compteur d'équilibre
  sans valeur financière. À reformuler.
- **Planche 70** emploie « solde », « crédits », « transactions » :
  vocabulaire interdit dans l'interface. Le fond (journal privé) est déjà
  en place sous le libellé « équilibre d'entraide ».
- **Planches 42, 76, 77** (suivi en direct, QR) : P2, rien n'est écrit,
  et la position du conducteur pendant un trajet avec enfant touche
  l'interdit n° 6. Avis juridique avant tout code.
- **Planches 16, 75** (voix) : voir `docs/10-PLAN-PILOTE-DECEMBRE.md` § 4.

---

## Accès et sécurité

**Planche 1 — Rejoindre Mooveee par invitation (P0).** L'adulte ouvre une invitation limitée à un hub précis, par exemple un club ou une école. Avant validation, il ne voit aucun trajet ni calendrier ; il demande l'accès, vérifie son numéro, indique son lien avec le hub et accepte les règles de confidentialité. Le code confirme qu'il a été invité, mais ne prouve ni son identité ni son autorisation pour chaque enfant.

**Planche 2 — Vérifier le compte adulte (P0).** L'adulte indique son nom, vérifie ses coordonnées et choisit sa langue. Après vérification du canal et validation de son appartenance au hub, son accès adulte est activé et il peut créer son foyer. L'application ne crée pas de profil public et ne demande pas de pièce d'identité par défaut.

**Planche 3 — Créer le foyer et choisir les responsables (P0).** Le responsable ajoute un co-responsable ou invite un autre adulte, puis définit qui peut créer une demande et qui peut la confirmer. Les rôles peuvent varier selon les enfants. Seuls les membres autorisés du foyer voient ces informations ; l'application ne tranche pas les désaccords de garde entre adultes.

**Planche 4 — Créer une fiche enfant minimale (P0).** Le foyer indique un prénom usuel ou un alias, les activités et lieux habituels, ainsi que les besoins utiles au transport, comme un dispositif de siège adapté. Les informations d'urgence sont facultatives. La fiche reste modifiable et supprimable ; les diagnostics et détails médicaux ne sont pas collectés sans nécessité démontrée.

**Planche 5 — Désigner les adultes autorisés (P0).** Pour chaque enfant, le foyer précise qui peut demander un trajet, conduire ou recevoir l'enfant ; les invitations en attente restent visibles. Les autorisations sont modifiables ou révocables et se rapportent à un rôle et au trajet concerné. Le fait d'être relié à une famille dans Mooveee ne donne jamais, à lui seul, le droit de récupérer un enfant.

**Planche 6 — Valider l'appartenance au hub (P0).** Le gestionnaire examine une demande d'accès à partir d'informations sur l'adulte et son invitation, sans consulter les trajets privés des familles. Une fois l'accès approuvé, le membre peut voir les offres qui lui sont autorisées et peut quitter le hub. Les validations et révocations sont journalisées.

**Planche 7 — Choisir les hubs et autorisations (P0).** Le foyer choisit les périmètres dans lesquels il souhaite chercher : hub de confiance, hub de chemin ou hub de proximité. Les autres hubs restent désactivés tant qu'ils ne sont pas autorisés. Avant chaque recherche, l'application indique clairement le périmètre utilisé et permet de gérer les accès.

**Planche 8 — Régler confidentialité et localisation (P0).** Avant tout accord, la carte n'affiche qu'une zone approximative ; le point exact n'est partagé qu'avec les participants autorisés au trajet. Le calendrier et les lieux privés restent masqués, et le suivi en direct est désactivé par défaut. L'adulte peut consulter et retirer ses permissions ; l'application explique qui voit chaque donnée et quand le partage s'arrête.

## Besoin et recherche

**Planche 9 — Repérer un besoin depuis le calendrier (P0).** Le parent voit le calendrier privé de son foyer et choisit une activité à organiser. L'activité et l'heure déjà connues sont préremplies ; il choisit un seul besoin à la fois et peut décider d'organiser l'aller, le retour ou les deux. L'aller ne crée pas automatiquement le retour.

**Planche 10 — Choisir le sens du déplacement (P0).** Le parent précise s'il cherche l'aller, le retour ou les deux. Si les deux sont sélectionnés, l'application crée deux demandes liées mais indépendantes, chacune avec ses propres horaires et son propre statut. Terminer l'aller ne signifie donc pas que le retour est organisé.

**Planche 11 — Sélectionner les enfants concernés (P0).** Le parent choisit l'enfant concerné parmi ceux de son foyer, puis vérifie l'activité et l'horaire. Il peut ajouter un autre enfant seulement si son rôle l'y autorise. Si plusieurs enfants sont sélectionnés, l'application lui demande s'ils voyageront ensemble ou feront l'objet de demandes séparées.

**Planche 12 — Décider si la fratrie voyage ensemble (P0).** Le parent indique si les enfants voyagent dans le même véhicule ou ont des demandes distinctes. L'application compare les places nécessaires à la capacité déclarée et conserve un statut pour chaque enfant. Une offre avec une seule place ne peut pas être présentée comme une solution complète pour deux enfants.

**Planche 13 — Définir une plage horaire réaliste (P0).** Le parent définit l'heure ou la plage de prise en charge, l'heure limite d'arrivée et, si nécessaire, une marge pour la marche ou le stationnement. L'application distingue l'heure d'arrivée exigée de l'estimation du temps de route. Elle ne garantit pas une heure d'arrivée lorsque la circulation ou le temps de marche ne sont pas connus.

**Planche 14 — Choisir un point de rendez-vous clair (P0).** Le parent choisit le départ et la destination, par exemple une entrée d'école et l'entrée principale du club. La carte peut montrer une zone approximative aux autres familles, mais pas les lieux privés précis avant l'accord. Le repère final doit être utilisable, sûr et non ambigu ; « près du club » ne suffit pas comme adresse de rendez-vous.

**Planche 15 — Définir le type de trajet ou relais (P0).** Le parent choisit un trajet direct ou un parcours comportant un relais. Chaque segment précise l'adulte responsable, le lieu et l'heure du transfert. Pour le pilote, un seul relais planifié est prévu ; aucun segment ne peut rester sans adulte nommé pour prendre la responsabilité de l'enfant.

**Planche 16 — Saisir le besoin par la voix (P1).** Le parent peut dicter sa demande après avoir activé le micro. La transcription remplit le même formulaire que la saisie manuelle ; l'enfant, les lieux et les horaires sont affichés pour vérification. La voix reste facultative et ne publie ni ne réserve rien sans relecture et confirmation humaine.

**Planche 17 — Vérifier la demande avant publication (P0).** Avant l'envoi, le parent relit l'enfant, le sens, le jour, l'horaire et les informations qui seront visibles dans le hub. L'application précise qu'aucune place n'est encore réservée, que le retour n'est pas inclus et qu'aucune adresse privée n'est publiée. Le parent peut revenir corriger la demande sans perdre les informations saisies.

**Planche 18 — Montrer une recherche en cours (P0).** Après publication, la demande reste consultable depuis le calendrier, avec le périmètre visé et l'heure de la dernière mise à jour. L'application affiche les possibilités disponibles et leur état, sans les présenter comme des réservations. Une demande technique envoyée par l'application ne signifie pas qu'une offre réelle ou une réponse a été reçue.

**Planche 19 — Expliquer le macaron de compatibilité 2D (P0).** Le macaron montre le compromis entre le détour ou la distance et l'écart horaire. Les places disponibles et les contraintes de siège sont vérifiées séparément. La couleur peut indiquer le hub autorisé, mais ne mesure jamais la confiance ou la fiabilité d'une personne ; le résultat explique ses estimations et ses limites.

**Planche 20 — Explorer carte et liste sans exposer le domicile (P0).** Le parent compare les mêmes résultats sur la carte ou dans une liste, avec les mêmes filtres conservés lorsqu'il change de vue. Les lieux privés restent approximatifs ; le zoom ne révèle pas une coordonnée cachée. Chaque possibilité de la liste permet d'ouvrir son détail.

**Planche 21 — Ouvrir le détail d'une possibilité (P0).** Le parent examine le trajet proposé, les segments et les adultes concernés avant de demander un contact. Il voit notamment si un autre adulte doit prendre le relais et si la capacité reste à confirmer. Les coordonnées restent cachées et aucun trajet n'est réservé ; les autres possibilités restent accessibles.

**Planche 22 — Gérer une recherche sans résultat (P0).** Si aucune offre ne correspond, l'application propose de modifier les filtres, l'horaire ou le point, d'élargir la recherche aux hubs déjà autorisés ou de demander de l'aide. Le besoin initial reste enregistré et peut être repris plus tard. La destination n'est jamais changée silencieusement et le parent n'est pas culpabilisé.

**Planche 23 — Demander de l'aide au hub sans diffusion excessive (P1).** Le parent peut envoyer au hub autorisé un message prévisualisé indiquant le jour, l'heure limite et le type de besoin. L'adresse précise et les détails inutiles sur l'enfant ne sont pas diffusés. Les réponses ne sont pas garanties et ne réservent aucune place ; le parent voit les destinataires et peut arrêter les notifications.

**Planche 24 — Traiter une réponse reçue du hub (P1).** Une réponse d'un membre, par exemple une personne qui passe près du club, apparaît comme une nouvelle possibilité à examiner. Le lieu exact, le contact et la capacité restent à convenir ou à confirmer. Le parent peut demander le contact, comparer cette piste aux autres ou l'ignorer ; la réponse ne vaut ni acceptation ni réservation.

## Offre et réservation

**Planche 25 — Publier volontairement un trajet conducteur (P0).** Le conducteur choisit lui-même un trajet de son calendrier privé et décide quoi partager, à quel hub et pour quelle période. Il sélectionne les lieux, l'horaire et le segment proposé. L'application ne publie jamais tout son calendrier et permet de garder une offre en brouillon.

**Planche 26 — Déclarer places et contraintes de siège (P0).** Le conducteur indique le nombre de places réellement utilisables, les dispositifs de retenue adaptés disponibles et qui les fournit ou les installe. Il peut ajouter les contraintes utiles, comme les bagages. Une offre n'est compatible que si la capacité et les besoins nécessaires au transport ont été confirmés.

**Planche 27 — Vérifier le partage avant publication (P0).** Le conducteur prévisualise ce que verra le parent demandeur : destination, zone approximative de départ, places, plage horaire et nom d'usage. Après publication, une famille peut proposer un trajet compatible, mais aucune réservation n'est encore faite. L'offre peut être retirée ; une fois une demande engagée, la version négociée doit être préservée.

**Planche 28 — Voir une demande reçue côté conducteur (P0).** Le conducteur reçoit les informations minimales nécessaires pour décider s'il répond : jour, nombre d'enfants, plage horaire et besoin de siège déclaré. Il peut ouvrir un contact, demander une précision ou refuser. Les coordonnées et détails supplémentaires ne sont pas partagés sans accord.

**Planche 29 — Accepter, demander une précision ou refuser (P0).** Le conducteur choisit distinctement de discuter, de poser une question ou de refuser. La réponse est enregistrée et l'autre parent est informé ; un refus n'exige pas de motif et ne supprime pas sa demande. Une réponse positive ouvre une négociation mais ne réserve pas de place.

**Planche 30 — Demander l'ouverture du contact (P0).** Le parent demandeur sollicite l'autorisation d'échanger avec le conducteur en indiquant le trajet concerné. L'application affiche une échéance, garde les coordonnées masquées et laisse les autres possibilités accessibles. L'accord au contact est séparé de l'accord de transport ; le silence ne déclenche pas des relances sans fin.

**Planche 31 — Accepter ou refuser le contact (P0).** Le conducteur choisit d'ouvrir ou non la conversation. S'il accepte, un échange dans Mooveee devient disponible ; partager un numéro ou poursuivre par téléphone ou WhatsApp reste facultatif. L'ouverture du contact ne réserve pas le trajet : les conditions doivent encore être définies et approuvées.

**Planche 32 — Poursuivre après refus ou silence (P0).** Si le contact est refusé ou expire, aucune coordonnée n'est révélée et la demande n'est pas réservée. Le parent retrouve ses filtres et ses possibilités, peut contacter une autre famille, ajuster les horaires, solliciter le hub ou arrêter sa recherche. Toute capacité temporairement bloquée est libérée à l'expiration.

**Planche 33 — Discuter puis revenir à l'accord canonique (P0).** Les adultes peuvent échanger dans Mooveee ou, facultativement, par téléphone ou WhatsApp. L'application ne prétend pas lire ces conversations externes. Les conditions convenues doivent être reportées dans le dossier du trajet — date, sens, enfants, lieux, plages horaires et adultes — puis résumées pour validation.

**Planche 34 — Construire la proposition structurée (P0).** Un adulte prépare une proposition versionnée qui rassemble les enfants, la capacité, le conducteur, l'adulte receveur, les segments, les points, les horaires, les conditions de siège et le canal d'urgence. Chaque relais nomme l'adulte qui reprend l'enfant et nécessite son accord. L'autre parent reçoit le récapitulatif complet pour le modifier, l'accepter ou le refuser.

**Planche 35 — Relire le même récapitulatif des deux côtés (P0).** Les deux foyers voient la même version du trajet. L'accord d'un parent est enregistré tandis que celui de l'autre reste attendu ; la capacité n'est pas encore définitivement réservée. Chaque approbation est liée au numéro de version et peut être retirée ; une modification essentielle invalide les accords concernés.

**Planche 36 — Finaliser la réservation et la capacité (P0).** Après les accords requis, le serveur vérifie et verrouille la capacité en une opération afin d'éviter la double réservation. L'état « réservé » n'apparaît qu'après la réussite de ce contrôle. Les deux foyers reçoivent la confirmation, les contacts et le résumé du trajet, idéalement consultable hors ligne.

**Planche 37 — Gérer conflit de capacité et expiration (P0).** Si la dernière place a été prise ou si l'accord expire, l'application indique clairement que la réservation n'a pas abouti. Elle conserve le besoin et les horaires, puis propose une autre possibilité. L'échéance est visible et une demande silencieuse ne bloque pas indéfiniment une place.

## Jour du trajet

**Planche 38 — Ouvrir la fiche du trajet du jour (P0).** Les adultes concernés consultent une fiche partagée avec l'itinéraire convenu, les lieux visibles selon les autorisations, les coordonnées utiles et le plan de secours. Elle indique toujours l'adulte actuellement responsable et la prochaine remise attendue. Le retour éventuel reste affiché comme un besoin séparé.

**Planche 39 — Déclarer son arrivée au rendez-vous (P0).** L'adulte signale lui-même son arrivée et l'heure réelle ; l'autre parent est averti. Cette déclaration signifie seulement que l'adulte est au rendez-vous : l'enfant n'est pas encore pris en charge. Le responsable actuel reste inchangé jusqu'à la remise réelle.

**Planche 40 — Réagir si le conducteur ou le parent est absent (P0).** En cas d'absence, les adultes peuvent attendre jusqu'à l'échéance convenue, s'appeler, contacter un adulte de secours autorisé ou annuler avant la prise en charge. L'incident est horodaté et le trajet reste ouvert. L'absence ne transfère jamais la responsabilité de l'enfant.

**Planche 41 — Confirmer la prise en charge réelle (P0).** L'adulte qui confie l'enfant et le conducteur sont identifiés, et l'heure de prise en charge est déclarée. L'application met alors à jour l'adulte responsable et indique la prochaine étape. Elle ne peut pas vérifier physiquement l'enfant : l'événement est attribué à la personne qui le déclare et peut être signalé comme erroné.

**Planche 42 — Activer le suivi en direct facultatif (P2).** Pour un segment donné, le conducteur peut consentir à partager sa position avec les adultes autorisés au trajet. L'écran indique le début du partage, la dernière mise à jour et sa précision ; le partage s'arrête automatiquement à la remise. Le refus ou l'arrêt du suivi n'annule pas le trajet et ne remplace pas le statut déclaré de l'enfant.

**Planche 43 — Afficher l'itinéraire et les lieux autorisés (P0).** La carte montre le segment du conducteur et les points précis auxquels les participants sont autorisés à accéder. Les données de circulation, si elles existent, restent des estimations et ne garantissent pas une heure d'arrivée. Un changement de destination ou de point de remise constitue une modification à faire approuver.

**Planche 44 — Utiliser le QR comme aide, pas comme preuve (P2).** Un code QR temporaire et à usage unique peut faciliter l'identification d'un transfert lié au trajet. Le scan peut enregistrer l'heure et déclencher les confirmations des deux adultes. Il ne prouve pas à lui seul l'identité, la présence ni la remise de l'enfant ; une confirmation manuelle et une procédure en cas d'erreur restent nécessaires.

**Planche 45 — Confirmer la remise au parent receveur (P0).** Le conducteur déclare avoir remis l'enfant et l'adulte receveur confirme l'avoir reçu. Le changement de responsable est enregistré avec l'heure réelle ; le segment du conducteur peut alors se terminer. Sans confirmation du receveur, l'application indique que la remise est déclarée mais reste à confirmer, et l'arrivée à l'activité demeure une étape distincte.

**Planche 46 — Gérer un receveur absent au relais (P0).** Si l'adulte attendu est absent, aucun transfert n'est enregistré et l'enfant reste avec le conducteur actuel. Celui-ci peut appeler le parent, contacter un adulte de secours autorisé et convenir d'un lieu sûr. Un tiers ne reçoit l'enfant que s'il est déjà autorisé ou explicitement approuvé.

**Planche 47 — Séparer remise et arrivée finale (P0).** La remise à un parent ne signifie pas que l'enfant est arrivé à son activité. L'application conserve la marche ou le segment suivant et permet à l'adulte autorisé de déclarer l'arrivée finale séparément. Le trajet retour reste, lui aussi, à organiser ou à confirmer indépendamment.

**Planche 48 — Déclarer un retard avec heure estimée (P0).** Le conducteur indique le retard par rapport à l'heure convenue et fournit une nouvelle estimation clairement présentée comme telle. Les états « envoyé », « reçu » et « consulté » sont distincts ; la lecture du message n'est pas un accord. Si le retard remet en cause une remise ou une condition essentielle, une nouvelle proposition doit être approuvée.

**Planche 49 — Annuler avant la prise en charge (P0).** Avant que l'enfant soit confié au conducteur, le trajet peut être annulé sans créer d'événement de remise. Les deux foyers sont informés, la place est libérée et le parent peut relancer la recherche. L'annulation et son historique restent visibles.

**Planche 50 — Gérer panne ou urgence après prise en charge (P0).** Si un incident survient avec l'enfant déjà à bord, le trajet ne peut pas être simplement annulé. L'application garde l'adulte actuel comme responsable, propose d'appeler le parent ou l'adulte de secours et permet de convenir d'un lieu sûr. Le trajet ne se clôt qu'après une remise confirmée ; Mooveee ne se présente pas comme un service d'urgence.

**Planche 51 — Continuer sans réseau ou batterie (P0).** Avant le départ, l'application prépare les informations nécessaires hors ligne : résumé du trajet, lieux, adultes, contacts et plan de secours. En mode déconnecté, elle affiche la dernière version enregistrée et ne prétend pas qu'une action a été confirmée par le serveur. L'appel ou le SMS restent possibles ; les changements seront synchronisés plus tard.

**Planche 52 — Terminer le trajet et le journal d'événements (P0).** Une chronologie récapitule qui a déclaré la prise en charge, chaque remise et l'arrivée, avec les heures. Les participants peuvent signaler une erreur ; une correction doit laisser une trace et ne pas modifier silencieusement l'historique. Une éventuelle contribution en Mooves reste séparée de la simple réservation.

**Planche 53 — Organiser le retour comme une demande séparée (P0).** Le parent crée une demande depuis l'activité vers le domicile, avec ses propres horaires, conducteur, destination, adultes autorisés et capacité. Elle peut être reliée à l'aller pour faciliter le suivi, mais reste un dossier indépendant. Un aller terminé ne crée ni ne valide le retour.

**Planche 54 — Signaler un incident, bloquer et demander de l'aide (P0).** Depuis la fiche du trajet, un adulte peut signaler un problème de sécurité, une mauvaise remise ou un statut erroné, bloquer un membre pour de futurs appariements ou contacter le support. Le signalement est suivi par les personnes autorisées ; l'historique du trajet litigieux n'est pas effacé et les trajets actifs sont traités séparément.

## Modifications, liens et séries

**Planche 55 — Proposer un changement essentiel (P0).** Un changement de lieu, d'adulte, d'enfant, d'horaire ou d'autre condition essentielle crée une nouvelle version du trajet. L'ancienne version reste visible avec son état et le nouvel accord est demandé aux personnes concernées. Si l'ancien plan n'est plus réalisable, l'application doit l'indiquer clairement au lieu de le laisser paraître confirmé.

**Planche 56 — Accepter la nouvelle version (P0).** L'application compare les versions et met en évidence les changements, par exemple le point ou l'heure. Les adultes voient les conséquences de la modification et approuvent la même version. L'ancienne version est archivée ; le calendrier et les notifications ne sont mis à jour qu'après les accords nécessaires.

**Planche 57 — Refuser une modification sans perdre le plan (P0).** Si un adulte refuse, l'application indique si l'ancien trajet reste réalisable. S'il l'est, il reste le plan confirmé ; sinon, le trajet doit être annulé clairement et la recherche peut reprendre. Aucun accord ne doit être inventé et l'historique des versions est conservé.

**Planche 58 — Traiter un retard sans refaire la réservation (P0).** Pour un retard qui ne change pas les conditions essentielles, l'application diffuse une nouvelle estimation et laisse le trajet réservé. Elle propose un appel rapide et distingue l'information du consentement. Si le retard rend impossible la remise ou l'activité prévue, une nouvelle décision explicite est requise.

**Planche 59 — Proposer de garder un lien (P1).** À la fin d'un trajet, un adulte peut proposer un lien facultatif et réciproque avec l'autre famille. La demande peut être acceptée, refusée ou laissée pour plus tard. Le lien ne réserve aucun trajet futur, n'ouvre pas le calendrier privé et ne partage pas automatiquement d'autres données.

**Planche 60 — Accepter le lien sans réserver (P1).** Une fois accepté, le lien apparaît entre les deux familles et permet de les retrouver plus facilement pour une future demande. Les calendriers restent privés, les offres doivent toujours être publiées et chaque trajet exige ses propres accords. Le lien peut être retiré ou la famille bloquée.

**Planche 61 — Retirer un lien ou bloquer un membre (P1).** Le retrait filtre les futurs appariements ; le blocage empêche de nouveaux contacts selon les règles définies. Les trajets déjà réservés sont affichés et traités séparément. L'application ne promet pas d'effacer des coordonnées déjà vues et conserve l'historique nécessaire.

**Planche 62 — Configurer une série récurrente (P1).** Le parent choisit la répétition d'un trajet ponctuel, par exemple chaque mercredi jusqu'à une date donnée, et précise les dates exclues ou les vacances. L'aller et le retour restent distincts. Chaque date possède son statut, son conducteur et sa capacité : la série n'est pas une autorisation permanente.

**Planche 63 — Accepter les dates d'une série (P1).** Avant validation, l'application affiche la liste complète des dates, les lieux, les horaires, les conducteurs et les places prévus. L'adulte peut accepter la liste si toutes les dates sont explicites, mais chaque trajet garde son propre suivi et son historique. Une absence ou une annulation peut toucher une seule date ; la série peut être mise en pause.

**Planche 64 — Modifier une seule date de la série (P1).** Le parent sélectionne une date précise et propose une modification pour cette date uniquement. Les autres dates restent inchangées. Tant que les adultes concernés n'ont pas accepté, l'écran affiche une proposition en attente et non une date déjà mise à jour.

**Planche 65 — Modifier ou arrêter toutes les dates futures (P1).** Avant l'application d'un changement, l'écran liste exactement les dates futures concernées ; les dates passées restent inchangées. Les nouvelles conditions exigent les accords nécessaires et les participants sont avertis. Le parent peut aussi suspendre, réactiver ou arrêter la série.

**Planche 66 — Relier deux hubs avec autorisations (P1).** Une liaison entre un club et une école précise son objectif et son périmètre. Les responsables des deux hubs doivent l'approuver, puis chaque famille choisit si elle participe. Cette liaison peut élargir les recherches autorisées, mais ne donne pas accès aux calendriers ni aux trajets privés.

**Planche 67 — Afficher un résultat venant d'un autre hub (P1).** Les résultats indiquent clairement leur hub d'origine et précisent que la famille a autorisé son offre dans ce périmètre. Les filtres sont conservés et l'utilisateur peut masquer le hub relié ou changer de périmètre. La provenance est écrite, pas signalée uniquement par une couleur, et ne constitue pas une garantie de confiance individuelle.

**Planche 68 — Envoyer une demande urgente ciblée (P1).** Le parent peut envoyer une demande urgente de trajet aux destinataires autorisés du hub, avec une date et une heure limite visibles. L'alerte ne donne pas l'adresse précise et n'assure pas qu'une réponse arrivera. Les appels à la famille ou aux secours sont des actions séparées ; l'application indique comment arrêter les notifications et voir d'autres solutions.

**Planche 69 — Modérer un hub et retirer un accès (P1).** Le gestionnaire peut suspendre les nouvelles demandes d'un membre, prévenir les responsables concernés et demander un examen humain. Les trajets déjà en cours restent visibles avec l'adulte actuellement responsable et sont traités séparément. L'historique d'incident est protégé et une procédure de réexamen est prévue.

## Fonctions transversales

**Planche 70 — Consulter le solde Mooves et le journal (P1).** Le parent consulte son solde et les transactions associées aux trajets, avec leur date, leur motif et leur statut. Les crédits en attente ou contestés sont identifiés et peuvent faire l'objet d'une demande de vérification. Le solde n'est ni une note de valeur parentale ni une condition d'accès à une demande de sécurité.

**Planche 71 — Créditer une contribution après le trajet (P1).** Une contribution n'est créditée qu'après le trajet réalisé et les événements de transfert traités, selon une règle affichée. Le montant et le reçu sont associés au trajet ; les deux foyers peuvent les consulter. Un QR ou un événement isolé ne suffit pas à créditer, les doublons sont évités et toute correction reste traçable.

**Planche 72 — Gérer un solde déficitaire et un achat (P2).** Si un achat est proposé, le parent voit le prix et les frais avant de payer, utilise un moyen de paiement sécurisé et reçoit un justificatif. L'écran présente les règles de remboursement et le support. Cette fonction doit être cadrée séparément et ne peut pas bloquer une action urgente liée à la sécurité.

**Planche 73 — Transformer un excédent en bon d'achat (P2).** Le parent choisit volontairement un partenaire et un montant convertible. Avant de confirmer, il voit la valeur, les conditions, l'échéance et l'effet sur son solde ; il peut aussi conserver ses Mooves. Le bon et l'opération apparaissent dans son historique.

**Planche 74 — Comprendre l'état d'une notification (P0).** L'application distingue un message envoyé, sa réception technique si elle est connue, sa consultation et l'accord explicite de l'adulte. Elle affiche l'échéance et l'action suivante, propose un nouvel envoi sans spammer et permet de changer de canal ou d'appeler si c'est urgent. Une notification consultée ne libère jamais une place et ne vaut pas consentement.

**Planche 75 — Relire et corriger une demande dictée (P2).** Après la dictée, l'application affiche tous les champs reconnus — enfant, jour, heure et lieu — dans un résumé modifiable. Le micro s'arrête après la saisie et le parent choisit de corriger, garder en brouillon ou publier. Aucun trajet n'est publié ou réservé automatiquement par reconnaissance vocale.

**Planche 76 — Gérer le code QR de transfert (P2).** Le QR est lié à un trajet et à un transfert précis, a une durée limitée et ne révèle aucun autre trajet. Le scan enregistre l'heure et l'identité des utilisateurs qui le déclarent ; la confirmation du receveur reste nécessaire. Un code manuel est prévu en cas de problème, et le QR ne remplace ni l'autorisation ni la confirmation humaine.

**Planche 77 — Arrêter la localisation en direct (P2).** L'écran indique qui voit la position, l'heure de la dernière mise à jour et l'heure d'arrêt. Une position ancienne est clairement signalée comme telle ; l'utilisateur peut continuer sans GPS. Le partage s'arrête à la remise, à la fin ou à l'annulation du trajet et ne bloque pas les confirmations manuelles.

**Planche 78 — Faire fonctionner le mode accessible (P0).** L'interface propose des textes clairs, des boutons larges, du contraste, des libellés lisibles par lecteur d'écran, une réduction des animations, un agrandissement du texte et le choix de la langue. Les statuts ne sont jamais indiqués par la couleur seule. Les actions importantes doivent rester réalisables d'une main et sans dépendre uniquement de la carte.

**Planche 79 — Consulter le tableau du gestionnaire de hub (P0).** Le gestionnaire voit les membres, les invitations, les signalements, les demandes non résolues et les offres rendues visibles au hub. Il ne voit pas de carte des domiciles privés. Les données individuelles ne sont accessibles que si cela est autorisé ; les indicateurs d'impact sont agrégés et n'identifient pas les enfants.

**Planche 80 — Voir les indicateurs collectifs anonymisés (P1).** Le hub consulte, pour une période donnée, le nombre de trajets terminés, la distance partagée estimée et les émissions estimées. Les valeurs sont arrondies, la méthode et son incertitude sont consultables, et une taille minimale de groupe est requise avant affichage. Aucun trajet individuel, domicile ou enfant n'apparaît.

**Planche 81 — Gérer les données et supprimer un compte (P0).** L'adulte peut consulter et télécharger les données de son foyer, retirer un consentement facultatif ou demander la fermeture du compte. L'application accuse réception et indique les étapes et délais applicables. Les trajets en cours sont traités avant la révocation de l'accès ; les limites de suppression sont expliquées selon la politique de conservation validée.

**Planche 82 — Se préparer à un trajet sans notification (P0).** Si un message n'est pas consulté, la fiche du trajet donne les coordonnées, l'heure limite, l'appel direct et l'adulte de secours. Elle permet de noter l'appel tenté, de vérifier si le plan initial reste valable et de choisir l'étape suivante. Si l'enfant a déjà été pris en charge, le cas devient un incident ; aucune étape critique ne dépend uniquement des notifications, accusés de lecture ou du GPS.
