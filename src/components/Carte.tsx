// Lot C (retour du 30/12) : carte générique Mooveee. MapLibre est chargé à
// la demande (import dynamique) : aucun poids ajouté aux écrans qui
// n'affichent pas de carte.
// Règles : seulement des points PUBLICS (jamais un domicile), aucune
// géolocalisation automatique, chaque épingle a un libellé lisible par un
// lecteur d'écran. La carte sert à vérifier, pas à guider (G6).
import { useEffect, useRef, useState } from 'react'
import type { Map as MapLibre, Marker } from 'maplibre-gl'
import type * as MapLibreModule from 'maplibre-gl'
import { COULEURS_CARTE, styleMooveee } from '@/lib/carte-style'

export type GenreEpingle = keyof typeof COULEURS_CARTE

export interface Epingle {
  id: string
  lat: number
  lng: number
  genre: GenreEpingle
  /** Libellé accessible et info-bulle (« Parking du TC Waterloo »). */
  libelle: string
  /** Numéro affiché dans l'épingle (points du cercle numérotés). */
  numero?: number
}

export type StyleTrait = 'plein' | 'pointille-gris' | 'pointille-bleu'

export interface Trait {
  id: string
  /** Suite de points [lng, lat] (ordre GeoJSON). */
  coords: Array<[number, number]>
  style: StyleTrait
  /** Couleur du trait plein (défaut : vert « moi »). */
  couleur?: string
}

export interface CarteProps {
  epingles: Epingle[]
  traits?: Trait[]
  onEpingle?: (id: string) => void
  /** Hauteur en pixels (défaut 260). */
  hauteur?: number
  /** Bouton « Agrandir » (plein écran). Défaut : true. */
  agrandir?: boolean
  /** Centrer sur cette épingle (ligne de liste touchée, G6). */
  centrerSur?: string | null
  sombre?: boolean
  /** Libellé de la carte pour les lecteurs d'écran. */
  titre?: string
  className?: string
}

const BELGIQUE: [number, number] = [4.4, 50.75]

function elementEpingle(e: Epingle, onClick?: (id: string) => void) {
  const b = document.createElement('button')
  b.type = 'button'
  b.setAttribute('aria-label', e.libelle)
  b.title = e.libelle
  const couleur = COULEURS_CARTE[e.genre]
  Object.assign(b.style, {
    width: e.numero != null ? '26px' : '20px',
    height: e.numero != null ? '26px' : '20px',
    borderRadius: '50% 50% 50% 0',
    transform: 'rotate(-45deg)',
    background: couleur,
    border: '2px solid #fff',
    boxShadow: '0 1px 4px rgba(0,0,0,.35)',
    cursor: onClick ? 'pointer' : 'default',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '0',
  })
  if (e.numero != null) {
    const n = document.createElement('span')
    n.textContent = String(e.numero)
    Object.assign(n.style, {
      transform: 'rotate(45deg)',
      color: '#fff',
      font: '700 12px system-ui, sans-serif',
    })
    b.appendChild(n)
  }
  if (onClick) b.addEventListener('click', () => onClick(e.id))
  return b
}

function peinture(t: Trait): Record<string, unknown> {
  if (t.style === 'pointille-gris')
    return {
      'line-color': '#8a9690',
      'line-width': 4,
      'line-dasharray': [1.5, 1.5],
    }
  if (t.style === 'pointille-bleu')
    return {
      'line-color': COULEURS_CARTE.regulier,
      'line-width': 4,
      'line-dasharray': [1.5, 1.5],
    }
  return { 'line-color': t.couleur ?? COULEURS_CARTE.moi, 'line-width': 5 }
}

