// Fiche du jour (0035) : types, libellés et copie hors ligne (planche 51).
// La copie locale ne sert qu'à lire : hors ligne, aucune action n'est
// proposée, et l'écran dit que rien n'est confirmé par le serveur.

export type Custody = 'famille' | 'conducteur' | 'receveur'

export interface FicheEnfant {
  child_id: string
  first_name: string | null
  mine: boolean
  booster: boolean | null
  custody: Custody
}

export interface FicheAccord {
  request_id: string
  version: number
  pickup_label: string
  pickup_at: string
  dropoff_label: string
  receiver_name: string
  dropoff_mode?: string | null
  child_id?: string
  // Lot 8 (0058) : montré au seul conducteur, le jour J.
  family_password?: string | null
  booster: string
  emergency: string
  note: string | null
}

export interface FicheEvenement {
  id: string
  kind: string
  child_id: string | null
  actor_first_name: string | null
  occurred_at: string
  eta: string | null
  note: string | null
  corrects: string | null
  active: boolean
}

export interface Fiche {
  id: string
  direction: 'aller' | 'retour'
  status: string
  scheduled_at: string
  origin_label: string | null
  destination_label: string | null
  meeting_point: string | null
  // 0074 : point public de rendez-vous, trajet du conducteur, contacts
  // (seulement entre familles d'un trajet confirmé).
  meeting_point_lat?: number | null
  meeting_point_lng?: number | null
  covered_by_trip_id?: string | null
  contacts?: Array<{
    first_name: string | null
    phone: string
    role: 'parent' | 'conducteur'
  }>
  driver_first_name: string | null
  i_am_driver: boolean
  driver_household: boolean
  // Lot 8 (0058) : seulement après réservation (décision g).
  driver_card?: {
    car_model: string | null
    car_color: string | null
    plate: string | null
    photo_path: string | null
  } | null
  children: Array<FicheEnfant>
  agreements: Array<FicheAccord>
  events: Array<FicheEvenement>
}

export const LIBELLE_EVENEMENT: Record<string, string> = {
  arrive_rdv: 'Arrivé au rendez-vous',
  prise_en_charge: 'Prise en charge',
  remise_declaree: 'Enfant déposé (déclaré par le conducteur)',
  remise_confirmee: 'Remise confirmée par la famille',
  arrivee_finale: 'Arrivée finale',
  retard: 'Retard annoncé',
  absence: 'Absence signalée',
  incident: 'Incident signalé',
  correction: 'Correction',
  appel_tente: 'Appel tenté',
}

export const LIBELLE_GARDE: Record<Custody, string> = {
  famille: 'Avec sa famille',
  conducteur: 'Pris en charge par le conducteur',
  receveur: 'Déposé',
}

const PREFIXE = 'mooveee:fiche:'

export function enregistrerFiche(fiche: Fiche): void {
  try {
    window.localStorage.setItem(
      PREFIXE + fiche.id,
      JSON.stringify({ fiche, savedAt: new Date().toISOString() }),
    )
  } catch {
    // Stockage refusé : pas de copie hors ligne, rien d'autre à faire.
  }
}

export function lireFicheLocale(
  tripId: string,
): { fiche: Fiche; savedAt: string } | null {
  try {
    const raw = window.localStorage.getItem(PREFIXE + tripId)
    return raw ? (JSON.parse(raw) as { fiche: Fiche; savedAt: string }) : null
  } catch {
    return null
  }
}

// Tests du 25/12 : chez la famille aidée, la fiche montre les lieux
// convenus (prise en charge, arrivée), jamais « Domicile » du conducteur.
const maison = (l: string) =>
  l.trim().toLowerCase() === 'domicile' ? 'Maison' : l

export function lieuxAffiches(fiche: Fiche): {
  depart: string
  arrivee: string
} {
  const accord = fiche.agreements.at(0)
  const domicile = (l: string | null) =>
    (l ?? '').trim().toLowerCase() === 'domicile'
  if (fiche.driver_household || !accord) {
    const repli = fiche.meeting_point ?? 'Lieu à préciser'
    return {
      // Un seul mot pour le départ de la famille : « Maison » (supplément
      // du 29/12, point 2), comme dans le calendrier.
      depart:
        fiche.driver_household || !domicile(fiche.origin_label)
          ? maison(fiche.origin_label ?? repli)
          : repli,
      arrivee:
        fiche.driver_household || !domicile(fiche.destination_label)
          ? maison(fiche.destination_label ?? repli)
          : repli,
    }
  }
  return { depart: accord.pickup_label, arrivee: accord.dropoff_label }
}

// Lot 3 (étape 2) : le bouton unique du conducteur reprend le dépôt convenu.
export function libelleBoutonDepot(accord: FicheAccord | undefined): string {
  if (!accord) return 'Enfant déposé'
  if (accord.dropoff_mode === 'seul') return 'Déposé, il rentre seul'
  if (accord.dropoff_mode === 'lieu') return `Déposé à ${accord.dropoff_label}`
  return accord.receiver_name.trim()
    ? `Remis à ${accord.receiver_name}`
    : 'Enfant déposé'
}

