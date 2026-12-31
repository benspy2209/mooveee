// Retour du 30/12, C2 : petite carte en haut de la fiche trajet. Seulement
// le rendez-vous (orange) et le lieu de l'activité (vert foncé), reliés par
// les rues (ou en ligne droite si le moteur ne répond pas). Jamais le
// départ du conducteur ni son trajet complet (C6.1) : trip_carte (0079)
// ne renvoie que ces deux points publics. Tout est « environ » (C6.4).
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { tracer } from '@/lib/trace'
import { Carte } from '@/components/Carte'
import type { Trace } from '@/lib/trace'
import type { Epingle } from '@/components/Carte'

interface PointCarte {
  label: string
  lat: number
  lng: number
}

export interface DonneesCarteTrajet {
  direction: 'aller' | 'retour'
  scheduled_at: string
  rdv: PointCarte | null
  activite: PointCarte | null
}

function point(x: unknown): PointCarte | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Record<string, unknown>
  const lat = Number(o.lat)
  const lng = Number(o.lng)
  if (o.lat == null || o.lng == null) return null
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { label: typeof o.label === 'string' ? o.label : 'Lieu', lat, lng }
}

export async function chargerCarteTrajet(
  tripId: string,
): Promise<DonneesCarteTrajet | null> {
  const { data, error } = await supabase.rpc('trip_carte', { p_trip: tripId })
  if (error || !data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  return {
    direction: d.direction === 'retour' ? 'retour' : 'aller',
    scheduled_at: String(d.scheduled_at),
    rdv: point(d.rdv),
    activite: point(d.activite),
  }
}

/** Ordre du trajet : rendez-vous → activité à l'aller, l'inverse au retour. */
export function extremites(d: DonneesCarteTrajet) {
  if (!d.rdv || !d.activite) return null
  return d.direction === 'aller'
    ? { depart: d.rdv, arrivee: d.activite }
    : { depart: d.activite, arrivee: d.rdv }
}

const heure = (d: Date) =>
  d
    .toLocaleTimeString('fr-BE', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Brussels',
    })
    .replace(':', ' h ')

export function CarteTrajet({ tripId }: { tripId: string }) {
  const [donnees, setDonnees] = useState<DonneesCarteTrajet | null>(null)
  const [trace, setTrace] = useState<Trace | null>(null)

  useEffect(() => {
    const etat = { actif: true }
    const vivant = () => etat.actif
    void chargerCarteTrajet(tripId).then(async (d) => {
      if (!etat.actif || !d) return
      setDonnees(d)
      const ext = extremites(d)
      if (!ext) return
      const t = await tracer([ext.depart, ext.arrivee])
      if (vivant()) setTrace(t)
    })
    return () => {
      etat.actif = false
    }
  }, [tripId])

  if (!donnees || (!donnees.rdv && !donnees.activite)) return null

  const epingles: Epingle[] = []
  if (donnees.rdv)
    epingles.push({
      id: 'rdv',
      genre: 'rendezvous',
      libelle: `Rendez-vous : ${donnees.rdv.label}`,
      lat: donnees.rdv.lat,
      lng: donnees.rdv.lng,
    })
  if (donnees.activite)
    epingles.push({
      id: 'activite',
      genre: 'club',
      libelle: `Activité : ${donnees.activite.label}`,
      lat: donnees.activite.lat,
      lng: donnees.activite.lng,
    })

  const depart = new Date(donnees.scheduled_at)
  const arrivee = trace
    ? new Date(depart.getTime() + trace.minutes * 60_000)
    : null
  const ext = extremites(donnees)

  return (
    <section aria-label="Carte du trajet" className="space-y-2">
      <Carte
        epingles={epingles}
        traits={
          trace ? [{ id: 'trajet', coords: trace.coords, style: 'plein' }] : []
        }
        hauteur={200}
        titre="Carte du trajet : rendez-vous et activité"
      />
      {ext && trace && arrivee && (
        <p className="text-sm text-gray-700">
          {donnees.direction === 'aller' ? 'Rendez-vous' : 'Départ'}{' '}
          {heure(depart)} à {ext.depart.label} · arrivée vers {heure(arrivee)} à{' '}
          {ext.arrivee.label} · environ {Math.max(1, Math.round(trace.minutes))}{' '}
          min
          {trace.source === 'ligne' ? ' (estimation à vol d’oiseau)' : ''}
        </p>
      )}
    </section>
  )
}
