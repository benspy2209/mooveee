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