export function libelleAccueil(accord: FicheAccord): string {
  if (accord.dropoff_mode === 'seul') return 'Il rentre seul, il a la clé'
  if (accord.dropoff_mode === 'lieu')
    return accord.receiver_name.trim()
      ? `Accueilli sur place par ${accord.receiver_name}`
      : 'Déposé au lieu convenu'
  return accord.receiver_name
}

// Numéro composable : chiffres et « + » seulement.
export function lienTelephone(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}

// Parcours simplifié du 29/12, point 3 : le jour même, un seul grand bouton
// par enfant, qui change à chaque étape. Il reprend les déclarations
// existantes (mêmes conditions que les anciens boutons) : prise en charge,
// puis remise (déclarée par le conducteur, ou confirmée par la famille).
// Le prénom n'est affiché que si trip_day_sheet le renvoie.
export interface EtapeJour {
  kind:
    | 'prise_en_charge'
    | 'remise_declaree'
    | 'remise_confirmee'
    | 'arrivee_finale'
  childId: string
  libelle: string
}

export function etapesDuJour(
  fiche: Fiche,
  options: { vacances?: boolean } = {},
): Array<EtapeJour> {
  const etapes: Array<EtapeJour> = []
  // B6 : un trajet tombé en vacances n'a pas d'étapes.
  if (options.vacances) return etapes
  for (const c of fiche.children) {
    if (!(c.mine || fiche.driver_household)) continue
    const prenom = c.first_name ?? 'L’enfant'
    const etape = (kind: EtapeJour['kind'], libelle: string) =>
      etapes.push({ kind, childId: c.child_id, libelle })
    if (
      c.custody === 'famille' &&
      !(c.mine && fiche.driver_household) &&
      (fiche.i_am_driver || c.mine)
    ) {
      etape('prise_en_charge', `${prenom} est à bord`)
    } else if (c.custody === 'conducteur' && fiche.i_am_driver) {
      etape('remise_declaree', `${prenom} est remis(e)`)
    } else if (
      c.custody === 'conducteur' &&
      c.mine &&
      !fiche.driver_household
    ) {
      etape('remise_confirmee', `${prenom} est remis(e)`)
    } else if (
      // B6 (retour du 30/12) : « arrivé » seulement s'il y a un conducteur.
      fiche.driver_first_name &&
      c.mine &&
      fiche.driver_household &&
      c.custody !== 'conducteur' &&
      !fiche.events.some(
        (e) =>
          e.kind === 'arrivee_finale' && e.child_id === c.child_id && e.active,
      )
    ) {
      etape('arrivee_finale', `${prenom} est arrivé(e)`)
    }
  }
  return etapes
}

// Retour du 30/12, A6 : une date toujours complète, une seule fois :
// « Lundi 4 janvier · 14 h 09 ».
export function dateTrajet(iso: string): string {
  const d = new Date(iso)
  const jour = d.toLocaleDateString('fr-BE', {
    timeZone: 'Europe/Brussels',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const [hh, mm] = d
    .toLocaleTimeString('fr-BE', {
      timeZone: 'Europe/Brussels',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    .split(':')
  return `${jour.charAt(0).toUpperCase()}${jour.slice(1)} · ${Number(hh)} h ${mm}`
}

// A3 : « Itinéraire » envoie les coordonnées du point, jamais son nom. Le
// parent choisit son application ; sans coordonnées, pas de bouton.
export interface LiensItineraire {
  waze: string
  google: string
  plans: string
  geo: string
}

export function liensItineraire(
  lat: number | string | null | undefined,
  lng: number | string | null | undefined,
  label?: string | null,
): LiensItineraire | null {
  if (lat == null || lng == null || lat === '' || lng === '') return null
  const la = Number(lat)
  const lo = Number(lng)
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return null
  const q = label ? `(${encodeURIComponent(label.trim())})` : ''
  return {
    waze: `https://waze.com/ul?ll=${la},${lo}&navigate=yes`,
    google: `https://www.google.com/maps/dir/?api=1&destination=${la},${lo}`,
    plans: `https://maps.apple.com/?daddr=${la},${lo}`,
    geo: `geo:${la},${lo}?q=${la},${lo}${q}`,
  }
}

// G3 : les remises déjà faites pour MES enfants, avec qui et à quelle heure.
export interface RemiseFaite {
  childId: string
  prenom: string
  par: string | null
  heure: string
}

export function remisesFaites(fiche: Fiche): Array<RemiseFaite> {
  const res: Array<RemiseFaite> = []
  for (const c of fiche.children) {
    if (!c.mine) continue
    const e = [...fiche.events]
      .reverse()
      .find(
        (x) =>
          x.active &&
          x.child_id === c.child_id &&
          (x.kind === 'remise_declaree' || x.kind === 'remise_confirmee'),
      )
    if (!e) continue
    const declaree = fiche.events.find(
      (x) =>
        x.active && x.child_id === c.child_id && x.kind === 'remise_declaree',
    )
    res.push({
      childId: c.child_id,
      prenom: c.first_name ?? 'Votre enfant',
      par: (declaree ?? e).actor_first_name,
      heure: (declaree ?? e).occurred_at,
    })
  }
  return res
}
