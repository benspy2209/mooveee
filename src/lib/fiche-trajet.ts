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

// « Itinéraire » : ouvre l'application de carte du téléphone vers le point
// PUBLIC de rendez-vous (jamais un domicile). Rien n'est envoyé tant que le
// parent ne touche pas le bouton.
export function lienItineraire(
  label: string | null,
  lat: number | null | undefined,
  lng: number | null | undefined,
): string | null {
  if (lat != null && lng != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
  }
  if (label && label.trim()) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(label.trim())}`
  }
  return null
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

export function etapesDuJour(fiche: Fiche): Array<EtapeJour> {
  const etapes: Array<EtapeJour> = []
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
