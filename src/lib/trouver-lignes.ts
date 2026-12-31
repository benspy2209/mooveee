// Retour du 30/12, B4 : « J'ai besoin d'un trajet » groupe l'aller et le
// retour d'une même activité, le même jour, sur une seule ligne, et dit ce
// qui attend une action (à accepter, recherche en cours, à organiser).

export interface TrajetLigne {
  id: string
  activity_id: string | null
  direction: 'aller' | 'retour'
  scheduled_at: string
  status: string
  driver_id: string | null
  covered_by_trip_id: string | null
  activities: { label: string } | null
  trip_children: Array<{ children: { first_name: string } | null }>
}

export type EtatLeg = 'a_organiser' | 'recherche' | 'trouve' | 'confirme'
export type EtatLigne = 'a_accepter' | 'recherche' | 'a_organiser' | 'confirme'

export interface Leg extends TrajetLigne {
  etat: EtatLeg
}

export interface Ligne {
  cle: string
  titre: string
  etat: EtatLigne
  legs: Array<Leg>
}

const TZ = 'Europe/Brussels'

export function jourCle(iso: string): string {
  return new Date(iso).toLocaleDateString('sv-SE', { timeZone: TZ })
}

export function heureCourte(iso: string): string {
  const [hh, mm] = new Date(iso)
    .toLocaleTimeString('fr-BE', {
      timeZone: TZ,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    .split(':')
  return `${Number(hh)} h ${mm}`
}

export function libelleJour(iso: string): string {
  const j = new Date(iso).toLocaleDateString('fr-BE', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  return j.charAt(0).toUpperCase() + j.slice(1)
}

function etatLeg(t: TrajetLigne, besoin: string | undefined): EtatLeg {
  if (t.covered_by_trip_id || besoin === 'confirme') return 'confirme'
  if (besoin === 'trouve') return 'trouve'
  if (besoin === 'recherche') return 'recherche'
  return 'a_organiser'
}

export function grouperLignes(
  trajets: ReadonlyArray<TrajetLigne>,
  besoins: ReadonlyMap<string, string>,
): Array<Ligne> {
  const map = new Map<string, Ligne>()
  for (const t of trajets) {
    // Un trajet que le foyer conduit lui-même n'a besoin de personne.
    if (t.driver_id) continue
    const cle = `${t.activity_id ?? t.id}|${jourCle(t.scheduled_at)}`
    let l = map.get(cle)
    if (!l) {
      const enfants = [
        ...new Set(
          t.trip_children
            .map((c) => c.children?.first_name)
            .filter((x): x is string => Boolean(x)),
        ),
      ].join(', ')
      const act = t.activities?.label ?? 'Trajet'
      const activite = act.charAt(0).toUpperCase() + act.slice(1)
      l = {
        cle,
        titre: enfants ? `${enfants} · ${activite}` : activite,
        etat: 'confirme',
        legs: [],
      }
      map.set(cle, l)
    }
    l.legs.push({ ...t, etat: etatLeg(t, besoins.get(t.id)) })
  }
  const lignes = [...map.values()]
  for (const l of lignes) {
    l.legs.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
    const etats = new Set(l.legs.map((x) => x.etat))
    l.etat = etats.has('trouve')
      ? 'a_accepter'
      : etats.has('recherche')
        ? 'recherche'
        : etats.has('a_organiser')
          ? 'a_organiser'
          : 'confirme'
  }
  return lignes.sort((a, b) =>
    a.legs[0].scheduled_at.localeCompare(b.legs[0].scheduled_at),
  )
}
