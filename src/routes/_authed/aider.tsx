import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeft, Car, CircleCheck, MapPin, Navigation } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { BRUSSELS_TZ, toBrusselsWallClock } from '@/lib/trips'
import { BoutonBas, LigneBouton, TitreEcran } from '@/components/ui-mooveee'
import { messageErreur } from '@/lib/erreurs'
import { PassageModal, PublishSection } from './semaine'

import type { Database } from '@/types/database'

// Parcours simplifié de Stéphane (décembre 2026), chemin 2 « je peux
// aider » : « Partage au cercle », « Je passe par là » et « Je pars
// maintenant » deviennent une seule entrée.
// 1. « Où allez-vous ? » : les prochains trajets du foyer où un adulte du
//    foyer conduit, puis « Je pars maintenant » et « Un autre trajet ».
// 2. « Sur votre chemin » : d'abord les demandes des familles des cercles
//    (needs_for_me, 0070), puis « Laisser ma place visible ».
// Jamais le prénom d'un enfant d'une autre famille, jamais d'adresse :
// needs_for_me ne renvoie ni l'un ni l'autre. Aucun temps de détour ni
// macaron : aucune donnée réelle ne les porte encore.

export const Route = createFileRoute('/_authed/aider')({
  component: AiderPage,
})

type TripDirection = Database['public']['Enums']['trip_direction']
type TripStatus = Database['public']['Enums']['trip_status']
type Demande = Database['public']['Functions']['needs_for_me']['Returns'][0]

// Mêmes colonnes que la semaine : PublishSection les attend.
interface Trajet {
  id: string
  activity_id: string | null
  covered_by_trip_id?: string | null
  direction: TripDirection
  status: TripStatus
  driver_id: string | null
  scheduled_at: string
  origin_label: string | null
  destination_label: string | null
  hub_id: string | null
  published_to_hub: boolean
  seats_total: number | null
  seats_available: number | null
  meeting_point_id: string | null
  departure_zone: string | null
  linked_trip_id: string | null
  has_children: boolean
  activities: { label: string } | null
  trip_children: Array<{ child_id: string }>
}

interface Cercle {
  id: string
  name: string
  place_label: string | null
}

type Choix =
  | { type: 'trajet'; trajetId: string }
  | { type: 'maintenant' }
  | { type: 'autre' }

// Même fenêtre que la détection de besoins proches (0013) : même sens,
// à moins de 90 minutes.
const FENETRE_MS = 90 * 60 * 1000
const NB_TRAJETS = 8

