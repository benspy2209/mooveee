# Lessons

[2026-08-02] | Placeholder first_name dérivé de l'email inventé pour satisfaire un NOT NULL | Ne jamais inventer de donnée profil par défaut : si une donnée obligatoire manque, demander à l'utilisateur via un écran d'onboarding dédié.

[2026-08-02] | Commits déplacés sur une branche de feature à tort | Sur ce repo, committer directement sur main en local ; pas de push sans demande explicite de Ben.

[2026-08-05] | Policy users_hub_select écrite pour exposer les noms aux co-membres de hub : une policy RLS filtre les lignes, pas les colonnes — téléphone et code postal devenaient lisibles entre inconnus | Pour exposer un sous-ensemble de colonnes d'une table sensible à un cercle élargi, toujours passer par une fonction security definer (ou une vue) qui ne renvoie que les colonnes voulues, jamais par une policy select sur la table. Côté hub : hub_member_profiles() uniquement, jamais users en direct.

[2026-08-09] | mooves_amount_for_band créée en 0015 sans révocation : exposée via PostgREST, corrigée par Ben en 0016 | Toute nouvelle fonction security definer arrive avec sa révocation dans la MÊME migration, même en lecture seule. Seule exception : un point d'entrée voulu qui vérifie lui-même l'identité de l'appelant.

[2026-08-15] | Fin de tâche annoncée sans dire explicitement si commit et push étaient faits — Ben a dû demander deux fois | Chaque réponse de fin de tâche se termine par l'état git explicite : « commité (hash) + pushé » ou « commité, PAS pushé » ou « rien à committer ». Toujours, sans exception.

[2026-12-20] | Visuels de Stéphane : seul le thème global et l accueil ont été refaits, alors que Ben avait demandé « va au bout » | Quand Ben dit « va au bout » ou « fais tout » sur un chantier de maquettes, refaire CHAQUE écran sur ses planches avant de livrer, jamais seulement le socle commun.
[27/12/2026] | Après le paquet 1, je me suis arrêté pour demander « go » alors que Ben avait demandé plusieurs fois de faire TOUS les paquets | Quand Ben dit « fais tout », enchaîner les paquets sans attendre de go ; ne s'arrêter que pour une action que lui seul peut faire (clé, déploiement bloqué), et la signaler sans bloquer le reste
[27/12/2026] | Ben a cru que je lui demandais encore d accepter, alors qu il avait dit « vas au bout sans rien me demander » : ce sont les fenêtres de confirmation de Supabase et de l outil | En RUN autonome, ne poser aucune question ; prévenir dès le départ que ces fenêtres viennent de l outil (à autoriser dans /permissions), pas de moi, et regrouper les appels prod pour en limiter le nombre
