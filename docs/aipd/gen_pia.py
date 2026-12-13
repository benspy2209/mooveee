"""Génère le fichier d'import PIA (outil CNIL v4.2.0) pour Mooveee.

Source : docs/11-INVENTAIRE-TECHNIQUE-AIPD.md (7/11/2026).
Format : docs/import-export-json-format.md du dépôt LINCnil/pia v4.2.0.
Ne remplit que ce qui est un constat technique. Les cotations de gravité et
de vraisemblance, les avis et la validation sont laissés vides : ce sont
des jugements qui reviennent à l'évaluateur et à l'avocate.
"""
import json
import sys

NOW = "2026-12-13T09:00:00.000Z"
AC = "<strong>[À COMPLÉTER]</strong>"


def p(*paras):
    return "".join(f"<p>{x}</p>" for x in paras)


def ul(*items):
    return "<ul>" + "".join(f"<li>{x}</li>" for x in items) + "</ul>"


answers_text = {
    # 1.1 Vue d'ensemble
    111: p(
        "<strong>Mooveee</strong> est une application communautaire de partage de trajets d'enfants "
        "entre familles : un parent publie les trajets de ses enfants vers leurs activités (école, club, "
        "sport), d'autres familles du même groupe (« hub ») peuvent proposer ou demander une place, et le "
        "conducteur accepte ou refuse lui-même chaque demande. Un compteur interne (« Mooves ») indique "
        "l'équilibre d'entraide de chaque famille ; il n'a aucune valeur financière et n'est visible que "
        "de la famille concernée.",
        "<strong>Enjeu principal pour l'analyse</strong> : le traitement porte sur des données d'enfants "
        "mineurs (prénom, année de naissance, photo facultative, présence dans un trajet à une heure et un "
        "lieu donnés). Aucun enfant n'a de compte.",
        "<strong>Périmètre du pilote (11 décembre 2026)</strong> : calendrier, foyer, enfants, activités, "
        "hubs avec pacte et validation par le responsable, demandes et offres de place, bulletin de trajet "
        "et confirmation de remise, notifications par e-mail. <strong>Hors périmètre, aucun code écrit</strong> : "
        "voix, position en direct, QR. Hubs de proximité : table présente mais inactive "
        "(<code>activation_status = prepared</code>), aucun code ne la lit. Notifications sur téléphone et "
        "carte : prévues le 22 décembre, à intégrer à cette analyse avant activation.",
        "Cette liste de fonctions est à re-signer à chaque version livrée.",
    ),
    112: p(
        f"<strong>Responsable du traitement</strong> : {AC} — l'entité exploitante (ASBL, SRL…) n'est pas "
        "encore constituée ou désignée.",
        "<strong>Développement</strong> : Hakuna Matata SRL (Benjamin de Bruijne), prestataire du porteur "
        f"de projet. Qualification (sous-traitant au sens de l'art. 28 ou non) : {AC}.",
        "<strong>Sous-traitants techniques</strong> :",
    )
    + ul(
        "Supabase Inc. — base de données, comptes, stockage des photos, fonction serveur, envoi actuel des "
        "e-mails de connexion. Région eu-west-1 (Irlande, AWS). Société américaine.",
        "Vercel Inc. — hébergement de l'application (front statique), journaux d'accès avec adresse IP. "
        "Société américaine. Région de déploiement à confirmer.",
        "Service d'envoi d'e-mails dédié au pilote : Brevo (France) ou Resend (États-Unis), "
        "<strong>non choisi</strong>, rien n'est branché avant décision.",
        "Komoot (photon.komoot.io, Allemagne) — recherche d'adresse ; <strong>service public gratuit utilisé "
        "sans contrat</strong> (voir 2.2.6).",
    )
    + p(
        "Co-responsables éventuels : les institutions (clubs, écoles) qui gèrent un hub certifié. Les "
        f"écrans institution ne sont pas activés au pilote. Qualification : {AC}."
    ),
    113: ul(
        "RGPD (règlement (UE) 2016/679), notamment art. 5, 6, 7, 8, 9, 13, 25, 28, 32, 35 et chapitre V.",
        "Loi belge du 30 juillet 2018 relative à la protection des personnes physiques à l'égard des "
        "traitements de données à caractère personnel.",
        "Lignes directrices de l'Autorité de protection des données (APD) sur l'AIPD.",
        "Méthode AIPD de la CNIL (outil PIA), utilisée pour structurer ce document.",
        f"Code de conduite ou certification applicable : aucun identifié à ce jour. {AC}",
    ),
    # 1.2 Données, processus et supports
    121: p(
        "Relevé dans la base le 7 novembre 2026 (34 tables). Données personnelles par catégorie :"
    )
    + ul(
        "<strong>Parents (<code>users</code>)</strong> : prénom (seul champ obligatoire), nom, téléphone, "
        "code postal, avatar, langue. Téléphone et code postal renseignés chez 0 compte sur 9.",
        "<strong>Enfants (<code>children</code>)</strong> : prénom (obligatoire), année de naissance, photo "
        "facultative, case de consentement photo, besoin d'un siège rehausseur. Pas de compte enfant, pas "
        "de donnée de santé (champ allergies volontairement non créé).",
        "<strong>Foyers</strong> : nom du foyer, membres, rôle, administrateur ; invitations avec "
        "<strong>adresse e-mail en clair</strong>.",
        "<strong>Activités et trajets</strong> : libellé, lieu, coordonnées, récurrence, horaires ; origine "
        "et destination (libellé et coordonnées), conducteur, places offertes, enfants à bord, lien "
        "aller-retour, confirmation de remise (qui, quand).",
        "<strong>Textes libres</strong> : message d'une demande de place, note privée du foyer, messages, "
        "signalements. Ces quatre champs peuvent recevoir n'importe quoi (y compris une donnée de santé ou "
        "une accusation) et rien ne les filtre.",
        "<strong>Signalements (<code>reports</code>)</strong> : auteur, cible, catégorie, texte, indicateur "
        "« implique un mineur ». Table vide, aucun écran au pilote.",
        "<strong>Équilibre d'entraide</strong> : compteur et journal par personne, privés.",
        "<strong>Consentements (<code>consents</code>)</strong> : type, accordé, date, version de politique. "
        "Table vide (voir 2.2.2).",
        "<strong>Hubs</strong> : nom, code d'adhésion, commune, coordonnées du club.",
        "<strong>Lieux</strong> : lieux publics uniquement, jamais un domicile.",
    )
    + p(
        "<strong>Durées de conservation</strong> : <strong>aucune n'est définie ni appliquée</strong>. "
        f"Voir 2.1.5. {AC}",
        "<strong>Accès</strong> : chaque famille ne lit que son propre foyer. Un membre de hub ne voit des "
        "trajets publiés que 13 colonnes : sens, statut, heure, libellés d'origine et de destination, point "
        "de rendez-vous, places, prénom seul du conducteur, nombre d'enfants. Aucun prénom d'enfant, aucune "
        "coordonnée, aucun contact. Accès opérateur : administrateurs du projet Supabase "
        f"(liste nominative : {AC}).",
        "<strong>État réel au 7 novembre</strong> : 9 comptes de test, 14 enfants réels (ceux des "
        "développeurs et du porteur), 3 photos, 339 trajets. Sort de ces données avant le pilote "
        f"(purge ou inclusion dans le périmètre) : {AC}",
    ),
    122: ul(
        "<strong>Collecte</strong> : saisie par le parent dans l'application (profil, enfants, activités, "
        "trajets). Connexion par lien ou code à 6 caractères envoyé par e-mail. Recherche d'adresse : le "
        "texte tapé part vers photon.komoot.io à chaque frappe.",
        "<strong>Génération</strong> : les trajets récurrents sont générés jusqu'à un an à partir des "
        "activités, heure locale Europe/Brussels.",
        "<strong>Partage</strong> : un trajet publié dans un hub n'est lu par les autres membres qu'au "
        "travers d'une vue filtrée (<code>hub_trips_view</code>) ; la base interdit toute lecture directe de "
        "la table des trajets par un membre d'un autre foyer (vérifié par test le 7/11).",
        "<strong>Mise en relation</strong> : demande de place, acceptation explicite par le conducteur "
        "(aucune acceptation automatique), bulletin de trajet, confirmation de remise (impossible avant "
        "l'heure du trajet).",
        "<strong>Traitements automatiques</strong> : détection nocturne d'opportunités de trajets "
        "(observation, sans action sur les familles) ; calcul mensuel de métriques agrégées, non produites "
        "sous un seuil minimal de familles.",
        "<strong>Notifications</strong> : par e-mail au pilote ; flux à documenter dès le choix du "
        "prestataire.",
        "<strong>Suppression</strong> : <strong>aucune purge automatique</strong> ; rien n'a été effacé "
        "automatiquement depuis le 2 août 2026. Effacement complet d'un compte possible sur demande "
        "(fonction <code>erase_user</code>, exécutée par l'opérateur, testée le 15 août). Les photos sont "
        "supprimées explicitement par l'application au retrait du consentement, au remplacement et à la "
        "suppression de l'enfant.",
        f"<strong>Schéma des flux</strong> : {AC} (à joindre en pièce).",
    ),
    123: ul(
        "Base PostgreSQL 17.6 hébergée par Supabase, projet en région eu-west-1 (Irlande, AWS).",
        "Deux espaces de fichiers Supabase Storage privés (photos d'enfants, photos de lieux) : 5 Mo max, "
        "types d'image imposés, affichage par lien signé d'une heure.",
        "Fonction serveur Supabase <code>access-code-login</code>.",
        "Application web statique (TanStack Start en mode SPA) hébergée par Vercel ; encapsulation mobile "
        "Capacitor prévue.",
        "Polices servies depuis le domaine de l'application depuis le 7/11 (plus aucun appel à Google).",
        "Service de recherche d'adresse photon.komoot.io.",
        "Navigateur ou téléphone du parent. Aucun cache applicatif : le service worker est volontairement "
        "sans cache.",
        "WhatsApp (<code>wa.me</code>) : uniquement à l'initiative du parent pour partager un lien "
        "d'invitation ; aucun appel automatique.",
        "Postes des développeurs ayant accès à l'administration Supabase.",
    ),
    # 2.1 Proportionnalité et nécessité
    211: p(
        "Finalité principale : organiser l'entraide entre familles pour les trajets d'enfants vers leurs "
        "activités. Finalités secondaires : indicateur privé d'équilibre d'entraide, sécurité de la remise "
        "de l'enfant (bulletin, confirmation), statistiques agrégées pour les institutions (non activées au "
        "pilote).",
        "Exclusions explicites, inscrites dans les règles du projet : aucune géolocalisation d'enfant, "
        "aucun paiement entre parents, aucun score public, aucune donnée d'enfant envoyée à un service "
        "d'IA, aucune attribution automatique d'un trajet.",
        f"Appréciation de la légitimité : {AC}",
    ),
    212: p(
        f"{AC} — à déterminer par l'avocate, par catégorie de données.",
        "Points techniques utiles : la photo d'enfant est soumise à une case de consentement ; aucune autre "
        "donnée n'est aujourd'hui collectée sur la base d'un consentement enregistré. L'article 8 RGPD "
        "(consentement des enfants pour les services de la société de l'information) est à examiner, les "
        "enfants n'ayant pas de compte.",
    ),
    213: ul(
        "Prénom de l'enfant : stocké une seule fois, nécessaire pour que le conducteur sache qui il "
        "transporte ; jamais exposé côté hub.",
        "Année de naissance (pas la date) : utilité à justifier — siège, âge minimal. "
        f"{AC}",
        "Photo : facultative, sous consentement.",
        "Téléphone et code postal du parent : facultatifs, renseignés par aucun compte à ce jour. "
        f"Nécessité à réexaminer. {AC}",
        "Coordonnées des lieux : lieux publics uniquement, jamais un domicile ; l'origine « Domicile » "
        "apparaît comme simple libellé côté hub.",
        "Champs de texte libre : non nécessaires sous forme libre pour tous les usages ; aucun filtrage. "
        f"Mesure à décider (limitation, avertissement, modération). {AC}",
        "Aucune donnée financière, aucun document d'identité, aucune donnée de santé structurée.",
    ),
    214: p(
        "Les données sont saisies et modifiables à tout moment par le parent dans l'application (profil, "
        "enfants, activités, trajets). Les trajets récurrents sont régénérés sans écraser les modifications "
        "(conducteur attribué, occurrence annulée). Les fuseaux horaires sont calculés en "
        "Europe/Brussels et testés aux changements d'heure."
    ),
    215: p(
        "<strong>Aucune durée de conservation n'est définie ni appliquée.</strong> Deux tâches planifiées "
        "existent (détection d'opportunités, métriques mensuelles) ; aucune ne supprime de données. Les "
        "trajets passés restent indéfiniment ; les invitations de foyer et les codes d'adhésion aux hubs "
        "n'ont pas d'expiration.",
        f"Durées à fixer par catégorie : {AC} (décision juridique, pas technique). Mise en œuvre estimée "
        "à 2 jours de développement une fois les durées décidées ; expiration des invitations et des codes "
        "estimée à une demi-journée.",
    ),
    # 2.2 Mesures protectrices des droits
    221: p(
        "<strong>Aucune information n'est donnée aujourd'hui</strong> : il n'existe aucune page de "
        "politique de confidentialité dans l'application (vérifié : aucune route, aucune mention). "
        f"L'information de l'article 13 est à rédiger avant la première famille du pilote. {AC}"
    ),
    222: p(
        "Consentement photo : case <code>photo_consent</code> sur la fiche de l'enfant. Elle dit qu'une "
        "case est cochée, mais pas <strong>quand</strong>, <strong>par qui</strong> ni <strong>sur quelle "
        "version</strong> de la politique. La table <code>consents</code> (type, date, retrait, version) "
        "existe mais est <strong>vide</strong>. Le consentement ne peut donc pas être démontré au sens de "
        "l'article 7.1.",
        "Correction prévue : journaliser chaque case cochée ou décochée dans <code>consents</code>, dès "
        "qu'une politique versionnée existe (une demi-journée de développement).",
        "Retrait : décocher la case supprime la photo stockée.",
    ),
    223: p(
        "Accès : le parent voit dans l'application toutes les données de son foyer.",
        f"Portabilité : aucun export dans l'application. Procédure de demande manuelle : {AC}",
    ),
    224: p(
        "Rectification : directement dans l'application.",
        "Effacement : fonction <code>erase_user</code> qui supprime un compte en cascade (foyer, enfants, "
        "activités, hub possédé, trajets, journal, consentements, notes) et détache proprement les trajets "
        "d'autres foyers où la personne conduisait. Testée en conditions réelles le 15 août 2026. Exécutée "
        "par l'opérateur sur demande, pas en libre-service. Les photos sont purgées par l'application avant "
        f"l'appel. Point de contact pour les demandes : {AC}",
    ),
    225: p(
        f"Aucune fonction dédiée. Le parent peut quitter un hub ou supprimer des données. Procédure : {AC}"
    ),
    226: ul(
        f"Supabase : contrat de sous-traitance (DPA), liste des sous-traitants ultérieurs, accès du support à la base, rétention des journaux — à obtenir. {AC}",
        f"Vercel : DPA, durée des journaux d'accès, région — à obtenir. {AC}",
        "Komoot : <strong>aucun contrat</strong> (service public gratuit). Trois options : héberger le "
        f"service nous-mêmes, prendre un fournisseur sous contrat, ou documenter l'usage tel quel. {AC}",
        f"Prestataire e-mail du pilote : à choisir (Brevo ou Resend) avant tout branchement. {AC}",
        f"Hakuna Matata SRL (développement, accès administrateur) : contrat à formaliser. {AC}",
    ),
    227: p(
        "Les données sont stockées en Irlande (Supabase, région eu-west-1). Supabase Inc. et Vercel Inc. "
        "sont des sociétés américaines : la question de l'accès depuis les États-Unis et de l'encadrement "
        f"(cadre de protection UE-États-Unis, clauses contractuelles types) est à qualifier par l'avocate. {AC}",
        "Transfert supprimé le 7/11/2026 : les polices étaient chargées depuis Google (adresse IP de chaque "
        "visiteur transmise à fonts.googleapis.com et fonts.gstatic.com). Elles sont désormais servies "
        "depuis notre domaine ; vérifié : zéro occurrence de ces domaines dans le build.",
        "Komoot : serveurs en Allemagne (UE).",
    ),
}

