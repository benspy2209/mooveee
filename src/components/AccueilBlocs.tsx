import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { BRUSSELS_TZ, fromBrusselsWallClock } from '@/lib/trips'
import { CarteVedette } from '@/components/ui-mooveee'
import { AnneauMacaron } from '@/components/Macaron'
import { PersonnePourLinstant } from '@/components/PersonnePourLinstant'
import { ecrirePrompts, lirePrompts } from '@/components/FrequenceSuggestions'
import {
  departRegulierLeJour,
  macaronConducteur,
  personnePourLinstant,
  suggestionPermise,
} from '@/lib/aide-chemin'
import type { MacaronConducteur } from '@/lib/aide-chemin'
import type { Point } from '@/lib/zone'

// Blocs de l'accueil ajoutés par le retour complet de Stéphane (30/12).
// A4 : une réponse à accepter apparaît en premier, avec le prénom de MON
//      enfant (jamais celui d'un autre) et un bouton vers la fiche du
//      trajet (fiche unique, A1).
// G2 : ma demande sans réponse depuis quelques heures : « Personne pour
//      l'instant » et quatre actions.
// E3 : « Sur votre chemin cette semaine » : une demande du cercle qui
//      croise un de mes trajets réguliers (ou un trajet où je conduis),
//      avec le macaron ; « Pas cette fois » ne prévient personne.

export function dateComplete(iso: string): string {
  const d = new Date(iso)
  const j = d.toLocaleDateString('fr-BE', {
    timeZone: BRUSSELS_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const h = d
    .toLocaleTimeString('fr-BE', {
      timeZone: BRUSSELS_TZ,
      hour: '2-digit',
      minute: '2-digit',
    })
    .replace(':', ' h ')
  return `${j.charAt(0).toUpperCase()}${j.slice(1)} · ${h}`
}

function prenoms(liste: Array<string>): string {
  if (liste.length <= 1) return liste[0] ?? 'votre enfant'
  return `${liste.slice(0, -1).join(', ')} et ${liste[liste.length - 1]}`
}

interface MaDemande {
  tripId: string
  status: string
  createdAt: string
  scheduledAt: string
  direction: 'aller' | 'retour'
  activite: string | null
  lieu: string | null
  enfants: Array<string>
  nbReponses: number
}

/** Mes demandes ouvertes (trouver quelqu'un), avec le nombre de réponses. */
export async function chargerMesDemandes(
  householdId: string,
): Promise<Array<MaDemande>> {
  const { data } = await supabase
    .from('trip_needs')
    .select(
      'trip_id, status, created_at, trips!trip_needs_trip_id_fkey(scheduled_at, direction, destination_label, origin_label, activities(label), trip_children(children(first_name)))',
    )
    .eq('household_id', householdId)
    .in('status', ['recherche', 'trouve'])
  const maintenant = Date.now()
  const liste = (data ?? []).filter(
    (n) => new Date(n.trips.scheduled_at).getTime() > maintenant,
  )
  const reponses = await Promise.all(
    liste.map((n) =>
      n.status === 'trouve'
        ? supabase
            .rpc('need_offers_for_trip', { p_trip: n.trip_id })
            .then(
              ({ data: o }) =>
                (o ?? []).filter((x) => x.status === 'propose').length,
            )
        : Promise.resolve(0),
    ),
  )
  return liste
    .map((n, i) => {
      const t = n.trips
      return {
        tripId: n.trip_id,
        status: n.status,
        createdAt: n.created_at,
        scheduledAt: t.scheduled_at,
        direction: t.direction,
        activite: t.activities?.label ?? null,
        lieu: t.direction === 'aller' ? t.destination_label : t.origin_label,
        enfants: t.trip_children.flatMap((tc) =>
          tc.children.first_name ? [tc.children.first_name] : [],
        ),
        nbReponses: reponses[i],
      }
    })
    .sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    )
}

export function ReponsesAAccepter({
  demandes,
}: {
  demandes: Array<MaDemande>
}) {
  const aAccepter = demandes.filter((d) => d.nbReponses > 0)
  if (aAccepter.length === 0) return null
  return (
    <CarteVedette etiquette="À accepter" teinteEtiquette="peche">
      <ul className="space-y-3">
        {aAccepter.map((d) => (
          <li key={d.tripId}>
            <p className="text-lg font-bold text-gray-900">
              {d.nbReponses} parent{d.nbReponses > 1 ? 's peuvent' : ' peut'}{' '}
              emmener {prenoms(d.enfants)}
            </p>
            <p className="text-sm text-gray-600">
              {dateComplete(d.scheduledAt)}
              {d.activite ? ` · ${d.activite}` : ''} ·{' '}
              {d.direction === 'aller' ? 'aller' : 'retour'} · à accepter
            </p>
            <Link
              to="/trajet/$id"
              params={{ id: d.tripId }}
              className="mt-2 block btn-lagoon px-4 py-3 text-center text-base font-semibold"
            >
              Voir et accepter
            </Link>
          </li>
        ))}
      </ul>
    </CarteVedette>
  )
}

export function SansReponse({
  demandes,
  onChange,
}: {
  demandes: Array<MaDemande>
  onChange: () => void | Promise<void>
}) {
  const maintenant = new Date()
  const d = demandes.find(
    (x) =>
      x.status === 'recherche' &&
      personnePourLinstant(
        new Date(x.createdAt),
        new Date(x.scheduledAt),
        maintenant,
      ),
  )
  if (!d) return null
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-[var(--forest)]">
        {dateComplete(d.scheduledAt)}
        {d.activite ? ` · ${d.activite}` : ''} ·{' '}
        {d.direction === 'aller' ? 'aller' : 'retour'}
      </p>
      <PersonnePourLinstant
        tripId={d.tripId}
        direction={d.direction}
        scheduledAt={d.scheduledAt}
        lieu={d.lieu}
        onChange={onChange}
      />
    </div>
  )
}

