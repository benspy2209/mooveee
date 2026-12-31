// Lot 11 (étape 2) : calendrier du foyer en couleurs.
// - Réservations : quand un conducteur extérieur emmène un enfant du foyer
//   (place réservée), le calendrier le montre avec son prénom et le cercle.
//   Lecture par my_child_reservations (0059), jamais de select sur trips.
// - Grille horaire : deuxième vue, lundi à dimanche, une ligne par heure.
// - « Je conduis » : un adulte du foyer s'inscrit d'un appui. Attribution
//   humaine, par l'adulte lui-même (interdit 4 respecté).
import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { COULEUR_FEU, LIBELLE_FEU } from '@/lib/parcours'
import { BRUSSELS_TZ, sameCalendarDay, toBrusselsWallClock } from '@/lib/trips'
import { messageErreur } from '@/lib/erreurs'
import { PastilleEnfant } from '@/components/CouleurEnfant'
import type { Feu } from '@/lib/parcours'
import type { TeinteEnfant } from '@/lib/couleur-enfant'
import type { WallClock } from '@/lib/trips'

export interface Reservation {
  request_id: string
  trip_id: string
  child_id: string
  scheduled_at: string
  direction: 'aller' | 'retour'
  driver_first_name: string | null
  hub_name: string | null
  pickup_label: string | null
  dropoff_label: string | null
}

export function useReservations(debut: Date, fin: Date, cle: number) {
  const [liste, setListe] = useState<Array<Reservation>>([])
  const de = debut.toISOString()
  const a = fin.toISOString()
  useEffect(() => {
    let actif = true
    void supabase
      .rpc('my_child_reservations', { p_from: de, p_to: a })
      .then(({ data }) => {
        if (actif) setListe(data ?? [])
      })
    return () => {
      actif = false
    }
  }, [de, a, cle])
  return liste
}

export function bordFeu(feu: Feu): React.CSSProperties {
  return { borderLeftColor: COULEUR_FEU[feu].bord, borderLeftWidth: 6 }
}

