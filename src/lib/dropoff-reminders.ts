import { supabase } from '@/lib/supabase'
import { lieuSansDomicile } from '@/lib/rendezvous'
import { remisesRestantes } from '@/lib/remises'

// ---------------------------------------------------------------------
// Relance du bulletin de trajet (Doc1 §12.2) : un trajet dont le
// conducteur est l'utilisateur, passé depuis plus de
// app_settings.dropoff_reminder_minutes, avec au moins un enfant à bord
// sans confirmation de dépôt, doit produire une relance.
//
// POINT D'ACCROCHE PUSH : pour l'instant la relance est une alerte
// affichée à l'ouverture de l'app (DropoffReminderBanner). Le jour où
// les notifications push arrivent, la MÊME détection devra tourner côté
// serveur (cron ou edge function appelant cette logique en SQL) — sans
// introduire de dépendance serveur au runtime de l'app (mode SPA).
// ---------------------------------------------------------------------

// Fenêtre de retour en arrière : au-delà, un trajet non confirmé cesse
// d'alerter (la relance vise le trajet du jour, pas un historique).
const REMINDER_LOOKBACK_HOURS = 24

export interface DropoffReminder {
  tripId: string
  scheduledAt: string
  originLabel: string | null
  destinationLabel: string | null
  unconfirmedCount: number
}

export async function fetchPendingDropoffReminders(
  userId: string,
): Promise<Array<DropoffReminder>> {
  // Le délai est un paramètre app_settings, jamais une constante.
  // Paramètre absent (migration non appliquée) : aucune relance.
  const { data: setting } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'dropoff_reminder_minutes')
    .maybeSingle()
  if (!setting) return []

  const delayMinutes = Number(setting.value)
  if (!Number.isFinite(delayMinutes)) return []

  const now = Date.now()
  const from = new Date(now - REMINDER_LOOKBACK_HOURS * 3_600_000).toISOString()
  const to = new Date(now - delayMinutes * 60_000).toISOString()
  if (from >= to) return []

  const { data: trips } = await supabase
    .from('trips')
    .select(
      'id, scheduled_at, origin_label, destination_label, departure_zone, meeting_points(label)',
    )
    .eq('driver_id', userId)
    .neq('status', 'annule')
    .gte('scheduled_at', from)
    .lte('scheduled_at', to)
    .order('scheduled_at')
  if (!trips || trips.length === 0) return []

  const tripIds = trips.map((t) => t.id)

  // Tests du 26/12 : la remise se déclare dans le journal du jour J
  // (trip_events, 0035), plus dans l'ancienne table de confirmations.
  // Un enfant compte comme déposé dès qu'une remise ou l'arrivée finale
  // est déclarée ; une arrivée finale couvre tout le trajet. Les deux
  // lectures passent par la RLS du foyer conducteur. Aucun prénom ici.
  const [aboardResult, eventsResult, mesEnfantsResult] = await Promise.all([
    supabase
      .from('trip_children')
      .select('trip_id, child_id')
      .in('trip_id', tripIds),
    supabase
      .from('trip_events')
      .select('trip_id, child_id, kind')
      .in('trip_id', tripIds)
      .in('kind', ['remise_declaree', 'remise_confirmee', 'arrivee_finale']),
    // Enfants du foyer du conducteur (RLS foyer) : pas de remise pour eux.
    supabase.from('children').select('id'),
  ])

  const aBord = aboardResult.data ?? []
  const events = eventsResult.data ?? []
  const enfantsDuConducteur = new Set(
    (mesEnfantsResult.data ?? []).map((c) => c.id),
  )

  return trips.flatMap((trip) => {
    const restants = remisesRestantes(
      trip.id,
      aBord,
      events,
      enfantsDuConducteur,
    )
    if (restants <= 0) return []
    const point = trip.meeting_points?.label ?? null
    return [
      {
        tripId: trip.id,
        scheduledAt: trip.scheduled_at,
        originLabel: lieuSansDomicile(
          trip.origin_label,
          point,
          trip.departure_zone,
        ),
        destinationLabel: lieuSansDomicile(
          trip.destination_label,
          point,
          trip.departure_zone,
        ),
        unconfirmedCount: restants,
      },
    ]
  })
}
