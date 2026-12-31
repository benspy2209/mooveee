// Retour du 30/12, C5 : la journée du foyer sur la carte. Un trait par
// trajet d'enfant, à la couleur de l'enfant (lib/couleur-enfant), du
// rendez-vous au lieu de l'activité ; mes trajets réguliers en pointillé
// bleu, visibles par moi seul (lus sur regular_trips, RLS du foyer).
// Toucher une épingle ou une ligne ouvre la fiche du trajet (G6).
// Seulement des points publics : trip_carte (0079) et l'annuaire.
import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { tracer } from '@/lib/trace'
import { Carte } from '@/components/Carte'
import { chargerCarteTrajet, extremites } from '@/components/CarteTrajet'
import type { Epingle, Trait } from '@/components/Carte'

export interface TrajetDuJour {
  id: string
  /** Lien vers la fiche : le trajet couvrant si un autre foyer conduit. */
  ficheId: string
  titre: string
  heure: string
  conducteur: string
  couleur?: string
}

interface Ligne {
  t: TrajetDuJour
  epingles: Array<Epingle>
  trait: Trait | null
}

interface Regulier {
  id: string
  label: string
  coords: Array<[number, number]>
  debut: Epingle
}

function nombre(x: unknown): number | null {
  const n = Number(x)
  return x != null && Number.isFinite(n) ? n : null
}

export function CarteJour({
  trajets,
  householdId,
  isoJour,
}: {
  trajets: Array<TrajetDuJour>
  householdId: string | null
  /** 1 = lundi … 7 = dimanche, pour les trajets réguliers. */
  isoJour: number
}) {
  const [lignes, setLignes] = useState<Array<Ligne>>([])
  const [reguliers, setReguliers] = useState<Array<Regulier>>([])
  const [pret, setPret] = useState(false)
  const [centre, setCentre] = useState<string | null>(null)
  const cle = trajets.map((t) => t.id).join(',')

  useEffect(() => {
    const etat = { actif: true }
    setPret(false)
    void (async () => {
      const res: Array<Ligne> = []
      for (const t of trajets) {
        const d = await chargerCarteTrajet(t.ficheId)
        if (!d) continue
        const epingles: Array<Epingle> = []
        if (d.rdv)
          epingles.push({
            id: `rdv:${t.id}`,
            genre: 'rendezvous',
            libelle: `${t.heure} · ${t.titre} · rendez-vous ${d.rdv.label}`,
            lat: d.rdv.lat,
            lng: d.rdv.lng,
          })
        if (d.activite)
          epingles.push({
            id: `act:${t.id}`,
            genre: 'club',
            libelle: `${t.titre} · ${d.activite.label}`,
            lat: d.activite.lat,
            lng: d.activite.lng,
          })
        const ext = extremites(d)
        const tr = ext ? await tracer([ext.depart, ext.arrivee]) : null
        res.push({
          t,
          epingles,
          trait: tr
            ? {
                id: `trait:${t.id}`,
                coords: tr.coords,
                style: 'plein',
                couleur: t.couleur,
              }
            : null,
        })
      }
      if (etat.actif) {
        setLignes(res)
        setPret(true)
      }
    })()
    return () => {
      etat.actif = false
    }
    // cle résume la liste des trajets du jour.
  }, [cle])

  useEffect(() => {
    const etat = { actif: true }
    if (!householdId) return
    void (async () => {
      const [{ data: regs }, { data: foyer }] = await Promise.all([
        supabase
          .from('regular_trips')
          .select(
            'id, label, weekdays, from_place:from_place_id (label, lat, lng), to_place:to_place_id (label, lat, lng)',
          )
          .eq('household_id', householdId),
        supabase
          .from('households')
          .select('usual_place:usual_place_id (label, lat, lng)')
          .eq('id', householdId)
          .maybeSingle(),
      ])
      const res: Array<Regulier> = []
      for (const r of regs ?? []) {
        if (!r.weekdays.includes(isoJour)) continue
        const de = r.from_place ?? foyer?.usual_place ?? null
        const vers = r.to_place
        const a = de ? [nombre(de.lat), nombre(de.lng)] : [null, null]
        const b = vers ? [nombre(vers.lat), nombre(vers.lng)] : [null, null]
        if (a[0] == null || a[1] == null || b[0] == null || b[1] == null)
          continue
        const tr = await tracer([
          { lat: a[0], lng: a[1] },
          { lat: b[0], lng: b[1] },
        ])
        res.push({
          id: r.id,
          label: r.label,
          coords: tr.coords,
          debut: {
            id: `reg:${r.id}`,
            genre: 'regulier',
            libelle: `Mon trajet : ${r.label}`,
            lat: a[0],
            lng: a[1],
          },
        })
      }
      if (etat.actif) setReguliers(res)
    })()
    return () => {
      etat.actif = false
    }
  }, [householdId, isoJour])

  if (!pret) return <p className="text-sm text-gray-500">Chargement…</p>
  if (trajets.length === 0 && reguliers.length === 0)
    return <p className="text-sm text-gray-600">Aucun trajet ce jour-là.</p>

  const epingles = [
    ...lignes.flatMap((l) => l.epingles),
    ...reguliers.map((r) => r.debut),
  ]
  const traits: Array<Trait> = [
    ...lignes.flatMap((l) => (l.trait ? [l.trait] : [])),
    ...reguliers.map((r): Trait => ({
      id: `reg:${r.id}`,
      coords: r.coords,
      style: 'pointille-bleu',
    })),
  ]

  return (
    <div className="space-y-3">
      {epingles.length > 0 ? (
        <Carte
          epingles={epingles}
          traits={traits}
          hauteur={320}
          centrerSur={centre}
          onEpingle={(id) => {
            const [genre, tripId] = id.split(':')
            if (genre === 'reg') {
              window.location.assign('/foyer#mes-trajets')
              return
            }
            const l = lignes.find((x) => x.t.id === tripId)
            if (l) window.location.assign(`/trajet/${l.t.ficheId}`)
          }}
          titre="Les trajets du jour sur la carte"
        />
      ) : (
        <p className="text-sm text-gray-600">
          Aucun lieu de ces trajets n’a de position sur la carte.
        </p>
      )}
      <ul className="space-y-2">
        {lignes.map((l) => (
          <li
            key={l.t.id}
            className="flex items-center gap-3 rounded-2xl bg-[var(--carte)] p-3 text-sm"
          >
            <span
              aria-hidden
              className="h-3 w-3 shrink-0 rounded-full"
              style={{ background: l.t.couleur ?? '#2d9e5a' }}
            />
            <button
              type="button"
              onClick={() => setCentre(l.epingles[0]?.id ?? null)}
              className="min-w-0 flex-1 text-left"
            >
              <span className="font-bold text-[var(--forest)]">
                {l.t.heure} · {l.t.titre}
              </span>
              <span className="block text-gray-600">{l.t.conducteur}</span>
            </button>
            <Link
              to="/trajet/$id"
              params={{ id: l.t.ficheId }}
              className="text-sm font-semibold text-[var(--forest)] underline"
            >
              Fiche
            </Link>
          </li>
        ))}
        {reguliers.map((r) => (
          <li
            key={r.id}
            className="flex items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-[#2f6fd6] p-3 text-sm text-gray-700"
          >
            Mon trajet : {r.label}{' '}
            <span className="text-xs text-gray-500">
              (visible par vous seul)
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