function heure(iso: string) {
  return new Date(iso).toLocaleTimeString('fr-BE', {
    timeZone: BRUSSELS_TZ,
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function CarteReservation({
  r,
  prenomEnfant,
  teinteEnfant,
}: {
  r: Reservation
  prenomEnfant: string | null
  teinteEnfant?: TeinteEnfant
}) {
  return (
    <Link
      to="/trajet/$id"
      params={{ id: r.trip_id }}
      className="flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] px-4 py-3.5 text-left"
      style={bordFeu('vert')}
    >
      {teinteEnfant && (
        <PastilleEnfant
          initiale={(prenomEnfant ?? '·').charAt(0).toUpperCase()}
          teinte={teinteEnfant}
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-bold leading-snug text-[var(--forest)]">
          {prenomEnfant ?? 'Enfant'}, {r.direction}
        </p>
        <p className="mt-0.5 text-sm tabular-nums text-gray-700">
          {heure(r.scheduled_at)} · {r.driver_first_name ?? 'Un parent'} conduit
          {r.hub_name ? ` · cercle ${r.hub_name}` : ''}
        </p>
        {(r.pickup_label || r.dropoff_label) && (
          <p className="mt-0.5 truncate text-xs text-gray-500">
            {r.pickup_label ?? 'Départ'} → {r.dropoff_label ?? 'Arrivée'}
          </p>
        )}
        <span
          className="mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold"
          style={{
            background: COULEUR_FEU.vert.fond,
            color: COULEUR_FEU.vert.texte,
          }}
        >
          Place réservée
        </span>
      </div>
    </Link>
  )
}

// Topo du 28/12, point 4 : légende repliée derrière un « ? », et un picto
// en plus de la couleur pour les vacances (☀) et le passé (✓).
const PICTO_FEU: Partial<Record<keyof typeof LIBELLE_FEU, string>> = {
  vacances: '☀',
  gris: '✓',
}

export function LegendeFeux() {
  return (
    <details className="text-xs text-gray-600">
      <summary
        aria-label="Que veulent dire les couleurs ?"
        className="inline-flex h-7 w-7 cursor-pointer list-none items-center justify-center rounded-full bg-[var(--menthe)] text-sm font-bold text-[var(--forest)]"
      >
        ?
      </summary>
      <ul className="mt-2 flex flex-wrap gap-3">
        {(Object.keys(LIBELLE_FEU) as Array<keyof typeof LIBELLE_FEU>).map(
          (f) => (
            <li key={f} className="flex items-center gap-1">
              <span
                aria-hidden
                className="flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px] leading-none text-white"
                style={{ background: COULEUR_FEU[f].bord }}
              >
                {PICTO_FEU[f] ?? ''}
              </span>
              {LIBELLE_FEU[f]}
            </li>
          ),
        )}
      </ul>
    </details>
  )
}

export function BoutonJeConduis({
  tripId,
  userId,
  onFait,
}: {
  tripId: string
  userId: string
  onFait: () => void
}) {
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  async function inscrire() {
    setOccupe(true)
    setErreur(null)
    const { error } = await supabase
      .from('trips')
      .update({
        driver_id: userId,
        status: 'couvert',
        updated_at: new Date().toISOString(),
      })
      .eq('id', tripId)
      .is('driver_id', null)
    setOccupe(false)
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    onFait()
  }
  return (
    <div className="mt-1.5">
      <button
        type="button"
        disabled={occupe}
        onClick={() => void inscrire()}
        className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
      >
        {occupe ? 'Un instant…' : 'Je conduis'}
      </button>
      {erreur && (
        <p role="alert" className="mt-1 text-xs text-red-700">
          {erreur}
        </p>
      )}
    </div>
  )
}

export interface CaseGrille {
  id: string
  scheduled_at: string
  titre: string
  feu: Feu
  /** Couleur de l'enfant (lib/couleur-enfant) : un point avant le titre. */
  enfant?: TeinteEnfant
  /** Retour du 30/12 (E2) : mes trajets réguliers en bleu pointillé, une
   *  demande d'un cercle sur mon chemin en rouge pointillé. */
  genre?: 'trajet' | 'regulier' | 'demande'
}

const STYLE_GENRE = {
  regulier: {
    border: '2px dashed #4a7fc1',
    background: '#eaf1fb',
    color: '#244b7a',
  },
  demande: {
    border: '2px dashed #d9573a',
    background: '#fff6f3',
    color: '#a23a22',
  },
} as const

function styleCase(c: CaseGrille): React.CSSProperties {
  if (c.genre === 'regulier' || c.genre === 'demande')
    return STYLE_GENRE[c.genre]
  return {
    borderLeft: `4px solid ${COULEUR_FEU[c.feu].bord}`,
    background: COULEUR_FEU[c.feu].fond,
    color: COULEUR_FEU[c.feu].texte,
  }
}

function BoutonCase({
  c,
  w,
  onOuvrir,
}: {
  c: CaseGrille
  w: WallClock
  onOuvrir: (id: string) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onOuvrir(c.id)}
      className="mb-1 block w-full rounded-lg px-1.5 py-1 text-left leading-tight"
      style={styleCase(c)}
    >
      {c.enfant && (
        <span
          aria-hidden
          className="mr-1 inline-block h-2 w-2 rounded-full align-middle"
          style={{ background: c.enfant.fort }}
        />
      )}
      <span className="tabular-nums">
        {String(w.hh).padStart(2, '0')}:{String(w.mm).padStart(2, '0')}
      </span>{' '}
      {c.titre}
    </button>
  )
}

const JOURS_COURTS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

export function GrilleHoraire({
  jours,
  cases,
  onOuvrir,
}: {
  jours: Array<WallClock>
  cases: Array<CaseGrille>
  onOuvrir: (id: string) => void
}) {
  const placees = cases.map((c) => ({
    ...c,
    w: toBrusselsWallClock(new Date(c.scheduled_at)),
  }))
  const heures = Array.from(new Set(placees.map((c) => c.w.hh))).sort(
    (a, b) => a - b,
  )
  if (heures.length === 0) {
    return <p className="text-sm text-gray-600">Aucun trajet cette semaine.</p>
  }
  const JOURS_LONGS = [
    'Lundi',
    'Mardi',
    'Mercredi',
    'Jeudi',
    'Vendredi',
    'Samedi',
    'Dimanche',
  ]
  return (
    <>
      {/* Retour du 30/12 (B1) : sur téléphone, une ligne par jour, plus de
          défilement horizontal. La grille par heure reste sur grand écran. */}
      <div className="space-y-2 md:hidden">
        {jours.map((j, i) => {
          const duJour = placees
            .filter((c) => sameCalendarDay(c.w, j))
            .sort((a, b) => a.w.hh * 60 + a.w.mm - (b.w.hh * 60 + b.w.mm))
          return (
            <div
              key={i}
              className="flex gap-2 rounded-xl border border-[var(--bordure)] bg-[var(--carte)] p-2 text-xs"
            >
              <p className="w-20 shrink-0 pt-1 font-semibold text-[var(--forest)]">
                {JOURS_LONGS[i] ?? ''} {j.d}
              </p>
              <div className="min-w-0 flex-1">
                {duJour.length === 0 ? (
                  <p className="pt-1 text-gray-400">—</p>
                ) : (
                  duJour.map((c) => (
                    <BoutonCase
                      key={`${c.genre ?? 'trajet'}-${c.id}`}
                      c={c}
                      w={c.w}
                      onOuvrir={onOuvrir}
                    />
                  ))
                )}
              </div>
            </div>
          )
        })}
      </div>
      <div className="hidden md:block">
        <table className="w-full table-fixed border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th className="w-12" />
              {jours.map((j, i) => (
                <th
                  key={i}
                  scope="col"
                  className="font-semibold text-[var(--forest)]"
                >
                  {JOURS_COURTS[i] ?? ''} {j.d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {heures.map((h) => (
              <tr key={h}>
                <th
                  scope="row"
                  className="align-top text-right font-medium tabular-nums text-gray-500"
                >
                  {String(h).padStart(2, '0')}h
                </th>
                {jours.map((j, i) => (
                  <td key={i} className="align-top">
                    {placees
                      .filter((c) => c.w.hh === h && sameCalendarDay(c.w, j))
                      .map((c) => (
                        <BoutonCase
                          key={`${c.genre ?? 'trajet'}-${c.id}`}
                          c={c}
                          w={c.w}
                          onOuvrir={onOuvrir}
                        />
                      ))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

// Lot 12 (étape 2) : demande d'abord au foyer, puis aux cercles. Rien ne
// part aux cercles sans que le parent publie lui-même le trajet.
export interface DemandeFoyer {
  trip_id: string
  deadline: string
  expired_at: string | null
}

export function useDemandesFoyer(tripIds: Array<string>, cle: number) {
  const [map, setMap] = useState<Map<string, DemandeFoyer>>(new Map())
  const ids = tripIds.join(',')
  useEffect(() => {
    let actif = true
    const liste = ids ? ids.split(',') : []
    if (liste.length === 0) {
      setMap(new Map())
      return
    }
    void supabase
      .from('trip_household_asks')
      .select('trip_id, deadline, expired_at')
      .eq('stage', 'foyer')
      .in('trip_id', liste)
      .then(({ data }) => {
        if (actif) setMap(new Map((data ?? []).map((d) => [d.trip_id, d])))
      })
    return () => {
      actif = false
    }
  }, [ids, cle])
  return map
}

export function DemandeAuFoyer({
  tripId,
  demande,
  autresAdultes,
  onDemande,
  onOuvrirCercles,
}: {
  tripId: string
  demande: DemandeFoyer | undefined
  autresAdultes: boolean
  onDemande: () => void
  onOuvrirCercles: () => void
}) {
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  async function demander() {
    setOccupe(true)
    setErreur(null)
    const { error } = await supabase.rpc('ask_household', { p_trip: tripId })
    setOccupe(false)
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    onDemande()
  }
  if (!autresAdultes) return null
  const echue = demande?.expired_at != null
  return (
    <div className="mt-1.5 space-y-1.5">
      {!demande && (
        <button
          type="button"
          disabled={occupe}
          onClick={() => void demander()}
          className="btn-ghost px-3.5 py-1.5 text-sm font-semibold"
        >
          {occupe ? 'Un instant…' : 'Demander au foyer'}
        </button>
      )}
      {demande && !echue && (
        <div className="rounded-xl bg-[#fdf1d6] p-2.5 text-sm text-[#8a5a12]">
          <p>
            Demandé aux adultes du foyer. Réponse attendue avant{' '}
            {new Date(demande.deadline).toLocaleString('fr-BE', {
              timeZone: BRUSSELS_TZ,
              weekday: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}
            .
          </p>
          <button
            type="button"
            onClick={onOuvrirCercles}
            className="mt-1 font-semibold underline"
          >
            Demander tout de suite aux cercles
          </button>
        </div>
      )}
      {demande && echue && (
        <div className="rounded-xl bg-[#fde3dc] p-2.5 text-sm text-[#a23a22]">
          <p className="font-semibold">C’est sûr que personne ne peut ?</p>
          <p>Personne du foyer ne s’est proposé.</p>
          <button
            type="button"
            onClick={onOuvrirCercles}
            className="mt-1 btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
          >
            Demander aux cercles
          </button>
        </div>
      )}
      {erreur && (
        <p role="alert" className="text-xs text-red-700">
          {erreur}
        </p>
      )}
    </div>
  )
}
