// Accueil « piste C » (brief de Stéphane du 14/12/2026) : l'écran de
// départ montre la prochaine activité connue et ses deux trajets, aller
// et retour, chacun avec son propre suivi. Logique pure, testée dans
// accueil.test.ts.

export interface TrajetAccueil {
  id: string
  activity_id: string | null
  direction: 'aller' | 'retour'
  scheduled_at: string
  status: string
}

export interface ProchaineActivite<T extends TrajetAccueil> {
  activityId: string
  /** Jour bruxellois au format AAAA-MM-JJ. */
  jour: string
  aller: T | null
  retour: T | null
}

const jourBruxelles = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Brussels',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function jourDe(iso: string): string {
  return jourBruxelles.format(new Date(iso))
}

/**
 * La prochaine activité = celle du prochain trajet à venir, non annulé,
 * généré depuis une activité. Son aller et son retour sont ceux de la
 * même activité le même jour bruxellois, même si l'aller est déjà parti
 * (activité en cours : le retour reste à suivre).
 */
export function prochaineActivite<T extends TrajetAccueil>(
  trajets: Array<T>,
  maintenant: Date,
): ProchaineActivite<T> | null {
  const valides = trajets.filter(
    (t) => t.status !== 'annule' && t.activity_id !== null,
  )
  const aVenir = valides
    .filter((t) => new Date(t.scheduled_at).getTime() > maintenant.getTime())
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))

  const premier = aVenir.at(0)
  if (!premier || premier.activity_id === null) return null

  const jour = jourDe(premier.scheduled_at)
  const memeActivite = valides.filter(
    (t) =>
      t.activity_id === premier.activity_id && jourDe(t.scheduled_at) === jour,
  )
  return {
    activityId: premier.activity_id,
    jour,
    aller: memeActivite.find((t) => t.direction === 'aller') ?? null,
    retour: memeActivite.find((t) => t.direction === 'retour') ?? null,
  }
}

// ---------------------------------------------------------------------
// « Ce qui vous attend » (complément du 25/12, point 4 ; planches V5 01
// et 28) : l'accueil montre UNE seule carte, la prochaine chose à faire,
// avec un seul bouton. Ordre : ce qu'une autre famille attend de moi,
// puis le trajet du jour, puis le prochain trajet à organiser.

export type StatutAccueil =
  | 'annule'
  | 'passe'
  | 'a_organiser'
  | 'vacances'
  | 'je_conduis'
  | 'aide_demandee'
  | 'conducteur_trouve'
  | 'attente_accord'
  | 'confirme'

export interface TrajetAttente {
  id: string
  scheduled_at: string
  direction: 'aller' | 'retour'
  libelle: string
  statut: StatutAccueil
}

export interface DemandeAttente {
  requestId: string
  scheduled_at: string
  libelle: string
}

export type CeQuiVousAttend =
  | { type: 'a_approuver'; demande: DemandeAttente }
  | { type: 'demande_recue'; demande: DemandeAttente }
  | { type: 'aujourdhui'; trajet: TrajetAttente }
  | { type: 'a_organiser'; trajet: TrajetAttente }
  | { type: 'rien' }

// Un trajet du jour reste « en cours » jusqu'à trois heures après son
// heure : le temps de l'activité et du retour.
const EN_COURS_MS = 3 * 3_600_000

function plusTot<T extends { scheduled_at: string }>(
  liste: Array<T>,
): T | undefined {
  return [...liste].sort((a, b) =>
    a.scheduled_at.localeCompare(b.scheduled_at),
  )[0]
}

export function ceQuiVousAttend({
  aApprouver,
  recues,
  trajets,
  maintenant,
}: {
  aApprouver: Array<DemandeAttente>
  recues: Array<DemandeAttente>
  trajets: Array<TrajetAttente>
  maintenant: Date
}): CeQuiVousAttend {
  const t = maintenant.getTime()
  const aVenir = <T extends { scheduled_at: string }>(l: Array<T>) =>
    l.filter((x) => new Date(x.scheduled_at).getTime() > t - EN_COURS_MS)

  const approuver = plusTot(aVenir(aApprouver))
  if (approuver) return { type: 'a_approuver', demande: approuver }

  const recue = plusTot(aVenir(recues))
  if (recue) return { type: 'demande_recue', demande: recue }

  const aujourdhui = jourDe(maintenant.toISOString())
  const duJour = plusTot(
    aVenir(trajets).filter(
      (x) =>
        (x.statut === 'confirme' || x.statut === 'je_conduis') &&
        jourDe(x.scheduled_at) === aujourdhui,
    ),
  )
  if (duJour) return { type: 'aujourdhui', trajet: duJour }

  const aOrganiser = plusTot(
    trajets.filter(
      (x) =>
        x.statut === 'a_organiser' && new Date(x.scheduled_at).getTime() > t,
    ),
  )
  if (aOrganiser) return { type: 'a_organiser', trajet: aOrganiser }

  return { type: 'rien' }
}
