// Retour du 30/12, C3 : la carte d'un cercle. Le club (vert foncé) et les
// points de rendez-vous numérotés (orange), avec la liste dessous : nom du
// point, « point de retour validé par le club » ou « point habituel de N
// familles ». Jamais de nom de famille ni de rue : hub_carte (0079) ne
// renvoie qu'un nombre, et seulement à partir de 2 familles.
// G6 : toucher une ligne centre la carte sur le point ; toucher une
// épingle met la ligne en avant.
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Carte } from '@/components/Carte'
import type { Epingle } from '@/components/Carte'

interface PointCercle {
  id: string
  label: string
  lat: number
  lng: number
  is_default?: boolean
  familles?: number | null
  habituel?: boolean
}

interface DonneesCercle {
  club: { label: string; lat: number; lng: number } | null
  points: Array<PointCercle>
}

function nombre(x: unknown): number | null {
  const n = Number(x)
  return x != null && Number.isFinite(n) ? n : null
}

function lirePoints(x: unknown, habituel: boolean): Array<PointCercle> {
  if (!Array.isArray(x)) return []
  return x.flatMap((o: Record<string, unknown>) => {
    const lat = nombre(o.lat)
    const lng = nombre(o.lng)
    if (lat == null || lng == null) return []
    return [
      {
        id: String(o.id),
        label: String(o.label ?? 'Point'),
        lat,
        lng,
        is_default: o.is_default === true,
        familles: nombre(o.familles),
        habituel,
      },
    ]
  })
}

export function CarteCercle({ hubId }: { hubId: string }) {
  const [donnees, setDonnees] = useState<DonneesCercle | null>(null)
  const [erreur, setErreur] = useState(false)
  const [centre, setCentre] = useState<string | null>(null)

  useEffect(() => {
    const etat = { actif: true }
    void supabase.rpc('hub_carte', { p_hub: hubId }).then(({ data, error }) => {
      if (!etat.actif) return
      if (error || !data || typeof data !== 'object') {
        setErreur(true)
        return
      }
      const d = data as Record<string, unknown>
      const c = d.club as Record<string, unknown> | null
      const clat = c ? nombre(c.lat) : null
      const clng = c ? nombre(c.lng) : null
      setDonnees({
        club:
          c && clat != null && clng != null
            ? { label: String(c.label ?? 'Club'), lat: clat, lng: clng }
            : null,
        points: [
          ...lirePoints(d.points, false),
          ...lirePoints(d.habituels, true),
        ],
      })
    })
    return () => {
      etat.actif = false
    }
  }, [hubId])

  if (erreur)
    return (
      <p className="text-sm text-gray-600">
        La carte du cercle n’est pas disponible pour le moment.
      </p>
    )
  if (!donnees) return <p className="text-sm text-gray-500">Chargement…</p>

  const epingles: Array<Epingle> = []
  if (donnees.club)
    epingles.push({
      id: 'club',
      genre: 'club',
      libelle: donnees.club.label,
      lat: donnees.club.lat,
      lng: donnees.club.lng,
    })
  donnees.points.forEach((p, i) =>
    epingles.push({
      id: p.id,
      genre: 'rendezvous',
      libelle: `${i + 1}. ${p.label}`,
      numero: i + 1,
      lat: p.lat,
      lng: p.lng,
    }),
  )

  const precision = (p: PointCercle) => {
    if (p.habituel) return `point habituel de ${p.familles} familles`
    const base = p.is_default
      ? 'point validé par le responsable du cercle (par défaut)'
      : 'point validé par le responsable du cercle'
    return p.familles
      ? `${base} · point habituel de ${p.familles} familles`
      : base
  }

  return (
    <div className="space-y-3">
      {epingles.length > 0 ? (
        <Carte
          epingles={epingles}
          hauteur={300}
          centrerSur={centre}
          onEpingle={setCentre}
          titre="Carte du cercle : club et points de rendez-vous"
        />
      ) : (
        <p className="text-sm text-gray-600">
          Aucun lieu de ce cercle n’a encore de position sur la carte.
        </p>
      )}
      {donnees.club && (
        <button
          type="button"
          onClick={() => setCentre('club')}
          className="block w-full rounded-2xl bg-[var(--carte)] p-3 text-left text-sm"
        >
          <span className="font-bold text-[var(--forest)]">
            {donnees.club.label}
          </span>
          <span className="block text-gray-600">lieu de l’activité</span>
        </button>
      )}
      <ol className="space-y-2">
        {donnees.points.map((p, i) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => setCentre(p.id)}
              aria-current={centre === p.id ? 'true' : undefined}
              className={`flex w-full items-start gap-3 rounded-2xl p-3 text-left text-sm ${
                centre === p.id
                  ? 'bg-[#fdf3e1] ring-2 ring-[#f08a24]'
                  : 'bg-[var(--carte)]'
              }`}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f08a24] text-xs font-bold text-white">
                {i + 1}
              </span>
              <span>
                <span className="font-bold text-[var(--forest)]">
                  {p.label}
                </span>
                <span className="block text-gray-600">{precision(p)}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <p className="text-xs text-gray-500">
        Le nombre de familles par point n’apparaît qu’à partir de deux, jamais
        leurs noms ni leurs rues.
      </p>
    </div>
  )
}
