// Retour du 30/12 (C4) : « Mon point habituel ». Le parent choisit un lieu
// public de l'annuaire (arrêt de bus, place, école) : c'est le rendez-vous
// proposé pour les allers. Seul le lieu choisi est enregistré
// (households.usual_place_id, 0075), jamais l'adresse du domicile. Une
// autre famille ne le voit qu'après l'acceptation d'un trajet (RPC de
// fiche, jamais par policy). La carte viendra s'ajouter au même endroit.
import { useEffect, useState } from 'react'
import { MapPin } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PlaceField } from '@/components/PlaceField'
import { centreDeRecherche, CENTRE_BELGIQUE } from '@/lib/places'
import { distanceKm } from '@/lib/zone'
import { messageErreur } from '@/lib/erreurs'
import { Carte } from '@/components/Carte'
import type { Epingle } from '@/components/Carte'
import type { PlaceValue } from '@/components/PlaceField'
import type { Point } from '@/lib/zone'

interface Lieu {
  id: string
  label: string
  lat: number | null
  lng: number | null
}

export function formaterDistance(km: number): string {
  if (km < 1) return `${Math.round((km * 1000) / 50) * 50} m`
  return `${(Math.round(km * 10) / 10).toString().replace('.', ',')} km`
}

export function PointHabituel({ householdId }: { householdId: string }) {
  const [lieu, setLieu] = useState<Lieu | null>(null)
  const [centre, setCentre] = useState<Point | null>(null)
  const [edition, setEdition] = useState(false)
  const [choix, setChoix] = useState<PlaceValue>({ placeId: null, label: '' })
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [cle, setCle] = useState(0)
  // C4 : lieux publics de l'annuaire autour de la zone approximative du
  // foyer (jamais l'adresse, jamais d'épingle sur la zone elle-même).
  const [proches, setProches] = useState<Array<Lieu & { km: number }>>([])

  useEffect(() => {
    const etat = { actif: true }
    void (async () => {
      const { data } = await supabase
        .from('households')
        .select('usual_place_id, places:usual_place_id (id, label, lat, lng)')
        .eq('id', householdId)
        .maybeSingle()
      const c = await centreDeRecherche(householdId)
      if (!etat.actif) return
      const p = data?.places
      setLieu(
        p
          ? {
              id: p.id,
              label: p.label,
              lat: p.lat == null ? null : Number(p.lat),
              lng: p.lng == null ? null : Number(p.lng),
            }
          : null,
      )
      // Le centre par défaut (milieu de la Belgique) ne dit rien : pas de
      // distance affichée dans ce cas.
      const zone =
        c.lat === CENTRE_BELGIQUE.lat && c.lng === CENTRE_BELGIQUE.lng
          ? null
          : c
      setCentre(zone)
      if (zone) {
        const d = 0.02 // ≈ 2 km en latitude
        const { data: autour } = await supabase
          .from('places')
          .select('id, label, lat, lng')
          .eq('visibility', 'public')
          .gte('lat', zone.lat - d)
          .lte('lat', zone.lat + d)
          .gte('lng', zone.lng - d * 1.6)
          .lte('lng', zone.lng + d * 1.6)
          .limit(60)
        setProches(
          (autour ?? [])
            .filter((x) => x.lat != null && x.lng != null)
            .map((x) => {
              const lat = Number(x.lat)
              const lng = Number(x.lng)
              return {
                id: x.id,
                label: x.label,
                lat,
                lng,
                km: distanceKm(zone, { lat, lng }),
              }
            })
            .sort((a, b) => a.km - b.km)
            .slice(0, 12),
        )
      }
    })()
    return () => {
      etat.actif = false
    }
  }, [householdId, cle])

  async function enregistrer(placeId: string | null) {
    setOccupe(true)
    setErreur(null)
    const { error } = await supabase
      .from('households')
      .update({ usual_place_id: placeId })
      .eq('id', householdId)
    setOccupe(false)
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setEdition(false)
    setChoix({ placeId: null, label: '' })
    setCle((k) => k + 1)
  }

  const distance =
    lieu && centre && lieu.lat != null && lieu.lng != null
      ? formaterDistance(distanceKm(centre, { lat: lieu.lat, lng: lieu.lng }))
      : null

  return (
    <section
      aria-labelledby="point-habituel-titre"
      className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4"
    >
      <h2
        id="point-habituel-titre"
        className="flex items-center gap-2 font-bold text-[var(--forest)]"
      >
        <MapPin aria-hidden className="h-4 w-4" />
        Mon point habituel
      </h2>
      <p className="mt-1 text-sm text-gray-600">
        Un lieu public près de chez vous (arrêt de bus, place, école) : c’est le
        rendez-vous proposé pour les allers. Quand vous demandez un trajet, les
        parents du cercle voient le nom de ce lieu public, jamais votre adresse.
        Vous pouvez choisir un autre point à chaque demande.
      </p>

      {/* C4 : choisir sur la carte. « Déplacer l'épingle » = toucher un
          autre lieu public ; aucune coordonnée libre n'est enregistrée. */}
      {(proches.length > 0 || lieu?.lat != null) && (!lieu || edition) && (
        <div className="mt-3 space-y-2">
          <Carte
            epingles={[
              ...proches.map((x): Epingle => ({
                id: x.id,
                genre: x.id === choix.placeId ? 'moi' : 'rendezvous',
                libelle: `${x.label} · ${formaterDistance(x.km)}`,
                lat: x.lat ?? 0,
                lng: x.lng ?? 0,
              })),
              ...(lieu &&
              lieu.lat != null &&
              lieu.lng != null &&
              !proches.some((x) => x.id === lieu.id)
                ? [
                    {
                      id: lieu.id,
                      genre: 'moi' as const,
                      libelle: `Point actuel : ${lieu.label}`,
                      lat: lieu.lat,
                      lng: lieu.lng,
                    },
                  ]
                : []),
            ]}
            hauteur={240}
            centrerSur={choix.placeId}
            onEpingle={(id) => {
              const x = proches.find((p) => p.id === id)
              if (x) setChoix({ placeId: x.id, label: x.label })
            }}
            titre="Lieux publics proches de votre zone"
          />
          <p className="text-xs text-gray-600">
            Touchez une épingle orange pour choisir ce lieu. Pas le bon endroit
            ? Touchez-en une autre, ou cherchez ci-dessous.
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {proches.slice(0, 6).map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  aria-pressed={choix.placeId === x.id}
                  onClick={() => setChoix({ placeId: x.id, label: x.label })}
                  className={`rounded-full px-3 py-1 text-xs ${
                    choix.placeId === x.id
                      ? 'btn-lagoon font-semibold'
                      : 'btn-ghost'
                  }`}
                >
                  {x.label} · {formaterDistance(x.km)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {lieu && !edition && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--menthe)] px-3 py-2">
          <p className="text-sm font-semibold text-[var(--forest)]">
            {lieu.label}
            {distance && (
              <span className="font-normal text-gray-600">
                {' '}
                · à environ {distance} de votre zone
              </span>
            )}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEdition(true)}
              className="btn-ghost px-3 py-1 text-sm"
            >
              Déplacer l’épingle
            </button>
            <button
              type="button"
              disabled={occupe}
              onClick={() => void enregistrer(null)}
              className="px-2 py-1 text-sm text-gray-600 underline"
            >
              Retirer
            </button>
          </div>
        </div>
      )}

      {(!lieu || edition) && (
        <div className="mt-3 space-y-2">
          <PlaceField
            id="point-habituel"
            householdId={householdId}
            value={choix}
            onChange={setChoix}
            placeholder="Par exemple : arrêt Chenois, place communale…"
            aide="Un lieu public de l’annuaire. Introuvable ? « Ajouter ce lieu » propose un nouveau point."
          />
          {choix.label && !choix.placeId && (
            <p className="text-xs text-gray-600">
              Choisissez un lieu de la liste (ou ajoutez-le) : un texte libre ne
              suffit pas pour un rendez-vous.
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!choix.placeId || occupe}
              onClick={() => void enregistrer(choix.placeId)}
              className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold disabled:opacity-50"
            >
              {occupe ? 'Un instant…' : 'Enregistrer ce point'}
            </button>
            {edition && (
              <button
                type="button"
                onClick={() => setEdition(false)}
                className="btn-ghost px-3.5 py-1.5 text-sm"
              >
                Annuler
              </button>
            )}
          </div>
        </div>
      )}
      {erreur && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {erreur}
        </p>
      )}
    </section>
  )
}