# Mesures 3.1 — chaque titre commence par son état réel.
M = [
    ("Cloisonnement par foyer (RLS)", "PIA_TEC_CLO",
     "<strong>En place, testé le 7/11/2026.</strong> Règles de sécurité au niveau des lignes sur toutes "
     "les tables, refus par défaut. Tests par prise d'identité de trois utilisateurs réels : chacun ne lit "
     "que son foyer ; un membre d'un autre foyer obtient 0 ligne en lecture directe des trajets ; un membre "
     "d'un autre hub obtient 0 ligne partout. Non couverts à ce jour : membre non validé, membre retiré, "
     "concurrence sur la dernière place (prévu avant le 11/12)."),
    ("Vue filtrée des trajets côté hub", "PIA_TEC_CLO",
     "<strong>En place, testé.</strong> <code>hub_trips_view</code> n'expose que 13 colonnes : aucun "
     "prénom d'enfant, aucune coordonnée, aucun contact, aucune note privée."),
    ("Contrôle des droits d'exécution des fonctions", "PIA_TEC_ACC",
     "<strong>En place, audité le 15/08/2026.</strong> Les fonctions sensibles sont révoquées pour les "
     "rôles clients ; un visiteur non connecté ne peut exécuter aucune fonction (vérifié)."),
    ("Photos d'enfants en stockage privé", "PIA_TEC_ACC",
     "<strong>En place, vérifié.</strong> Espaces privés, liens signés d'une heure générés seulement si le "
     "consentement est coché, 5 Mo max, types d'image imposés, suppression explicite au retrait."),
    ("Minimisation : aucune géolocalisation d'enfant, lieux publics uniquement", "PIA_TEC_MIN",
     "<strong>En place.</strong> Aucun suivi de position, aucun historique. Les lieux enregistrés sont des "
     "lieux publics ; le domicile n'apparaît que comme libellé. Pas de champ santé. Pas de compte enfant."),
    ("Absence de traceurs et de mesure d'audience", "PIA_TEC_MIN",
     "<strong>En place, vérifié.</strong> Aucun pixel, aucune mesure d'audience, aucun outil de suivi "
     "d'erreurs actif, aucun cookie autre que le jeton de session."),
    ("Polices servies depuis notre domaine", "PIA_TEC_MIN",
     "<strong>En place depuis le 7/11/2026.</strong> Supprime le transfert d'adresses IP vers Google."),
    ("Acceptation humaine de chaque demande de place", "PIA_ORG_POL",
     "<strong>En place.</strong> Aucune automatisation ne fait passer une demande en « acceptée » sans "
     "action explicite du conducteur."),
    ("Effacement d'un compte sur demande", "PIA_TEC_ARC",
     "<strong>En place, testé le 15/08/2026.</strong> Fonction <code>erase_user</code>, exécutée par "
     "l'opérateur."),
    ("Chiffrement en transit et au repos", "PIA_TEC_CHIF",
     "<strong>Assuré par les hébergeurs, NON vérifié par nous.</strong> HTTPS pour toutes les connexions ; "
     "chiffrement au repos affirmé par la documentation Supabase, sans preuve indépendante."),
    ("Sauvegardes et restauration", "PIA_TEC_SAU",
     "<strong>Assuré par Supabase, NON vérifié.</strong> Aucun test de restauration réalisé. "
     "Politique et fréquence : à documenter."),
    ("Gestion des accès privilégiés", "PIA_TEC_ACC",
     "<strong>NON vérifié.</strong> Liste des administrateurs du projet Supabase, authentification forte, "
     "accès du support de l'hébergeur : à documenter."),
    ("Durées de conservation et purge automatique", "PIA_ORG_POL",
     "<strong>N'EXISTE PAS.</strong> À coder (2 jours) après décision des durées par catégorie."),
    ("Expiration des invitations et des codes d'adhésion", "PIA_ORG_POL",
     "<strong>N'EXISTE PAS.</strong> Prévu avant le pilote (une demi-journée)."),
    ("Traçabilité du consentement", "PIA_ORG_POL",
     "<strong>N'EXISTE PAS.</strong> Table prête mais vide ; à brancher dès qu'une politique versionnée "
     "existe (une demi-journée)."),
    ("Information des personnes (politique de confidentialité)", "PIA_ORG_POL",
     "<strong>N'EXISTE PAS.</strong> Aucune page. À rédiger avec l'avocate avant la première famille."),
    ("Signalement et escalade humaine", "PIA_ORG_INC",
     "<strong>PARTIEL.</strong> Table prête (avec indicateur « implique un mineur »), aucun écran. Règle "
     "posée : tout signalement impliquant un mineur passe par un humain, jamais par une résolution "
     "automatique."),
    ("Contrats avec les sous-traitants", "PIA_ORG_SST",
     "<strong>À OBTENIR.</strong> DPA Supabase et Vercel, choix du prestataire e-mail, décision sur Komoot."),
]

