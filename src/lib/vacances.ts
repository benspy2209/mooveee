// Retours de Stéphane du 27/12 (0067) : chaque foyer suit un calendrier
// scolaire (Fédération Wallonie-Bruxelles par défaut, Flandre en option).
// Pendant ses vacances, un trajet d'activité sans conducteur n'est plus
// « à organiser ».

export type CalendrierScolaire = 'fwb' | 'vl' | 'aucun'

export interface PeriodeVacances {
  du: string
  au: string
  nom: string
}

export const LIBELLE_CALENDRIER: Record<CalendrierScolaire, string> = {
  fwb: 'Fédération Wallonie-Bruxelles',
  vl: 'Flandre',
  aucun: 'Aucun (pas de vacances scolaires)',
}

const JOUR_BRUXELLES = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Brussels',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Date du jour à Bruxelles, au format AAAA-MM-JJ. */
export function jourBruxelles(iso: string): string {
  return JOUR_BRUXELLES.format(new Date(iso))
}

/** La période de vacances qui contient ce trajet, s'il y en a une. */
export function periodeDe(
  scheduledAt: string,
  periodes: Array<PeriodeVacances>,
): PeriodeVacances | null {
  const jour = jourBruxelles(scheduledAt)
  return periodes.find((p) => p.du <= jour && jour <= p.au) ?? null
}
