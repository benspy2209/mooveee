import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import {
  CalendarDays,
  CalendarHeart,
  CarFront,
  CircleAlert,
  CircleCheck,
  Heart,
  Plus,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import { prochaineActivite } from '@/lib/accueil'
import { LIBELLE_STATUT, statutTrajet } from '@/lib/parcours'
import type { StatutTrajet } from '@/lib/parcours'
import { messageErreur } from '@/lib/erreurs'

// Accueil « piste C » (brief de Stéphane, 14/12/2026). L'écran part de
// la prochaine activité connue ; l'aller et le retour restent deux
// trajets distincts, chacun avec son statut et ses deux actions.
// Une proposition n'est jamais présentée comme confirmée : seul un
// conducteur engagé donne « Confirmé » (statutTrajet).
// L'ancien atterrissage (/foyer, /semaine) reste accessible tel quel.

export const Route = createFileRoute('/_authed/accueil')({
  component: AccueilPage,
})

interface Trajet {
  id: string
  activity_id: string | null
  direction: 'aller' | 'retour'
  scheduled_at: string
  status: string
  driver_id: string | null
  published_to_hub: boolean
  activities: { label: string } | null
  trip_children: Array<{ child_id: string }>
}

const OK: ReadonlyArray<StatutTrajet> = ['confirme', 'je_conduis']

function heure(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-BE', {
    timeZone: 'Europe/Brussels',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function jourLong(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-BE', {
    timeZone: 'Europe/Brussels',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

function jourISO(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Brussels',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso))
}

function AccueilPage() {
  const { user, profile } = useAuth()
  const userId = user?.id ?? null
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [trajets, setTrajets] = useState<Array<Trajet>>([])
  const [enfants, setEnfants] = useState<Map<string, string>>(new Map())
  const [membres, setMembres] = useState<Array<string>>([])
  const [enAttente, setEnAttente] = useState<Map<string, number>>(new Map())
  const [aDesActivites, setADesActivites] = useState(false)

  const charger = useCallback(async () => {
    if (!userId) return
    setErreur(null)
    const { data: foyer, error: foyerError } = await supabase
      .from('household_members')
      .select('household_id')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle()
    if (foyerError || !foyer) {
      setErreur(foyerError ? messageErreur(foyerError) : null)
      setChargement(false)
      return
    }

    // Fenêtre : depuis le début de la journée (activité en cours) jusqu'à
    // 60 jours. Au-delà, l'accueil renvoie au calendrier.
    const debut = new Date()
    debut.setHours(0, 0, 0, 0)
    const fin = new Date(Date.now() + 60 * 86_400_000)

    const [trajetsRes, enfantsRes, membresRes, activitesRes] =
      await Promise.all([
        supabase
          .from('trips')
          .select(
            'id, activity_id, direction, scheduled_at, status, driver_id, published_to_hub, activities(label), trip_children(child_id)',
          )
          .eq('household_id', foyer.household_id)
          .not('activity_id', 'is', null)
          .neq('status', 'annule')
          .gte('scheduled_at', debut.toISOString())
          .lte('scheduled_at', fin.toISOString())
          .order('scheduled_at')
          .limit(200),
        supabase
          .from('children')
          .select('id, first_name')
          .eq('household_id', foyer.household_id),
        supabase
          .from('household_members')
          .select('user_id')
          .eq('household_id', foyer.household_id),
        supabase
          .from('activities')
          .select('id', { count: 'exact', head: true })
          .eq('household_id', foyer.household_id),
      ])

    const premiereErreur =
      trajetsRes.error ??
      enfantsRes.error ??
      membresRes.error ??
      activitesRes.error
    if (premiereErreur) {
      setErreur(messageErreur(premiereErreur))
      setChargement(false)
      return
    }

    const liste = (trajetsRes.data ?? []) as Array<Trajet>
    setTrajets(liste)
    setEnfants(
      new Map((enfantsRes.data ?? []).map((c) => [c.id, c.first_name])),
    )
    setMembres((membresRes.data ?? []).map((m) => m.user_id))
    setADesActivites((activitesRes.count ?? 0) > 0)

    // Demandes de place encore sans réponse définitive sur ces trajets.
    const ids = liste.map((t) => t.id)
    if (ids.length > 0) {
      const { data: demandes } = await supabase
        .from('trip_requests')
        .select('trip_id')
        .in('trip_id', ids)
        .in('status', ['en_attente', 'en_discussion'])
      const parTrajet = new Map<string, number>()
      for (const d of demandes ?? []) {
        parTrajet.set(d.trip_id, (parTrajet.get(d.trip_id) ?? 0) + 1)
      }
      setEnAttente(parTrajet)
    } else {
      setEnAttente(new Map())
    }
    setChargement(false)
  }, [userId])

  useEffect(() => {
    void charger()
  }, [charger])

  const prochaine = prochaineActivite(trajets, new Date())
  const reference = prochaine?.aller ?? prochaine?.retour ?? null
  const prenoms = reference
    ? reference.trip_children
        .map((c) => enfants.get(c.child_id))
        .filter((p): p is string => Boolean(p))
    : []

  const statutDe = (t: Trajet): StatutTrajet =>
    statutTrajet({
      annule: t.status === 'annule',
      conducteurId: t.driver_id,
      mesUserIds: membres,
      publieAuHub: t.published_to_hub,
      demandesEnAttente: enAttente.get(t.id) ?? 0,
      scheduledAt: t.scheduled_at,
    })

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-5">
        <h1 className="display-title flex items-center gap-2 text-3xl">
          Bonjour{profile?.first_name ? ` ${profile.first_name}` : ''} !
          <Heart
            aria-hidden
            className="h-7 w-7 -rotate-12 text-[#f07b5c]"
            strokeWidth={2.2}
          />
        </h1>

        {erreur && (
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {erreur}
          </p>
        )}

        {chargement ? (
          <p className="text-sm text-gray-500">Chargement…</p>
        ) : prochaine && reference ? (
          <section
            aria-labelledby="prochaine-activite"
            className="island-shell relative mt-3 rounded-3xl p-5 pt-7"
          >
            {/* Étiquette posée sur le bord, comme dans les maquettes. */}
            <p
              id="prochaine-activite"
              className="absolute -top-3.5 left-5 rounded-full bg-[#fbe3a0] px-3.5 py-1 text-sm font-semibold text-[var(--forest)]"
            >
              Prochaine activité
            </p>
            <div className="flex items-center gap-4">
              <span
                aria-hidden
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[var(--peche)] text-[#e0603f]"
              >
                <CalendarHeart className="h-8 w-8" strokeWidth={1.8} />
              </span>
              <div className="border-l-2 border-[var(--bordure)] pl-4">
                <p className="text-xl font-bold text-gray-900">
                  {prenoms.length > 0 ? `${prenoms.join(' et ')} · ` : ''}
                  {reference.activities?.label ?? 'Activité'}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-600">
                  <CalendarDays aria-hidden className="h-4 w-4" />
                  <span className="first-letter:uppercase">
                    {jourLong(reference.scheduled_at)}
                  </span>
                </p>
              </div>
            </div>

            <ul className="mt-4 space-y-3">
              {(['aller', 'retour'] as const).map((sens) => {
                const t = prochaine[sens]
                if (!t) return null
                const statut = statutDe(t)
                const regle = OK.includes(statut)
                return (
                  <li
                    key={t.id}
                    className="rounded-2xl border border-gray-200 p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-gray-900">
                        {sens === 'aller' ? 'Aller' : 'Retour'} ·{' '}
                        {heure(t.scheduled_at)}
                      </p>
                      <p
                        className={`flex items-center gap-1 text-sm ${regle ? 'text-teal-800' : 'text-amber-800'}`}
                      >
                        {regle ? (
                          <CircleCheck aria-hidden className="h-4 w-4" />
                        ) : (
                          <CircleAlert aria-hidden className="h-4 w-4" />
                        )}
                        {LIBELLE_STATUT[statut]}
                      </p>
                    </div>
                    {statut === 'a_organiser' && (
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <Link
                          to="/hubs"
                          aria-label={`Chercher une place pour ${sens === 'aller' ? 'l’aller' : 'le retour'}`}
                          className="btn-lagoon px-3 py-2.5 text-center text-sm"
                        >
                          Chercher
                        </Link>
                        <Link
                          to="/semaine"
                          search={{
                            trajet: t.id,
                            jour: jourISO(t.scheduled_at),
                          }}
                          aria-label={`Proposer une place pour ${sens === 'aller' ? 'l’aller' : 'le retour'}`}
                          className="btn-ghost px-3 py-2.5 text-center text-sm"
                        >
                          Proposer
                        </Link>
                      </div>
                    )}
                    {statut === 'attente_accord' && (
                      <Link
                        to="/demandes"
                        className="mt-2 inline-block text-sm underline"
                      >
                        Voir la réponse attendue
                      </Link>
                    )}
                    {(statut === 'je_conduis' || statut === 'confirme') && (
                      <Link
                        to="/trajet/$id"
                        params={{ id: t.id }}
                        className="mt-2 inline-block text-sm underline"
                      >
                        Ouvrir la fiche du trajet
                      </Link>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ) : (
          <section className="island-shell rounded-3xl p-5">
            <p className="text-base font-semibold text-gray-900">
              {aDesActivites
                ? 'Aucun trajet prévu dans les prochaines semaines.'
                : 'Commencez par l’activité de votre enfant.'}
            </p>
            <p className="mt-1 text-sm text-gray-600">
              {aDesActivites
                ? 'Créez les trajets depuis le calendrier, ou ajoutez une activité.'
                : 'Mooveee prépare ensuite l’aller et le retour pour vous.'}
            </p>
            <Link
              to="/activites"
              className="mt-4 flex items-center justify-center gap-2 btn-lagoon px-4 py-2.5 text-sm font-semibold"
            >
              <Plus aria-hidden className="h-4 w-4" />
              Ajouter une activité
            </Link>
          </section>
        )}

        {/* Les actions principales restent disponibles sans activité
            préenregistrée (brief, dernier point du parcours). */}
        <nav aria-label="Actions principales" className="space-y-3">
          <Link
            to="/hubs"
            className="flex items-center justify-between rounded-2xl btn-lagoon px-5 py-4 text-base font-semibold"
          >
            <span className="flex items-center gap-3">
              <CarFront aria-hidden className="h-6 w-6" />
              Trouver une place
            </span>
            <span aria-hidden>→</span>
          </Link>
          <Link
            to="/semaine"
            className="flex items-center justify-between rounded-2xl btn-ghost px-5 py-4 text-base font-semibold"
          >
            <span className="flex items-center gap-3">
              <CarFront aria-hidden className="h-6 w-6" />
              Proposer une place
            </span>
            <span aria-hidden>→</span>
          </Link>
          <Link
            to="/semaine"
            className="flex items-center justify-center gap-2 py-2 text-sm font-medium text-gray-700 underline"
          >
            <CalendarDays aria-hidden className="h-4 w-4" />
            Voir le calendrier
          </Link>
        </nav>
      </div>
    </main>
  )
}
