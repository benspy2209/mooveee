-- Nettoyage ponctuel en PROD, demandé par Stéphane le 24/12/2026 (PLAN.md,
-- section 3) : supprimer les anciens trajets futurs en double de son foyer,
-- y compris le Solfège 08:35 réservé (sa réservation de test).
-- À lancer par Ben uniquement, APRÈS les migrations 0042 à 0048.
--
-- Constat du 25/12 (lecture seule) : chaque série existe deux fois, la
-- seconde décalée d'une heure (ancien bug de fuseau). Horaires attendus
-- (marges par défaut : départ −25 min, retour +10 min) :
--   Solfège sam. 08:00-09:00 → aller 07:35, retour 09:10 (gardés)
--   Tennis  lun. 14:34-16:10 → aller 14:09, retour 16:20 (gardés)
-- Séries supprimées : Solfège 08:35 et 10:10, Tennis 15:09 et 17:20
-- (51 trajets actifs + 1 doublon déjà annulé, dont 1 avec la demande de test ; lancé le 25/12 : 52 supprimés).
-- Les mouvements Mooves de la réservation de test restent au registre
-- (trip_id mis à null) : rien n'est effacé du registre.

begin;

create temp table _a_supprimer on commit drop as
select t.id
  from trips t
  join activities a on a.id = t.activity_id
 where t.household_id = (select m.household_id from household_members m
                           join auth.users u on u.id = m.user_id
                          where u.email = 'swauquaire@gmail.com' limit 1)
   and t.scheduled_at > now()
   and (a.label, to_char(t.scheduled_at at time zone 'Europe/Brussels', 'HH24:MI')) in
       (('Solfège', '08:35'), ('Solfège', '10:10'), ('Tennis', '15:09'), ('Tennis', '17:20'));

-- Contrôle : 52 au 25/12 (déjà exécuté). Si le nombre diffère, faire « rollback; ».
select count(*) as a_supprimer from _a_supprimer;

delete from trips where id in (select id from _a_supprimer);

commit;