function jourHeure(iso: string): string {
  const s = new Date(iso).toLocaleString('fr-BE', {
    timeZone: BRUSSELS_TZ,
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function heure(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-BE', {
    timeZone: BRUSSELS_TZ,
    hour: '2-digit',
    minute: '2-digit',
  })
}

// « Je pars maintenant » : dans cinq minutes, en heure bruxelloise.
function dansCinqMinutes(): { date: string; time: string } {
  const w = toBrusselsWallClock(new Date(Date.now() + 5 * 60 * 1000))
  const p = (n: number) => String(n).padStart(2, '0')
  return { date: `${w.y}-${p(w.m)}-${p(w.d)}`, time: `${p(w.hh)}:${p(w.mm)}` }
}

function prenoms(liste: Array<string>): string {
  if (liste.length <= 1) return liste[0] ?? ''
  return `${liste.slice(0, -1).join(', ')} et ${liste[liste.length - 1]}`
}

function AiderPage() {
  const { user } = useAuth()
  const userId = user?.id ?? null

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [householdId, setHouseholdId] = useState<string | null>(null)
  const [trajets, setTrajets] = useState<Array<Trajet>>([])
  const [enfants, setEnfants] = useState<Map<string, string>>(new Map())
  const [cercles, setCercles] = useState<Array<Cercle>>([])
  const [demandes, setDemandes] = useState<Array<Demande>>([])
  const [choix, setChoix] = useState<Choix | null>(null)

  const chargerDemandes = useCallback(async () => {
    const { data, error } = await supabase.rpc('needs_for_me')
    if (error) {
      setLoadError(messageErreur(error))
      return
    }
    setDemandes(data)
  }, [])

  const load = useCallback(async () => {
    if (!userId) return
    setLoadError(null)

    const { data: membership, error: membershipError } = await supabase
      .from('household_members')
      .select('household_id')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle()
    if (membershipError) {
      setLoadError(messageErreur(membershipError))
      setLoading(false)
      return
    }
    if (!membership) {
      setHouseholdId(null)
      setLoading(false)
      return
    }

    const [membresResult, enfantsResult, cerclesResult, trajetsResult] =
      await Promise.all([
        supabase
          .from('household_members')
          .select('user_id')
          .eq('household_id', membership.household_id),
        supabase
          .from('children')
          .select('id, first_name')
          .eq('household_id', membership.household_id),
        supabase
          .from('hub_members')
          .select('hub_id, hubs(id, name, place_label)')
          .eq('user_id', userId)
          .not('validated_at', 'is', null),
        supabase
          .from('trips')
          .select(
            'id, activity_id, covered_by_trip_id, direction, status, driver_id, scheduled_at, origin_label, destination_label, hub_id, published_to_hub, seats_total, seats_available, meeting_point_id, departure_zone, linked_trip_id, has_children, activities(label), trip_children(child_id)',
          )
          .eq('household_id', membership.household_id)
          .neq('status', 'annule')
          .not('driver_id', 'is', null)
          .gte('scheduled_at', new Date().toISOString())
          .order('scheduled_at')
          .limit(NB_TRAJETS * 3),
      ])

    const firstError =
      membresResult.error ??
      enfantsResult.error ??
      cerclesResult.error ??
      trajetsResult.error
    if (firstError) {
      setLoadError(messageErreur(firstError))
      setLoading(false)
      return
    }

    // Seulement les trajets où un adulte du foyer conduit.
    const adultes = new Set((membresResult.data ?? []).map((m) => m.user_id))
    setHouseholdId(membership.household_id)
    setTrajets(
      (trajetsResult.data ?? [])
        .filter((t) => t.driver_id !== null && adultes.has(t.driver_id))
        .slice(0, NB_TRAJETS),
    )
    setEnfants(
      new Map((enfantsResult.data ?? []).map((c) => [c.id, c.first_name])),
    )
    setCercles((cerclesResult.data ?? []).map((m) => m.hubs))
    await chargerDemandes()
    setLoading(false)
  }, [userId, chargerDemandes])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500">Chargement…</p>
      </div>
    )
  }

  if (loadError) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm island-shell rounded-3xl p-8">
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              void load()
            }}
            className="mt-4 w-full btn-ghost px-4 py-2 text-sm"
          >
            Réessayer
          </button>
        </div>
      </main>
    )
  }

  if (!householdId || !userId) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm island-shell rounded-3xl p-8">
          <h1 className="display-title text-2xl font-semibold">
            Où allez-vous ?
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Vous devez d’abord créer ou rejoindre un foyer.
          </p>
          <Link
            to="/foyer"
            className="mt-6 block w-full btn-lagoon px-4 py-2.5 text-center text-sm font-semibold"
          >
            Aller à mon foyer
          </Link>
        </div>
      </main>
    )
  }

  const trajetChoisi =
    choix?.type === 'trajet'
      ? (trajets.find((t) => t.id === choix.trajetId) ?? null)
      : null

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-5">
        {choix === null ? (
          <Link
            to="/accueil"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--forest)] no-underline"
          >
            <ArrowLeft aria-hidden className="h-4 w-4" /> Mooveee
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => setChoix(null)}
            className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--forest)]"
          >
            <ArrowLeft aria-hidden className="h-4 w-4" /> Où allez-vous ?
          </button>
        )}

        {choix === null ? (
          <EtapeOu trajets={trajets} enfants={enfants} onChoix={setChoix} />
        ) : (
          <EtapeChemin
            choix={choix}
            trajet={trajetChoisi}
            demandes={demandes}
            cercles={cercles}
            userId={userId}
            householdId={householdId}
            rechargerDemandes={chargerDemandes}
            recharger={load}
            onTrajetPatche={(patch) => {
              if (!trajetChoisi) return
              setTrajets((liste) =>
                liste.map((t) =>
                  t.id === trajetChoisi.id ? { ...t, ...patch } : t,
                ),
              )
            }}
          />
        )}
      </div>
    </main>
  )
}

