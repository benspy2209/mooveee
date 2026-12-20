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
  driver_first_name: string | null
  i_am_driver: boolean
  driver_household: boolean
  children: Array<FicheEnfant>
  agreements: Array<FicheAccord>
  events: Array<FicheEvenement>
}

export const LIBELLE_EVENEMENT: Record<string, string> = {
  arrive_rdv: 'Arrivé au rendez-vous',
  prise_en_charge: 'Prise en charge',
  remise_declaree: 'Remise déclarée par le conducteur',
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
  receveur: 'Remis à l’adulte qui le reçoit',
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
