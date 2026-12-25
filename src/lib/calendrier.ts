// Vues Jour / Semaine / Mois du calendrier (demande du porteur, 03/11).
// Logique pure, sans dépendance : toutes les dates sont des heures
// murales bruxelloises à minuit (même forme que WallClock de lib/trips),
// la conversion vers l'UTC reste faite par fromBrusselsWallClock à
// l'appel. Testé dans calendrier.test.ts.

export type Vue = 'jour' | 'semaine' | 'mois'

export interface Jour {
  y: number
  m: number
  d: number
  hh: number
  mm: number
}

function depuisUTC(ts: number): Jour {
  const d = new Date(ts)
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    hh: 0,
    mm: 0,
  }
}

export function ajouterJours(j: Jour, n: number): Jour {
  return depuisUTC(Date.UTC(j.y, j.m - 1, j.d + n))
}

// Lundi = 0 … dimanche = 6.
function rangDansSemaine(j: Jour): number {
  return (new Date(Date.UTC(j.y, j.m - 1, j.d)).getUTCDay() + 6) % 7
}

function premierDuMois(j: Jour, decalage = 0): Jour {
  return depuisUTC(Date.UTC(j.y, j.m - 1 + decalage, 1))
}

export interface Plage {
  debut: Jour
  fin: Jour // exclue
  jours: Array<Jour>
}

export function plageVue(vue: Vue, ancre: Jour): Plage {
  let debut: Jour
  let fin: Jour
  if (vue === 'jour') {
    debut = { ...ancre, hh: 0, mm: 0 }
    fin = ajouterJours(debut, 1)
  } else if (vue === 'semaine') {
    debut = ajouterJours({ ...ancre, hh: 0, mm: 0 }, -rangDansSemaine(ancre))
    fin = ajouterJours(debut, 7)
  } else {
    debut = premierDuMois(ancre)
    fin = premierDuMois(ancre, 1)
  }
  const jours: Array<Jour> = []
  for (
    let c = debut;
    Date.UTC(c.y, c.m - 1, c.d) < Date.UTC(fin.y, fin.m - 1, fin.d);
    c = ajouterJours(c, 1)
  ) {
    jours.push(c)
  }
  return { debut, fin, jours }
}

// Déplace l'ancre d'une unité de la vue. En mois, on se cale sur le 1er
// pour ne jamais sauter un mois plus court (31 janvier + 1 mois).
export function decaler(vue: Vue, ancre: Jour, sens: number): Jour {
  if (vue === 'jour') return ajouterJours(ancre, sens)
  if (vue === 'semaine') return ajouterJours(ancre, 7 * sens)
  return premierDuMois(ancre, sens)
}

export interface CaseMois {
  jour: Jour
  dansLeMois: boolean
}

// Grille du mois en semaines complètes, du lundi au dimanche.
export function grilleMois(ancre: Jour): Array<CaseMois> {
  const { debut, fin } = plageVue('mois', ancre)
  const premiere = ajouterJours(debut, -rangDansSemaine(debut))
  const dernierJour = ajouterJours(fin, -1)
  const derniere = ajouterJours(dernierJour, 6 - rangDansSemaine(dernierJour))
  const cases: Array<CaseMois> = []
  for (let c = premiere; ; c = ajouterJours(c, 1)) {
    cases.push({ jour: c, dansLeMois: c.m === debut.m && c.y === debut.y })
    if (c.y === derniere.y && c.m === derniere.m && c.d === derniere.d) break
  }
  return cases
}

// Série arrêtée (0036, planche 65) : `seriesEndsOn` est le dernier jour
// inclus, au format AAAA-MM-JJ du calendrier bruxellois.
export function apresFinDeSerie(
  jour: Jour,
  seriesEndsOn: string | null,
): boolean {
  if (!seriesEndsOn) return false
  const [y, m, d] = seriesEndsOn.split('-').map(Number)
  return Date.UTC(jour.y, jour.m - 1, jour.d) > Date.UTC(y, m - 1, d)
}

// Trajets suspendus par le parent du … au … (0046), dates incluses au
// format AAAA-MM-JJ du calendrier bruxellois.
export function dansUnePause(
  jour: Jour,
  pauses: ReadonlyArray<{ starts_on: string; ends_on: string }>,
): boolean {
  const cle = `${jour.y}-${String(jour.m).padStart(2, '0')}-${String(jour.d).padStart(2, '0')}`
  return pauses.some((p) => cle >= p.starts_on && cle <= p.ends_on)
}

// Clé d'un créneau généré : activité, sens, heure UTC. Un trajet déplacé
// garde la clé de son créneau d'origine (moved_from, 0036), pour que la
// génération ne le recrée pas.
export function cleOccurrence(
  activityId: string,
  direction: string,
  iso: string,
): string {
  return `${activityId}|${direction}|${new Date(iso).toISOString()}`
}
