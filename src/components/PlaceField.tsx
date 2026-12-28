// Champ lieu : annuaire Mooveee (noms et surnoms) puis Photon, favoris du
// foyer et surnoms (Doc v4 §7, Stéphane 27-28/12/2026).
// Le texte libre reste possible : si Photon ne répond pas ou que le lieu
// n'existe pas dans OSM, le label saisi est conservé sans place_id —
// aucune régression par rapport au champ texte historique.
import { useEffect, useRef, useState } from 'react'
import { LocateFixed, Star } from 'lucide-react'
import {
  CENTRE_BELGIQUE,
  addFavoritePlace,
  ajouterSurnom,
  centreDeRecherche,
  ensurePlace,
  fetchFavoritePlaces,
  rechercherLieux,
  removeFavoritePlace,
} from '@/lib/places'
import { REFUS_NUMERO } from '@/lib/lieux-regles'

import type { FavoritePlace, PlaceSuggestion } from '@/lib/places'
import type { Point } from '@/lib/zone'

export interface PlaceValue {
  placeId: string | null
  label: string
}

export function PlaceField({
  id,
  householdId,
  value,
  onChange,
  placeholder,
  aide = "Le lieu de l'activité (école, club, salle) — jamais votre domicile.",
}: {
  id: string
  householdId: string
  value: PlaceValue
  onChange: (next: PlaceValue) => void
  placeholder?: string
  aide?: string
}) {
  const [suggestions, setSuggestions] = useState<Array<PlaceSuggestion>>([])
  const [favorites, setFavorites] = useState<Array<FavoritePlace>>([])
  const [open, setOpen] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [adresse, setAdresse] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const debounceRef = useRef<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  // Lot 14 : centre de recherche (zone du parent ou lieux du foyer). La
  // position du téléphone n'est lue que sur appui, arrondie, et gardée en
  // mémoire le temps de la saisie : jamais enregistrée.
  const [centre, setCentre] = useState<Point>(CENTRE_BELGIQUE)
  const [autourDeMoi, setAutourDeMoi] = useState(false)
  // Surnom du lieu choisi (0069) : « Watducks », « le Wim ».
  const [surnomOuvert, setSurnomOuvert] = useState(false)
  const [surnom, setSurnom] = useState('')
  const [surnomInfo, setSurnomInfo] = useState<string | null>(null)

  useEffect(() => {
    void centreDeRecherche(householdId)
      .then(setCentre)
      .catch(() => undefined)
  }, [householdId])

  function utiliserMaPosition() {
    if (!('geolocation' in navigator)) return
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCentre({
          lat: Math.round(pos.coords.latitude * 100) / 100,
          lng: Math.round(pos.coords.longitude * 100) / 100,
        })
        setAutourDeMoi(true)
        if (value.label.trim().length >= 2) scheduleSearch(value.label)
      },
      () => setAutourDeMoi(false),
      { enableHighAccuracy: false, maximumAge: 600000, timeout: 8000 },
    )
  }

  useEffect(() => {
    fetchFavoritePlaces(householdId)
      .then(setFavorites)
      .catch(() => setFavorites([]))
  }, [householdId])

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  function scheduleSearch(query: string) {
    if (debounceRef.current) window.clearTimeout(debounceRef.current)
    abortRef.current?.abort()
    setErreur(null)
    if (query.trim().length < 2) {
      setSuggestions([])
      setAdresse(false)
      return
    }
    debounceRef.current = window.setTimeout(() => {
      const controller = new AbortController()
      abortRef.current = controller
      rechercherLieux(query, centre, controller.signal)
        .then((r) => {
          if (controller.signal.aborted) return
          setSuggestions(r.suggestions)
          setAdresse(r.adresse)
        })
        .catch(() => {
          // Recherche indisponible : le texte libre suffit, pas d'erreur bloquante.
        })
    }, 350)
  }

  async function pickSuggestion(suggestion: PlaceSuggestion) {
    setOpen(false)
    setResolving(true)
    setErreur(null)
    try {
      const placeId = await ensurePlace(suggestion)
      onChange({ placeId, label: suggestion.label })
    } catch (e) {
      onChange({ placeId: null, label: suggestion.label })
      if (e instanceof Error && e.message.includes('adresse de maison')) {
        setErreur(e.message)
      }
    } finally {
      setResolving(false)
    }
  }

  function pickFavorite(favorite: FavoritePlace) {
    setOpen(false)
    onChange({ placeId: favorite.placeId, label: favorite.label })
  }

  const isFavorite =
    value.placeId != null && favorites.some((f) => f.placeId === value.placeId)

  async function toggleFavorite() {
    if (!value.placeId) return
    if (isFavorite) {
      await removeFavoritePlace(householdId, value.placeId)
    } else {
      await addFavoritePlace(householdId, value.placeId)
    }
    setFavorites(await fetchFavoritePlaces(householdId))
  }

  async function enregistrerSurnom() {
    if (!value.placeId || surnom.trim().length < 2) return
    setSurnomInfo(null)
    try {
      // Le surnom est réservé aux parents qui utilisent le lieu : il
      // rejoint d'abord les favoris du foyer.
      if (!isFavorite) {
        await addFavoritePlace(householdId, value.placeId)
        setFavorites(await fetchFavoritePlaces(householdId))
      }
      await ajouterSurnom(value.placeId, surnom)
      setSurnomInfo(
        `« ${surnom.trim()} » ajouté : les autres familles trouveront aussi ce lieu sous ce nom.`,
      )
      setSurnom('')
      setSurnomOuvert(false)
    } catch (e) {
      setSurnomInfo(e instanceof Error ? e.message : 'Surnom non enregistré.')
    }
  }

  const matchingFavorites = favorites.filter((f) =>
    f.label.toLowerCase().includes(value.label.trim().toLowerCase()),
  )

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="text"
          value={value.label}
          placeholder={placeholder}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange({ placeId: null, label: e.target.value })
            scheduleSearch(e.target.value)
            setOpen(true)
          }}
          className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={utiliserMaPosition}
          aria-label="Chercher autour de moi"
          aria-pressed={autourDeMoi}
          title="Chercher autour de moi"
          className="mt-1 shrink-0 p-2"
          style={{
            color: autourDeMoi ? 'var(--turquoise)' : 'var(--sea-ink-soft)',
          }}
        >
          <LocateFixed size={18} />
        </button>
        {value.placeId && (
          <button
            type="button"
            onClick={() => void toggleFavorite()}
            aria-label={
              isFavorite ? 'Retirer des lieux favoris' : 'Garder en favori'
            }
            aria-pressed={isFavorite}
            className="mt-1 shrink-0 p-2"
            style={{ color: isFavorite ? '#c98a2e' : 'var(--sea-ink-soft)' }}
          >
            <Star size={18} fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>

      {open && (matchingFavorites.length > 0 || suggestions.length > 0) && (
        <ul
          role="listbox"
          className="island-shell absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-2xl py-1"
        >
          {matchingFavorites.map((favorite) => (
            <li key={`fav-${favorite.placeId}`}>
              <button
                type="button"
                onClick={() => pickFavorite(favorite)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm"
              >
                <Star
                  size={14}
                  fill="currentColor"
                  style={{ color: '#c98a2e' }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">
                  {favorite.label}
                  {favorite.municipality && (
                    <span className="text-gray-400">
                      {' '}
                      · {favorite.municipality}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
          {suggestions
            .filter((s) => !matchingFavorites.some((f) => f.label === s.label))
            .map((suggestion) => (
              <li key={suggestion.externalId}>
                <button
                  type="button"
                  onClick={() => void pickSuggestion(suggestion)}
                  disabled={resolving}
                  className="w-full px-3 py-2 text-left text-sm"
                >
                  {suggestion.label}
                  {suggestion.detail && (
                    <span className="text-gray-400">
                      {' '}
                      · {suggestion.detail}
                    </span>
                  )}
                </button>
              </li>
            ))}
        </ul>
      )}

      {adresse && (
        <p className="mt-1 text-xs font-semibold text-[#b45309]">
          {REFUS_NUMERO} Tapez plutôt le nom du lieu.
        </p>
      )}
      {erreur && (
        <p className="mt-1 text-xs font-semibold text-[#b45309]">{erreur}</p>
      )}
      <p className="mt-1 text-xs text-gray-500">{aide}</p>
      {value.placeId && !surnomOuvert && (
        <button
          type="button"
          onClick={() => {
            setSurnomOuvert(true)
            setSurnomInfo(null)
          }}
          className="mt-1 text-xs font-semibold"
          style={{ color: 'var(--turquoise)' }}
        >
          Ce lieu a un autre nom ? Ajouter un surnom
        </button>
      )}
      {value.placeId && surnomOuvert && (
        <div className="mt-1 flex items-center gap-2">
          <input
            type="text"
            value={surnom}
            maxLength={40}
            onChange={(e) => setSurnom(e.target.value)}
            placeholder="Par exemple : Watducks"
            aria-label="Surnom du lieu"
            className="w-full field-lagoon px-3 py-1.5 text-sm"
          />
          <button
            type="button"
            onClick={() => void enregistrerSurnom()}
            disabled={surnom.trim().length < 2}
            className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            style={{ background: 'var(--turquoise)' }}
          >
            Ajouter
          </button>
        </div>
      )}
      {surnomInfo && <p className="mt-1 text-xs text-gray-600">{surnomInfo}</p>}
    </div>
  )
}