measures = []
for i, (title, slug, content) in enumerate(M, start=1):
    measures.append({
        "id": i, "pia_id": 1, "title": title, "content": f"<p>{content}</p>",
        "placeholder": "measures.default_placeholder",
        "created_at": NOW, "updated_at": NOW,
    })

mt = [m[0] for m in M]

risks = {
    32: {  # accès illégitime
        "impacts": [
            "Localisation d'un enfant à une heure et un lieu donnés par une personne malveillante",
            "Exposition du prénom, de l'âge ou de la photo d'un enfant",
            "Divulgation de contenus sensibles saisis en texte libre (santé, conflit familial)",
            "Exposition des coordonnées des parents (e-mail, téléphone)",
            "Atteinte à la confiance entre familles d'un même hub",
        ],
        "threats": [
            "Appel direct à l'API depuis la console du navigateur",
            "Adhésion à un hub par un code d'adhésion qui circule (sans expiration)",
            "Invitation de foyer réutilisée ou détournée (sans expiration)",
            "Compromission d'un compte parent (accès à la boîte e-mail)",
            "Accès du support ou d'un administrateur de l'hébergeur",
            "Fuite d'un lien signé de photo",
        ],
        "sources": [
            "Membre d'un hub mal intentionné",
            "Ex-conjoint ou membre de la famille élargie",
            "Attaquant externe",
            "Personnel des sous-traitants",
            "Administrateur du projet (erreur ou malveillance)",
        ],
        "controls": [mt[0], mt[1], mt[2], mt[3], mt[4], mt[9], mt[11], mt[13]],
    },
    33: {  # modification non désirée
        "impacts": [
            "Enfant non récupéré ou confié à la mauvaise personne après modification d'un trajet",
            "Horaire ou lieu de rendez-vous erroné",
            "Équilibre d'entraide faussé",
        ],
        "threats": [
            "Modification d'un trajet par un membre non autorisé du foyer",
            "Double clic ou rejeu d'une acceptation",
            "Régénération des trajets écrasant une modification",
            "Confirmation de remise frauduleuse",
        ],
        "sources": [
            "Membre d'un foyer ou d'un hub",
            "Attaquant externe disposant d'un compte",
            "Erreur logicielle",
        ],
        "controls": [mt[0], mt[2], mt[7]],
    },
    34: {  # disparition
        "impacts": [
            "Perte de l'organisation des trajets de la semaine (enfant non transporté)",
            "Perte de l'historique de remise en cas d'incident à éclaircir",
        ],
        "threats": [
            "Panne ou incident chez l'hébergeur",
            "Suppression accidentelle par un administrateur",
            "Effacement en cascade non voulu",
            "Absence de restauration testée",
        ],
        "sources": [
            "Hébergeur",
            "Administrateur du projet",
            "Erreur logicielle",
        ],
        "controls": [mt[8], mt[10], mt[11]],
    },
}