function EtapeOu({
  trajets,
  enfants,
  onChoix,
}: {
  trajets: Array<Trajet>
  enfants: Map<string, string>
  onChoix: (c: Choix) => void
}) {
  return (
    <>
      <TitreEcran titre="Où allez-vous ?" />

      {trajets.length > 0 && (
        <ul className="space-y-2">
          {trajets.map((t) => {
            const noms = t.trip_children.flatMap((tc) => {
              const n = enfants.get(tc.child_id)
              return n ? [n] : []
            })
            const activite =
              t.activities?.label ??
              (t.direction === 'aller'
                ? t.destination_label
                : t.origin_label) ??
              'Trajet'
            return (
              <li key={t.id}>
                <LigneBouton
                  icone={Car}
                  teinte="menthe"
                  titre={`${jourHeure(t.scheduled_at)} · ${activite}`}
                  sousTitre={
                    noms.length > 0
                      ? `Votre trajet avec ${prenoms(noms)}`
                      : 'Votre trajet'
                  }
                  onClick={() => onChoix({ type: 'trajet', trajetId: t.id })}
                />
              </li>
            )
          })}
        </ul>
      )}

      <div className="space-y-2">
        <LigneBouton
          icone={Navigation}
          teinte="soleil"
          titre="Je pars maintenant"
          onClick={() => onChoix({ type: 'maintenant' })}
        />
        <LigneBouton
          icone={MapPin}
          teinte="creme"
          titre="Un autre trajet"
          sousTitre="Courses, travail…"
          onClick={() => onChoix({ type: 'autre' })}
        />
      </div>
    </>
  )
}