// --- E3 ---------------------------------------------------------------------
const CLE_SUGGESTION = 'mooveee.suggestion'

function point(lat: unknown, lng: unknown): Point | null {
  const a = Number(lat)
  const b = Number(lng)
  return lat != null && lng != null && Number.isFinite(a) && Number.isFinite(b)
    ? { lat: a, lng: b }
    : null
}

interface Suggestion {
  needId: string
  scheduledAt: string
  activite: string | null
  direction: 'aller' | 'retour'
  enfants: number
  hub: string | null
  monTrajet: string
  m: MacaronConducteur
}

export function SurVotreChemin({
  userId,
  householdId,
}: {
  userId: string
  householdId: string
}) {
  const [s, setS] = useState<Suggestion | null>(null)

  useEffect(() => {
    const etat = { annule: false }
    void (async () => {
      const prompts = await lirePrompts(userId)
      if (prompts.frequence === 'jamais') return
      const [demR, detR, ecR, regR, foyerR] = await Promise.all([
        supabase.rpc('needs_for_me'),
        supabase.rpc('needs_for_me_details'),
        supabase.from('need_dismissals').select('need_id'),
        supabase
          .from('regular_trips')
          .select(
            'label, weekdays, depart_time, seats, to_place:to_place_id (lat, lng), from_place:from_place_id (lat, lng)',
          )
          .eq('household_id', householdId),
        supabase
          .from('households')
          .select('usual_place:usual_place_id (lat, lng)')
          .eq('id', householdId)
          .maybeSingle(),
      ])
      const ecartees = new Set((ecR.data ?? []).map((x) => x.need_id))
      const details = new Map((detR.data ?? []).map((x) => [x.need_id, x]))
      const habituel = foyerR.data?.usual_place
        ? point(foyerR.data.usual_place.lat, foyerR.data.usual_place.lng)
        : null
      const semaine = Date.now() + 7 * 86_400_000
      const candidates: Array<Suggestion> = []
      for (const d of demR.data ?? []) {
        if (ecartees.has(d.need_id) || d.my_offer_status) continue
        if (new Date(d.scheduled_at).getTime() > semaine) continue
        const det = details.get(d.need_id)
        for (const r of regR.data ?? []) {
          const leJour = departRegulierLeJour(
            r.weekdays,
            r.depart_time,
            d.scheduled_at,
          )
          if (!leJour) continue
          const departIso = fromBrusselsWallClock(leJour).toISOString()
          const m = macaronConducteur(
            {
              scheduledAt: d.scheduled_at,
              rdv: det ? point(det.rdv_lat, det.rdv_lng) : null,
              childrenCount: d.children_count,
              returnRequested: det?.return_requested ?? false,
            },
            {
              departIso,
              depart: r.from_place
                ? point(r.from_place.lat, r.from_place.lng)
                : habituel,
              destination: r.to_place
                ? point(r.to_place.lat, r.to_place.lng)
                : null,
              places: r.seats,
              couvreRetour: false,
            },
          )
          if (m.pct < 75) continue
          candidates.push({
            needId: d.need_id,
            scheduledAt: d.scheduled_at,
            activite: d.activity_label,
            direction: d.direction,
            enfants: d.children_count,
            hub: d.hub_name,
            monTrajet: r.label,
            m,
          })
        }
      }
      if (etat.annule || candidates.length === 0) return
      candidates.sort((a, b) => b.m.pct - a.m.pct)

      // La même suggestion reste affichée dans sa fenêtre (jour ou
      // semaine) ; une nouvelle seulement quand la fréquence le permet.
      let cache: { needId: string } | null = null
      try {
        cache = JSON.parse(
          window.localStorage.getItem(CLE_SUGGESTION) ?? 'null',
        )
      } catch {
        cache = null
      }
      const meme = cache && candidates.find((c) => c.needId === cache.needId)
      if (
        meme &&
        !suggestionPermise(prompts.frequence, prompts.suggestionLe, new Date())
      ) {
        setS(meme)
        return
      }
      if (
        !suggestionPermise(prompts.frequence, prompts.suggestionLe, new Date())
      )
        return
      const choisie = candidates[0]
      try {
        window.localStorage.setItem(
          CLE_SUGGESTION,
          JSON.stringify({ needId: choisie.needId }),
        )
      } catch {
        // Rien : la suggestion s'affiche quand même.
      }
      await ecrirePrompts(userId, {
        suggestion_last_at: new Date().toISOString(),
      })
      setS(choisie)
    })()
    return () => {
      etat.annule = true
    }
  }, [userId, householdId])

  if (!s) return null

  async function pasCetteFois() {
    if (!s) return
    setS(null)
    await supabase
      .from('need_dismissals')
      .insert({ user_id: userId, need_id: s.needId })
  }

  return (
    <CarteVedette
      etiquette="Sur votre chemin cette semaine"
      teinteEtiquette="soleil"
    >
      <div className="flex items-start gap-3">
        <AnneauMacaron pct={s.m.pct} couleur={s.m.couleur} />
        <div className="min-w-0">
          <p className="font-bold text-gray-900">
            {dateComplete(s.scheduledAt)}
          </p>
          <p className="text-sm text-gray-700">
            {s.enfants} enfant{s.enfants > 1 ? 's' : ''} du cercle
            {s.hub ? ` ${s.hub}` : ''} · {s.activite ?? 'trajet'} ·{' '}
            {s.direction}
          </p>
          <p className="text-sm text-gray-600">
            Vous passez par là (« {s.monTrajet} »)
            {s.m.detourMin != null
              ? ` · détour environ +${s.m.detourMin} min`
              : ''}
          </p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <Link
          to="/aider"
          className="flex-1 btn-lagoon px-4 py-2.5 text-center text-sm font-semibold no-underline"
        >
          Voir
        </Link>
        <button
          type="button"
          onClick={() => void pasCetteFois()}
          className="flex-1 btn-ghost px-4 py-2.5 text-sm"
        >
          Pas cette fois
        </button>
      </div>
    </CarteVedette>
  )
}