GAUGE_TXT = (
    "<p><strong>[À COTER]</strong> Cotation laissée à l'évaluateur. Éléments listés à titre de proposition "
    "technique, à compléter et valider.</p>"
)

answers = []
aid = 1


def add(ref, text=None, lst=None, gauge=None):
    global aid
    answers.append({
        "id": aid, "pia_id": 1, "reference_to": ref,
        "data": {"text": text, "list": lst or [], "gauge": gauge},
        "created_at": NOW, "updated_at": NOW,
    })
    aid += 1


for ref, txt in answers_text.items():
    add(ref, text=txt)
for item, r in risks.items():
    add(item * 10 + 1, lst=r["impacts"])
    add(item * 10 + 2, lst=r["threats"])
    add(item * 10 + 3, lst=r["sources"])
    add(item * 10 + 4, lst=r["controls"])
    add(item * 10 + 5, text=GAUGE_TXT)
    add(item * 10 + 6, text=GAUGE_TXT)

pia = {
    "id": 1,
    "name": "Mooveee — pilote décembre 2026",
    "category": "Données d'enfants mineurs",
    "status": 0, "progress": 0, "is_example": 0, "is_archive": 0,
    "created_at": NOW, "updated_at": NOW,
    "author_name": "Benjamin de Bruijne (inventaire technique)",
    "evaluator_name": "", "validator_name": "",
    "dpos_names": "", "dpo_status": None, "dpo_opinion": "",
    "people_names": "",
    "concerned_people_searched_opinion": False,
    "concerned_people_searched_content": "",
    "concerned_people_status": None, "concerned_people_opinion": "",
    "rejection_reason": "", "applied_adjustments": "",
}

out = {"pia": pia, "answers": answers, "measures": measures, "evaluations": [], "comments": []}
json.dump(out, open(sys.argv[1], "w"), ensure_ascii=False, indent=2)
print(f"{len(answers)} réponses, {len(measures)} mesures")