function EtapeChemin({
  choix,
  trajet,
  demandes,
  cercles,
  userId,
  householdId,
  rechargerDemandes,
  recharger,
  onTrajetPatche,
}: {
  choix: Choix
  trajet: Trajet | null
  demandes: Array<Demande>
  cercles: Array<Cercle>
  userId: string
  householdId: string
  rechargerDemandes: () => Promise<void>
  recharger: () => Promise<void>
  onTrajetPatche: (patch: Partial<Trajet>) => void
}) {
  const [occupe, setOccupe] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [ouvrirPlace, setOuvrirPlace] = useState(false)
  const [placePubliee, setPlacePubliee] = useState(false)

  const maintenant = Date.now()
  const surLeChemin = demandes.filter((d) => {
    const quand = new Date(d.scheduled_at).getTime()
    if (choix.type === 'trajet') {
      if (!trajet) return false
      const depart = new Date(trajet.scheduled_at).getTime()
      return (
        d.direction === trajet.direction &&
        Math.abs(quand - depart) <= FENETRE_MS
      )
    }
    if (choix.type === 'maintenant') return quand - maintenant <= FENETRE_MS
    return true
  })

  async function jePeux(needId: string) {
    setOccupe(needId)
    setErreur(null)
    const { error } = await supabase.rpc('offer_for_need', { p_need: needId })
    setOccupe(null)
    if (error) setErreur(messageErreur(error))
    // Pas d'état optimiste : on relit toujours la base.
    await rechargerDemandes()
  }

  if (choix.type === 'trajet' && !trajet) {
    return (
      <p className="text-sm text-gray-600">Ce trajet n’est plus disponible.</p>
    )
  }

  return (
    <>
      <TitreEcran
        titre="Sur votre chemin"
        sousTitre={
          trajet
            ? `${jourHeure(trajet.scheduled_at)} · ${
                trajet.activities?.label ?? 'votre trajet'
              }`
            : choix.type === 'maintenant'
              ? 'Vous partez maintenant'
              : undefined
        }
      />

      {surLeChemin.length > 0 ? (
        <ul className="space-y-2">
          {surLeChemin.map((d) => {
            const propose = d.my_offer_status === 'propose'
            const lieu = d.meeting_point_label || d.place_label
            return (
              <li
                key={d.need_id}
                className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-3.5"
              >
                <p className="font-bold text-[var(--forest)]">
                  {d.children_count} enfant{d.children_count > 1 ? 's' : ''}
                  {d.hub_name ? ` · ${d.hub_name}` : ''}
                </p>
                <p className="text-sm text-gray-700">
                  {[lieu, heure(d.scheduled_at)].filter(Boolean).join(' · ')}
                </p>
                {choix.type !== 'trajet' && (
                  <p className="text-xs text-gray-500">
                    {d.direction === 'aller' ? 'Aller' : 'Retour'} ·{' '}
                    {jourHeure(d.scheduled_at)}
                    {d.activity_label ? ` · ${d.activity_label}` : ''}
                  </p>
                )}
                {propose ? (
                  <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-[#e3f4e8] p-2.5 text-sm text-[#1d6b3c]">
                    <CircleCheck aria-hidden className="mt-0.5 h-4 w-4" />
                    Vous avez dit « Je peux l’emmener ». Le parent doit encore
                    accepter : rien n’est confirmé.
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={occupe === d.need_id}
                    onClick={() => void jePeux(d.need_id)}
                    className="mt-2 btn-lagoon px-3.5 py-1.5 text-sm font-semibold disabled:opacity-60"
                  >
                    {occupe === d.need_id ? 'Envoi…' : 'Je peux l’emmener'}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-gray-600">
          Aucune autre demande pour le moment.
        </p>
      )}

      {erreur && (
        <p role="alert" className="text-sm text-red-700">
          {erreur}
        </p>
      )}

      {cercles.length === 0 ? (
        <p className="text-sm text-gray-600">
          Pour laisser votre place visible, rejoignez d’abord un cercle.{' '}
          <Link to="/hubs" className="font-semibold underline">
            Mes cercles
          </Link>
        </p>
      ) : placePubliee ||
        (trajet && trajet.published_to_hub && !ouvrirPlace) ? (
        <p className="flex items-start gap-1.5 rounded-xl bg-[#e3f4e8] p-2.5 text-sm text-[#1d6b3c]">
          <CircleCheck aria-hidden className="mt-0.5 h-4 w-4" />
          Votre place est visible dans le cercle. Les familles peuvent vous
          envoyer une demande.
        </p>
      ) : trajet ? (
        ouvrirPlace ? (
          <PublishSection
            trip={trajet}
            myHubs={cercles}
            onPatched={onTrajetPatche}
            onChanged={() => void recharger()}
          />
        ) : (
          <BoutonBas onClick={() => setOuvrirPlace(true)}>
            Laisser ma place visible
          </BoutonBas>
        )
      ) : (
        <BoutonBas onClick={() => setOuvrirPlace(true)}>
          Laisser ma place visible
        </BoutonBas>
      )}

      {!trajet && ouvrirPlace && cercles.length > 0 && (
        <PassageModal
          userId={userId}
          householdId={householdId}
          myHubs={cercles}
          initial={choix.type === 'maintenant' ? dansCinqMinutes() : undefined}
          onCreated={() => {
            setOuvrirPlace(false)
            setPlacePubliee(true)
          }}
          onClose={() => setOuvrirPlace(false)}
        />
      )}
    </>
  )
}
