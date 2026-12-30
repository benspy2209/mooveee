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
  ajouterLieuParent,
  ajouterSurnom,
  centreDeRecherche,
  ensurePlace,
  fetchFavoritePlaces,
  geocoderRue,
  rechercherLieux,
  removeFavoritePlace,
} from '@/lib/places'
import {
  REFUS_NUMERO,
  TYPES_LIEU_PARENT,
  adresseDeMaison,
  analyserRecherche,
  siteValide,
} from '@/lib/lieux-regles'

import type { TypeLieuParent } from '@/lib/lieux-regles'
import type { FavoritePlace, PlaceSuggestion, RueGeocodee } from '@/lib/places'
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
  // « Vous ne trouvez pas ? Ajouter ce lieu » (topo de Stéphane, point 10).
  const [rechercheFaite, setRechercheFaite] = useState(false)
  const [ajoutOuvert, setAjoutOuvert] = useState(false)
  const [ajoutNom, setAjoutNom] = useState('')
  const [ajoutAutres, setAjoutAutres] = useState('')
  const [ajoutType, setAjoutType] = useState<TypeLieuParent | ''>('')
  const [ajoutRue, setAjoutRue] = useState('')
  const [ajoutSite, setAjoutSite] = useState('')
  const [ajoutErreur, setAjoutErreur] = useState<string | null>(null)
  const [ajoutEnCours, setAjoutEnCours] = useState(false)
  const [ajoutInfo, setAjoutInfo] = useState<string | null>(null)
  const [doublon, setDoublon] = useState<{ id: string; label: string } | null>(
    null,
  )
  const rueRef = useRef<RueGeocodee | null>(null)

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
    setRechercheFaite(false)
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
          setRechercheFaite(true)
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

  const rienTrouve =
    rechercheFaite &&
    !adresse &&
    value.placeId == null &&
    value.label.trim().length >= 3 &&
    suggestions.length === 0 &&
    matchingFavorites.length === 0

  function ouvrirAjout() {
    const { genre } = analyserRecherche(value.label)
    setAjoutNom(value.label.trim())
    setAjoutAutres('')
    setAjoutType(genre?.typeParent ?? '')
    setAjoutRue('')
    setAjoutSite('')
    setAjoutErreur(null)
    setAjoutInfo(null)
    setDoublon(null)
    rueRef.current = null
    setAjoutOuvert(true)
    setOpen(false)
  }

  function choisirLieu(placeId: string, label: string) {
    onChange({ placeId, label })
    setAjoutOuvert(false)
    setDoublon(null)
    setRechercheFaite(false)
    void fetchFavoritePlaces(householdId)
      .then(setFavorites)
      .catch(() => undefined)
  }

  async function enregistrerLieu(forcer: boolean) {
    setAjoutErreur(null)
    const nom = ajoutNom.trim()
    const rue = ajoutRue.trim()
    const site = ajoutSite.trim()
    if (nom.length < 2) return setAjoutErreur('Indiquez le nom du lieu.')
    if (!ajoutType) return setAjoutErreur('Choisissez le type de lieu.')
    if (rue.length < 3)
      return setAjoutErreur('Indiquez la rue et la commune du lieu.')
    if (adresseDeMaison(nom) || adresseDeMaison(rue))
      return setAjoutErreur(`${REFUS_NUMERO} Indiquez la rue sans numéro.`)
    if (site && !siteValide(site))
      return setAjoutErreur('Le site doit commencer par https://')
    setAjoutEnCours(true)
    try {
      rueRef.current ??= await geocoderRue(rue, centre)
      const position = rueRef.current
      if (!position) {
        setAjoutErreur(
          'Rue introuvable : précisez la rue et la commune, sans numéro.',
        )
        return
      }
      const r = await ajouterLieuParent(
        householdId,
        {
          label: nom,
          aliases: ajoutAutres
            .split(',')
            .map((a) => a.trim())
            .filter((a) => a.length > 0),
          type: ajoutType,
          rue,
          lat: position.lat,
          lng: position.lng,
          site: site || null,
          municipality: position.municipality,
          postalCode: position.postalCode,
        },
        forcer,
      )
      if (r.doublon) {
        setDoublon({ id: r.id, label: r.label })
        return
      }
      choisirLieu(r.id, r.label)
      setAjoutInfo(
        `« ${r.label} » ajouté. Visible par votre foyer seulement, jusqu'à ce qu'une autre famille le choisisse.`,
      )
    } catch (e) {
      setAjoutErreur(e instanceof Error ? e.message : 'Lieu non enregistré.')
    } finally {
      setAjoutEnCours(false)
    }
  }

  // « Oui, c'est ce lieu » : le lieu existant rejoint les favoris du foyer,
  // et le nom tapé devient un de ses surnoms.
  async function confirmerDoublon() {
    if (!doublon) return
    setAjoutEnCours(true)
    setAjoutErreur(null)
    try {
      await addFavoritePlace(householdId, doublon.id)
      const nom = ajoutNom.trim()
      if (nom.toLowerCase() !== doublon.label.trim().toLowerCase()) {
        await ajouterSurnom(doublon.id, nom).catch(() => undefined)
      }
      choisirLieu(doublon.id, doublon.label)
    } catch (e) {
      setAjoutErreur(e instanceof Error ? e.message : 'Lieu non choisi.')
    } finally {
      setAjoutEnCours(false)
    }
  }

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
      {rienTrouve && !ajoutOuvert && (
        <button
          type="button"
          onClick={ouvrirAjout}
          className="mt-1 text-xs font-semibold"
          style={{ color: 'var(--turquoise)' }}
        >
          Vous ne trouvez pas ? Ajouter ce lieu
        </button>
      )}
      {ajoutOuvert && (
        <div className="island-shell mt-2 space-y-2 rounded-2xl p-3">
          <label className="block text-xs font-semibold">
            Nom courant du lieu
            <input
              type="text"
              value={ajoutNom}
              maxLength={80}
              onChange={(e) => {
                setAjoutNom(e.target.value)
                setDoublon(null)
              }}
              placeholder="Par exemple : Piscine Nausicaa"
              className="mt-1 w-full field-lagoon px-3 py-1.5 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-semibold">
            Autres noms (facultatif, séparés par des virgules)
            <input
              type="text"
              value={ajoutAutres}
              onChange={(e) => setAjoutAutres(e.target.value)}
              placeholder="Par exemple : piscine de Waterloo"
              className="mt-1 w-full field-lagoon px-3 py-1.5 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-semibold">
            Type de lieu
            <select
              value={ajoutType}
              onChange={(e) =>
                setAjoutType(e.target.value as TypeLieuParent | '')
              }
              className="mt-1 w-full field-lagoon px-3 py-1.5 text-sm font-normal"
            >
              <option value="">Choisir…</option>
              {TYPES_LIEU_PARENT.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.libelle}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold">
            Rue et commune, sans numéro
            <input
              type="text"
              value={ajoutRue}
              maxLength={120}
              onChange={(e) => {
                setAjoutRue(e.target.value)
                rueRef.current = null
                setDoublon(null)
              }}
              placeholder="Par exemple : rue Théophile Delbar, Waterloo"
              className="mt-1 w-full field-lagoon px-3 py-1.5 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-semibold">
            Site web (facultatif)
            <input
              type="url"
              value={ajoutSite}
              maxLength={300}
              onChange={(e) => setAjoutSite(e.target.value)}
              placeholder="https://"
              className="mt-1 w-full field-lagoon px-3 py-1.5 text-sm font-normal"
            />
          </label>
          {doublon ? (
            <div className="space-y-2">
              <p className="text-sm font-semibold">
                Vouliez-vous dire « {doublon.label} » ?
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void confirmerDoublon()}
                  disabled={ajoutEnCours}
                  className="rounded-full px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  style={{ background: 'var(--turquoise)' }}
                >
                  Oui, c'est ce lieu
                </button>
                <button
                  type="button"
                  onClick={() => void enregistrerLieu(true)}
                  disabled={ajoutEnCours}
                  className="rounded-full border px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  Non, c'est un autre lieu
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void enregistrerLieu(false)}
                disabled={ajoutEnCours}
                className="rounded-full px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                style={{ background: 'var(--turquoise)' }}
              >
                Ajouter ce lieu
              </button>
              <button
                type="button"
                onClick={() => setAjoutOuvert(false)}
                className="rounded-full border px-3 py-1.5 text-xs font-semibold"
              >
                Annuler
              </button>
            </div>
          )}
          {ajoutErreur && (
            <p className="text-xs font-semibold text-[#b45309]">
              {ajoutErreur}
            </p>
          )}
          <p className="text-xs text-gray-500">
            Ce lieu ne sera visible que par votre foyer jusqu'à ce qu'une autre
            famille le choisisse. Jamais une adresse de domicile.
          </p>
        </div>
      )}
      {ajoutInfo && <p className="mt-1 text-xs text-gray-600">{ajoutInfo}</p>}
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