function CarteInterne({
  epingles,
  traits = [],
  onEpingle,
  hauteur,
  centrerSur,
  sombre,
  titre,
  pleinEcran,
}: CarteProps & { pleinEcran: boolean }) {
  const conteneur = useRef<HTMLDivElement>(null)
  const carte = useRef<MapLibre | null>(null)
  const marqueurs = useRef<Marker[]>([])
  const [pret, setPret] = useState(false)
  const [erreur, setErreur] = useState(false)
  const lib = useRef<typeof MapLibreModule | null>(null)

  useEffect(() => {
    const etat = { annule: false }
    void (async () => {
      try {
        const [m, worker] = await Promise.all([
          import('maplibre-gl'),
          import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'),
          import('maplibre-gl/dist/maplibre-gl.css'),
        ])
        if (etat.annule || !conteneur.current) return
        // Le pré-empaquetage de Vite casse l'URL relative du worker :
        // on la donne explicitement (fichier copié tel quel au build).
        if (m.getWorkerUrl() !== worker.default) m.setWorkerUrl(worker.default)
        lib.current = m
        const c = new m.Map({
          container: conteneur.current,
          style: styleMooveee(sombre),
          center: BELGIQUE,
          zoom: 8,
          attributionControl: { compact: true },
          cooperativeGestures: !pleinEcran,
        })
        c.addControl(
          new m.NavigationControl({ showCompass: false }),
          'top-right',
        )
        c.on('load', () => {
          if (!etat.annule) setPret(true)
        })
        carte.current = c
      } catch {
        if (!etat.annule) setErreur(true)
      }
    })()
    return () => {
      etat.annule = true
      carte.current?.remove()
      carte.current = null
    }
  }, [sombre, pleinEcran])

  // Épingles et traits.
  useEffect(() => {
    const c = carte.current
    const m = lib.current
    if (!pret || !c || !m) return
    marqueurs.current.forEach((x) => x.remove())
    marqueurs.current = epingles.map((e) =>
      new m.Marker({ element: elementEpingle(e, onEpingle), anchor: 'bottom' })
        .setLngLat([e.lng, e.lat])
        .addTo(c),
    )
    for (const couche of c.getStyle().layers) {
      if (couche.id.startsWith('trait-')) c.removeLayer(couche.id)
    }
    for (const id of Object.keys(c.getStyle().sources)) {
      if (id.startsWith('trait-')) c.removeSource(id)
    }
    for (const t of traits) {
      if (t.coords.length < 2) continue
      c.addSource(`trait-${t.id}`, {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: t.coords },
        },
      })
      c.addLayer({
        id: `trait-${t.id}`,
        type: 'line',
        source: `trait-${t.id}`,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: peinture(t) as never,
      })
    }
    const points: Array<[number, number]> = [
      ...epingles.map((e): [number, number] => [e.lng, e.lat]),
      ...traits.flatMap((t) => t.coords),
    ]
    if (points.length === 1) {
      c.jumpTo({ center: points[0], zoom: 15 })
    } else if (points.length > 1) {
      const b = new m.LngLatBounds(points[0], points[0])
      points.forEach((p) => b.extend(p))
      c.fitBounds(b, { padding: 40, maxZoom: 16, duration: 0 })
    }
  }, [pret, epingles, traits, onEpingle])

  useEffect(() => {
    const c = carte.current
    if (!pret || !c || !centrerSur) return
    const e = epingles.find((x) => x.id === centrerSur)
    if (e) c.easeTo({ center: [e.lng, e.lat], zoom: Math.max(c.getZoom(), 15) })
  }, [pret, centrerSur, epingles])

  if (erreur)
    return (
      <p className="rounded-xl border border-[var(--line)] p-4 text-sm text-[var(--sea-ink-soft)]">
        La carte ne s'affiche pas pour le moment. La liste reste disponible.
      </p>
    )

  return (
    <div
      ref={conteneur}
      role="region"
      aria-label={titre ?? 'Carte'}
      style={{ height: pleinEcran ? '100%' : (hauteur ?? 260), width: '100%' }}
      className="overflow-hidden rounded-xl bg-[var(--sand)]"
    />
  )
}

export function Carte(props: CarteProps) {
  const [plein, setPlein] = useState(false)
  const agrandir = props.agrandir ?? true

  useEffect(() => {
    if (!plein) return
    const echap = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlein(false)
    }
    window.addEventListener('keydown', echap)
    return () => window.removeEventListener('keydown', echap)
  }, [plein])

  return (
    <div className={props.className}>
      <div className="relative">
        <CarteInterne {...props} pleinEcran={false} />
        {agrandir && (
          <button
            type="button"
            onClick={() => setPlein(true)}
            className="absolute bottom-2 left-2 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[var(--sea-ink)] shadow"
          >
            Agrandir
          </button>
        )}
      </div>
      {plein && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={props.titre ?? 'Carte'}
          className="fixed inset-0 z-50 flex flex-col bg-[var(--sand)]"
        >
          <div className="flex items-center justify-between p-3">
            <span className="font-semibold text-[var(--sea-ink)]">
              {props.titre ?? 'Carte'}
            </span>
            <button
              type="button"
              onClick={() => setPlein(false)}
              className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-[var(--sea-ink)] shadow"
            >
              Fermer
            </button>
          </div>
          <div className="flex-1">
            <CarteInterne {...props} pleinEcran />
          </div>
        </div>
      )}
    </div>
  )
}
