import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { CalendarDays, CalendarPlus, PauseCircle } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { SuspensionTrajets } from '@/components/SuspensionTrajets'
import { TourDeRoleActivite } from '@/components/TourDeRole'
import { supabase } from '@/lib/supabase'
import {
  DEFAULT_HORIZON_DAYS,
  MARGES_PAR_DEFAUT,
  addDays,
  fromBrusselsWallClock,
  generateTripsForHousehold,
  toBrusselsWallClock,
  weekdayOf,
} from '@/lib/trips'
import { PlaceField } from '@/components/PlaceField'
import {
  BoutonBas,
  Illustration,
  LigneCarte,
  TitreEcran,
} from '@/components/ui-mooveee'
import { PastilleEnfant } from '@/components/CouleurEnfant'
import { TEINTE_ENFANT, couleursEnfants } from '@/lib/couleur-enfant'

import type { PlaceValue } from '@/components/PlaceField'
import type { TeinteEnfant } from '@/lib/couleur-enfant'

import type { FormEvent } from 'react'
import type { Database } from '@/types/database'
import { messageErreur } from '@/lib/erreurs'
import { InviterRappel } from '@/components/InviterRappel'
import { distanceKm } from '@/lib/zone'

interface ChildOption {
  id: string
  first_name: string
  color: string | null
}

interface Activity {
  id: string
  child_id: string
  label: string
  location_label: string | null
  place_id: string | null
  distance_band: DistanceBand
  rrule: string | null
  starts_at: string | null
  ends_at: string | null
  arrival_margin_min: number | null
  departure_delay_min: number | null
  travel_minutes: number | null
}

// Tranches de distance (arbitrage porteur, migration 0015) : un menu
// déroulant, jamais de saisie libre, jamais d'adresse ni de
// coordonnées. La tranche se propage aux trajets générés et indexe le
// gain Mooves à l'acceptation.
type DistanceBand = Database['public']['Enums']['distance_band']

const DISTANCE_BANDS: Array<{ value: DistanceBand; label: string }> = [
  { value: 'courte', label: 'Moins de 3 km' },
  { value: 'moyenne', label: 'De 3 à 15 km' },
  { value: 'longue', label: 'Plus de 15 km' },
]

// Jours au format BYDAY d'iCal RRULE, ordre lundi → dimanche.
const WEEKDAYS: Array<{ code: string; label: string; jsDay: number }> = [
  { code: 'MO', label: 'Lundi', jsDay: 1 },
  { code: 'TU', label: 'Mardi', jsDay: 2 },
  { code: 'WE', label: 'Mercredi', jsDay: 3 },
  { code: 'TH', label: 'Jeudi', jsDay: 4 },
  { code: 'FR', label: 'Vendredi', jsDay: 5 },
  { code: 'SA', label: 'Samedi', jsDay: 6 },
  { code: 'SU', label: 'Dimanche', jsDay: 0 },
]

function buildRrule(dayCodes: Array<string>) {
  const ordered = WEEKDAYS.filter((d) => dayCodes.includes(d.code)).map(
    (d) => d.code,
  )
  return `FREQ=WEEKLY;BYDAY=${ordered.join(',')}`
}

function parseRruleDays(rrule: string): Array<string> {
  const byday = rrule.split(';').find((part) => part.startsWith('BYDAY='))
  if (!byday) return []
  return byday
    .slice('BYDAY='.length)
    .split(',')
    .filter((code) => WEEKDAYS.some((d) => d.code === code))
}

// Récapitulatif demandé par le porteur (22/10/2026) : le parent voit
// l'heure à laquelle il doit partir, celle où l'enfant arrive, et
// l'heure du rendez-vous de retour. Purement calculé à l'affichage,
// rien n'est enregistré ici.
function RecapHoraires({
  startTime,
  endTime,
  arrivalMargin,
  travelMinutes,
  departureDelay,
}: {
  startTime: string
  endTime: string
  arrivalMargin: string
  travelMinutes: string
  departureDelay: string
}) {
  const debut = minutesDepuisMinuit(startTime)
  const fin = minutesDepuisMinuit(endTime)
  if (debut === null || fin === null) return null

  const marge =
    nombreOuNull(arrivalMargin) ?? MARGES_PAR_DEFAUT.arrival_margin_min
  const trajet = nombreOuNull(travelMinutes) ?? MARGES_PAR_DEFAUT.travel_minutes
  const sortie =
    nombreOuNull(departureDelay) ?? MARGES_PAR_DEFAUT.departure_delay_min

  return (
    <dl className="mt-3 space-y-1 rounded-2xl bg-[var(--menthe)] p-3 text-sm text-[var(--forest)]">
      <div className="flex justify-between gap-3">
        <dt>Départ conseillé</dt>
        <dd className="font-medium">{enHeure(debut - marge - trajet)}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt>Arrivée sur place</dt>
        <dd className="font-medium">{enHeure(debut - marge)}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt>Rendez-vous pour repartir</dt>
        <dd className="font-medium">{enHeure(fin + sortie)}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt>Retour estimé</dt>
        <dd className="font-medium">{enHeure(fin + sortie + trajet)}</dd>
      </div>
    </dl>
  )
}

function minutesDepuisMinuit(valeur: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(valeur)
  if (!m) return null
  return Number(m[1]) * 60 + Number(m[2])
}

// Le calcul peut déborder d'un jour sur l'autre : on reste dans 0-24 h.
function enHeure(minutes: number): string {
  const borne = ((minutes % 1440) + 1440) % 1440
  const hh = Math.floor(borne / 60)
  const mm = borne % 60
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

// Champ de marge laissé vide = « valeur par défaut », pas « zéro ».
function nombreOuNull(valeur: string): number | null {
  const n = Number.parseInt(valeur, 10)
  return Number.isFinite(n) && n >= 0 ? n : null
}

// Heures saisies et affichées en heure BELGE, quel que soit le fuseau
// de l'appareil. Avant le 22/12, un ordinateur réglé en UTC enregistrait
// 14:34 comme 14:34 UTC, affiché 15:34 partout ailleurs (retour de
// Stéphane) : seule la génération des trajets était en Europe/Brussels.
function toTimeInput(iso: string | null): string {
  if (!iso) return ''
  const w = toBrusselsWallClock(new Date(iso))
  return `${String(w.hh).padStart(2, '0')}:${String(w.mm).padStart(2, '0')}`
}

function toDateInput(iso: string | null): string {
  if (!iso) return ''
  const w = toBrusselsWallClock(new Date(iso))
  return `${w.y}-${String(w.m).padStart(2, '0')}-${String(w.d).padStart(2, '0')}`
}

function combine(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number)
  const [hh, mm] = timeStr.split(':').map(Number)
  return fromBrusselsWallClock({ y, m, d, hh, mm })
}

// Prochaine date (aujourd'hui inclus) tombant sur l'un des jours cochés.
// Sert d'ancre DTSTART : starts_at/ends_at portent l'heure de début et
// de fin, rrule porte la récurrence.
function nextAnchorDate(dayCodes: Array<string>): string {
  const jsDays = WEEKDAYS.filter((d) => dayCodes.includes(d.code)).map(
    (d) => d.jsDay,
  )
  let d = toBrusselsWallClock(new Date())
  for (let i = 0; i < 7; i++) {
    if (jsDays.includes(weekdayOf(d))) break
    d = addDays(d, 1)
  }
  return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`
}

function describeActivity(activity: Activity): string {
  const start = toTimeInput(activity.starts_at)
  const end = toTimeInput(activity.ends_at)
  const hours = start && end ? ` de ${start} à ${end}` : ''

  if (activity.rrule) {
    const labels = WEEKDAYS.filter((d) =>
      parseRruleDays(activity.rrule ?? '').includes(d.code),
    ).map((d) => d.label)
    return `Chaque ${labels.join(', ')}${hours}`
  }

  if (activity.starts_at) {
    const d = new Date(activity.starts_at)
    const date = d.toLocaleDateString('fr-BE', {
      timeZone: 'Europe/Brussels',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    return `Le ${date}${hours}`
  }

  return 'Horaire non renseigné'
}

export const Route = createFileRoute('/_authed/activites')({
  component: ActivitesPage,
})

function ActivitesPage() {
  const { user } = useAuth()
  const userId = user?.id ?? null

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [householdId, setHouseholdId] = useState<string | null>(null)
  const [childrenList, setChildrenList] = useState<Array<ChildOption>>([])
  const [activities, setActivities] = useState<Array<Activity>>([])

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

    const [childrenResult, activitiesResult] = await Promise.all([
      supabase
        .from('children')
        .select('id, first_name, color')
        .eq('household_id', membership.household_id)
        .order('created_at'),
      supabase
        .from('activities')
        .select(
          'id, child_id, label, location_label, place_id, distance_band, rrule, starts_at, ends_at, arrival_margin_min, departure_delay_min, travel_minutes',
        )
        .eq('household_id', membership.household_id)
        .order('created_at'),
    ])

    const firstError = childrenResult.error ?? activitiesResult.error
    if (firstError || !childrenResult.data || !activitiesResult.data) {
      setLoadError(messageErreur(firstError))
      setLoading(false)
      return
    }

    setHouseholdId(membership.household_id)
    setChildrenList(childrenResult.data)
    setActivities(activitiesResult.data)
    setLoading(false)
  }, [userId])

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

  if (!householdId) {
    return (
      <MessageScreen
        message="Vous devez d’abord créer ou rejoindre un foyer avant de gérer des activités."
        linkTo="/foyer"
        linkLabel="Aller à mon foyer"
      />
    )
  }

  if (childrenList.length === 0) {
    return (
      <MessageScreen
        message="Ajoutez d’abord un enfant au foyer : les activités sont toujours rattachées à un enfant."
        linkTo="/enfants"
        linkLabel="Gérer les enfants"
      />
    )
  }

  return (
    <ActivitiesScreen
      householdId={householdId}
      childrenList={childrenList}
      activities={activities}
      onChanged={() => void load()}
    />
  )
}

function MessageScreen({
  message,
  linkTo,
  linkLabel,
}: {
  message: string
  linkTo: string
  linkLabel: string
}) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm island-shell rounded-3xl p-8">
        <h1 className="display-title text-2xl font-semibold">
          Les activités des enfants
        </h1>
        <p className="mt-2 text-sm text-gray-600">{message}</p>
        <Link
          to={linkTo}
          className="mt-6 block w-full btn-lagoon px-4 py-2.5 text-center text-sm font-semibold"
        >
          {linkLabel}
        </Link>
      </div>
    </main>
  )
}

function ActivitiesScreen({
  householdId,
  childrenList,
  activities,
  onChanged,
}: {
  householdId: string
  childrenList: Array<ChildOption>
  activities: Array<Activity>
  onChanged: () => void
}) {
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  // Résultat de la génération automatique après enregistrement d'une
  // activité : confirmation ou avertissement, affiché ici car le
  // formulaire se ferme.
  const [notice, setNotice] = useState<{
    kind: 'success' | 'warning'
    text: string
  } | null>(null)

  function handleDone(generationWarning: string | null) {
    setAdding(false)
    setEditingId(null)
    setNotice(
      generationWarning
        ? { kind: 'warning', text: generationWarning }
        : {
            kind: 'success',
            text: 'Activité enregistrée : ses trajets sont prêts jusqu’à trois mois à l’avance. Retrouvez-les dans « Calendrier ».',
          },
    )
    onChanged()
  }

  // Une couleur par enfant, la même partout (lib/couleur-enfant).
  const couleurs = couleursEnfants(childrenList)

  // G5 (retour du 30/12) : une activité dont le lieu n'a aucun cercle
  // proche (aucun de mes cercles à moins de 600 m) → proposer d'en créer
  // un et d'inviter les parents. Jamais bloquant (InviterRappel).
  const [sansCercle, setSansCercle] = useState<string | null>(null)
  const clePlaces = activities
    .map((a) => a.place_id)
    .filter(Boolean)
    .join(',')
  useEffect(() => {
    const etat = { actif: true }
    const ids = activities
      .map((a) => a.place_id)
      .filter((x): x is string => !!x)
    if (ids.length === 0) {
      setSansCercle(null)
      return
    }
    void (async () => {
      const { data: u } = await supabase.auth.getUser()
      if (!u.user) return
      const [{ data: lieux }, { data: cercles }] = await Promise.all([
        supabase.from('places').select('id, label, lat, lng').in('id', ids),
        supabase
          .from('hub_members')
          .select('hubs(place_lat, place_lng)')
          .eq('user_id', u.user.id)
          .not('validated_at', 'is', null),
      ])
      const points = (cercles ?? [])
        .map((c) => c.hubs)
        .filter(
          (h): h is { place_lat: number; place_lng: number } =>
            h.place_lat != null && h.place_lng != null,
        )
        .map((h) => ({ lat: Number(h.place_lat), lng: Number(h.place_lng) }))
      const seul = (lieux ?? []).find(
        (l) =>
          l.lat != null &&
          l.lng != null &&
          !points.some(
            (p) =>
              distanceKm(p, { lat: Number(l.lat), lng: Number(l.lng) }) < 0.6,
          ),
      )
      if (etat.actif) setSansCercle(seul?.label ?? null)
    })()
    return () => {
      etat.actif = false
    }
    // clePlaces résume les lieux des activités.
  }, [clePlaces])

  return (
    <main className="min-h-screen px-4 py-6">
      <div className="mx-auto w-full max-w-lg space-y-5">
        <TitreEcran
          titre="Les activités des enfants"
          sousTitre="Séries hebdomadaires et dates ponctuelles"
        />

        {notice && (
          <p
            className={`rounded-2xl p-3 text-sm ${
              notice.kind === 'success'
                ? 'bg-[var(--menthe)] text-[var(--forest)]'
                : 'bg-[#fbe3a0] text-[var(--forest)]'
            }`}
          >
            {notice.text}
          </p>
        )}

        <SuspensionTrajets householdId={householdId} onChanged={onChanged} />

        {sansCercle && (
          <InviterRappel
            texte={`Aucun de vos cercles pour « ${sansCercle} ». En créer un et inviter les parents ?`}
          />
        )}

        {activities.length === 0 && !adding && (
          <>
            <LigneCarte
              actif
              icone={CalendarDays}
              teinte="blanc"
              titre="Aucune activité pour le moment"
              sousTitre="Ajoutez les activités régulières ou ponctuelles de vos enfants pour préparer les trajets."
              statut="info"
              libelleStatut="À savoir"
            />
            <Illustration icone={CalendarDays} teinte="peche" />
          </>
        )}

        {childrenList.map((child) => {
          const childActivities = activities.filter(
            (a) => a.child_id === child.id,
          )
          if (childActivities.length === 0) return null
          return (
            <section key={child.id}>
              <h2 className="text-sm font-bold text-[var(--forest)]">
                {child.first_name}
              </h2>
              <ul className="mt-2 space-y-3">
                {childActivities.map((activity) =>
                  editingId === activity.id ? (
                    <li
                      key={activity.id}
                      className="rounded-2xl border-[1.5px] border-[var(--turquoise)] bg-[var(--carte)] p-4"
                    >
                      <ActivityForm
                        householdId={householdId}
                        childrenList={childrenList}
                        activity={activity}
                        onDone={handleDone}
                        onCancel={() => setEditingId(null)}
                      />
                    </li>
                  ) : (
                    <ActivityRow
                      key={activity.id}
                      activity={activity}
                      initiale={child.first_name.charAt(0).toUpperCase()}
                      teinte={TEINTE_ENFANT[couleurs.get(child.id) ?? 'violet']}
                      onEdit={() => {
                        setAdding(false)
                        setEditingId(activity.id)
                      }}
                      onDeleted={onChanged}
                    />
                  ),
                )}
              </ul>
            </section>
          )
        })}

        {adding ? (
          <div className="rounded-2xl border-[1.5px] border-[var(--turquoise)] bg-[var(--carte)] p-4">
            <ActivityForm
              householdId={householdId}
              childrenList={childrenList}
              onDone={handleDone}
              onCancel={() => setAdding(false)}
            />
          </div>
        ) : (
          <BoutonBas
            icone={CalendarPlus}
            onClick={() => {
              setEditingId(null)
              setAdding(true)
            }}
          >
            Ajouter une activité
          </BoutonBas>
        )}
      </div>
    </main>
  )
}

function ActivityRow({
  activity,
  initiale,
  teinte,
  onEdit,
  onDeleted,
}: {
  activity: Activity
  initiale: string
  teinte: TeinteEnfant
  onEdit: () => void
  onDeleted: () => void
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  // Familles concernées par un trajet futur : dit AVANT la suppression
  // (0042). null tant que le compte n'est pas connu.
  const [famillesConcernees, setFamillesConcernees] = useState<number | null>(
    null,
  )
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function askDelete() {
    setError(null)
    setConfirmingDelete(true)
    setFamillesConcernees(null)
    const { data, error: countError } = await supabase.rpc('delete_activity', {
      p_activity: activity.id,
      p_dry_run: true,
    })
    if (countError) {
      setError(messageErreur(countError))
      return
    }
    setFamillesConcernees(data.at(0)?.annules ?? 0)
  }

  async function handleDelete() {
    setError(null)
    setDeleting(true)

    // Retire les trajets futurs, annule ceux où une autre famille est
    // concernée (elle est prévenue), puis supprime l'activité.
    const { error: deleteError } = await supabase.rpc('delete_activity', {
      p_activity: activity.id,
    })

    if (deleteError) {
      setError(messageErreur(deleteError))
      setDeleting(false)
      return
    }

    onDeleted()
  }

  return (
    <li className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] px-4 py-3.5">
      <div className="flex items-center gap-3">
        <PastilleEnfant initiale={initiale} teinte={teinte} />
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-snug text-[var(--forest)]">
            {activity.label}
          </p>
          <p className="mt-0.5 text-sm text-gray-600">
            {describeActivity(activity)}
            {activity.location_label && ` · ${activity.location_label}`}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {confirmingDelete ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              disabled={deleting}
              className="btn-ghost px-3.5 py-1.5 text-sm"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={deleting}
              className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {deleting ? 'Suppression…' : 'Confirmer'}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <TourDeRoleActivite activityId={activity.id} />
            <button
              type="button"
              onClick={onEdit}
              className="btn-ghost px-3.5 py-1.5 text-sm"
            >
              Modifier
            </button>
            <button
              type="button"
              onClick={() => void askDelete()}
              className="rounded-md border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
            >
              Supprimer
            </button>
          </div>
        )}
      </div>

      {confirmingDelete && (
        <p className="mt-2 rounded-md bg-red-50 p-3 text-sm text-red-800">
          Supprimer l’activité « {activity.label} » ? Ses trajets à venir
          disparaissent du calendrier et des cercles. Cette action est
          définitive.
          {famillesConcernees !== null && famillesConcernees > 0 && (
            <span className="mt-1 block font-semibold">
              {famillesConcernees === 1
                ? 'Un trajet à venir concerne une autre famille : il sera annulé et elle sera prévenue.'
                : `${famillesConcernees} trajets à venir concernent d’autres familles : ils seront annulés et elles seront prévenues.`}
            </span>
          )}
        </p>
      )}

      {activity.rrule && <ArreterSerie activityId={activity.id} />}

      {error && (
        <p className="mt-2 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
    </li>
  )
}

// Planche 65 : arrêter toutes les dates futures à partir d'un jour. Les
// dates passées ne bougent pas ; les dates où une autre famille est
// concernée sont gardées et signalées, à traiter une par une (0036).
function ArreterSerie({ activityId }: { activityId: string }) {
  const [ouvert, setOuvert] = useState(false)
  const [depuis, setDepuis] = useState('')
  const [resultat, setResultat] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  async function arreter() {
    setErreur(null)
    const { data, error } = await supabase.rpc('stop_activity_series', {
      p_activity: activityId,
      p_from: depuis,
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    const r = data[0]
    setResultat(
      `${r.annules} date${r.annules > 1 ? 's' : ''} annulée${r.annules > 1 ? 's' : ''}.` +
        (r.conserves > 0
          ? ` ${r.conserves} date${r.conserves > 1 ? 's' : ''} concernant une autre famille ${r.conserves > 1 ? 'sont gardées' : 'est gardée'} : ouvrez-les dans le calendrier pour les traiter.`
          : ''),
    )
    setOuvert(false)
  }

  if (resultat) {
    return (
      <p className="mt-2 rounded-2xl bg-[var(--menthe)] p-3 text-sm text-[var(--forest)]">
        {resultat}
      </p>
    )
  }
  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="mt-3 flex items-center gap-2 text-sm font-medium text-[var(--forest)] underline"
      >
        <PauseCircle aria-hidden className="h-4 w-4" />
        Arrêter la série à partir d’une date
      </button>
    )
  }
  return (
    <div className="mt-3 space-y-2 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--creme)] p-3 text-sm">
      <label className="block text-gray-700">
        Arrêter à partir du
        <input
          type="date"
          value={depuis}
          onChange={(e) => setDepuis(e.target.value)}
          className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
        />
      </label>
      <p className="text-xs text-gray-500">
        Toutes les dates à partir de ce jour seront arrêtées. Les dates passées
        restent dans l’historique.
      </p>
      {erreur && <p className="text-red-700">{erreur}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setOuvert(false)}
          className="btn-ghost px-3 py-1.5 text-sm"
        >
          Annuler
        </button>
        <button
          type="button"
          disabled={!depuis}
          onClick={() => void arreter()}
          className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white"
        >
          Arrêter
        </button>
      </div>
    </div>
  )
}

function ActivityForm({
  householdId,
  childrenList,
  activity,
  onDone,
  onCancel,
}: {
  householdId: string
  childrenList: Array<ChildOption>
  activity?: Activity
  onDone: (generationWarning: string | null) => void
  onCancel: () => void
}) {
  const [childId, setChildId] = useState(
    activity?.child_id ?? childrenList[0].id,
  )
  const [label, setLabel] = useState(activity?.label ?? '')
  const [place, setPlace] = useState<PlaceValue>({
    placeId: activity?.place_id ?? null,
    label: activity?.location_label ?? '',
  })
  const [distanceBand, setDistanceBand] = useState<DistanceBand>(
    activity?.distance_band ?? 'courte',
  )
  // Parcours simplifié du 29/12 : « Chaque semaine » d'office pour une
  // nouvelle activité ; une activité existante garde sa récurrence.
  const [weekly, setWeekly] = useState(
    activity ? Boolean(activity.rrule) : true,
  )
  const [days, setDays] = useState<Array<string>>(
    activity?.rrule ? parseRruleDays(activity.rrule) : [],
  )
  const [date, setDate] = useState(
    activity && !activity.rrule ? toDateInput(activity.starts_at) : '',
  )
  const [startTime, setStartTime] = useState(
    toTimeInput(activity?.starts_at ?? null),
  )
  const [endTime, setEndTime] = useState(toTimeInput(activity?.ends_at ?? null))
  // Marges horaires (0026) : l'enfant doit être arrivé AVANT le début et
  // il faut du temps pour ressortir après la fin. Vides = valeurs par
  // défaut de app_settings, appliquées à la génération des trajets.
  const [arrivalMargin, setArrivalMargin] = useState(
    activity?.arrival_margin_min?.toString() ?? '',
  )
  const [departureDelay, setDepartureDelay] = useState(
    activity?.departure_delay_min?.toString() ?? '',
  )
  const [travelMinutes, setTravelMinutes] = useState(
    activity?.travel_minutes?.toString() ?? '',
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Tests du 25/12 : le conducteur est prévenu AVANT d'enregistrer un
  // changement d'horaire qui touche un trajet déjà réservé.
  const [reservesTouches, setReservesTouches] = useState<number | null>(null)

  function toggleDay(code: string) {
    setDays((current) =>
      current.includes(code)
        ? current.filter((c) => c !== code)
        : [...current, code],
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (weekly && days.length === 0) {
      setError('Choisissez au moins un jour de la semaine.')
      return
    }
    if (startTime >= endTime) {
      setError('L’heure de fin doit être après l’heure de début.')
      return
    }

    // Hebdomadaire : rrule iCal (FREQ=WEEKLY;BYDAY=…), starts_at/ends_at
    // servent d'ancre DTSTART et portent les heures de début et de fin.
    // Ponctuel : rrule null, starts_at/ends_at datent l'occurrence unique.
    const anchorDate = weekly ? nextAnchorDate(days) : date
    const horaireChange =
      activity !== undefined &&
      (startTime !== toTimeInput(activity.starts_at) ||
        endTime !== toTimeInput(activity.ends_at) ||
        (weekly ? buildRrule(days) : null) !== activity.rrule ||
        (!weekly && date !== toDateInput(activity.starts_at)))
    if (horaireChange && reservesTouches === null) {
      const { count } = await supabase
        .from('trip_requests')
        .select('id, trips!inner(activity_id, scheduled_at)', {
          count: 'exact',
          head: true,
        })
        .eq('status', 'accepte')
        .eq('trips.activity_id', activity.id)
        .gt('trips.scheduled_at', new Date().toISOString())
      if (count && count > 0) {
        setReservesTouches(count)
        return
      }
    }
    const values = {
      child_id: childId,
      label: label.trim(),
      location_label: place.label.trim() === '' ? null : place.label.trim(),
      place_id: place.placeId,
      distance_band: distanceBand,
      rrule: weekly ? buildRrule(days) : null,
      starts_at: combine(anchorDate, startTime).toISOString(),
      ends_at: combine(anchorDate, endTime).toISOString(),
      arrival_margin_min: nombreOuNull(arrivalMargin),
      departure_delay_min: nombreOuNull(departureDelay),
      travel_minutes: nombreOuNull(travelMinutes),
    }

    setSubmitting(true)

    const { error: submitError } = activity
      ? await supabase.from('activities').update(values).eq('id', activity.id)
      : await supabase
          .from('activities')
          .insert({ ...values, household_id: householdId })

    if (submitError) {
      setError(messageErreur(submitError))
      setSubmitting(false)
      return
    }

    // Génération automatique : les trajets de l'activité apparaissent
    // sans passer par « Générer les trajets » (retour porteur). Horizon
    // par défaut 3 mois, idempotente : n'ajoute que le manquant, ne
    // touche ni conducteurs ni annulations. Un échec ici ne remet pas
    // en cause l'activité enregistrée : il est signalé, et le bouton de
    // /semaine reste un rattrapage.
    let generationWarning: string | null = null
    try {
      const bilan = await generateTripsForHousehold(
        householdId,
        DEFAULT_HORIZON_DAYS,
      )
      // Activité modifiée : ce qui n'a pas pu suivre en silence est dit.
      const notes: Array<string> = []
      if (bilan.propositions > 0)
        notes.push(
          `${bilan.propositions} famille${bilan.propositions > 1 ? 's' : ''} réservée${bilan.propositions > 1 ? 's' : ''} reçoi${bilan.propositions > 1 ? 'vent' : 't'} une proposition avec le nouvel horaire. L’ancien reste en vigueur tant qu’elle${bilan.propositions > 1 ? 's' : ''} ne l’${bilan.propositions > 1 ? 'ont' : 'a'} pas accepté.`,
        )
      if (bilan.aTraiter > 0)
        notes.push(
          `${bilan.aTraiter} trajet${bilan.aTraiter > 1 ? 's' : ''} à une date qui n’existe plus concerne${bilan.aTraiter > 1 ? 'nt' : ''} une autre famille : ouvrez-le${bilan.aTraiter > 1 ? 's' : ''} dans le calendrier pour l’annuler ou le garder.`,
        )
      if (notes.length > 0) generationWarning = notes.join(' ')
    } catch (generationError) {
      generationWarning = `L’activité est enregistrée, mais la création de ses trajets a échoué : ${
        generationError instanceof Error
          ? messageErreur(generationError)
          : 'réponse inattendue du serveur'
      }. Ouvrez le calendrier : il réessaiera de les créer.`
      localStorage.removeItem(`mooveee-generation-${householdId}`)
    }

    onDone(generationWarning)
  }

  const idPrefix = activity ? `activity-${activity.id}` : 'activity-new'

  return (
    <form
      onSubmit={handleSubmit}
      onInvalidCapture={(e) => {
        const replie = (e.target as HTMLElement).closest('details')
        if (replie) replie.open = true
      }}
      className="space-y-4"
    >
      <h2 className="display-title text-xl">
        {activity ? 'Modifier l’activité' : 'Ajouter une activité'}
      </h2>

      {/* Retour du 30/12 (B7) : le choix reste visible en haut, en deux
          boutons simples, « Chaque semaine » d'office. */}
      <div
        role="group"
        aria-label="Récurrence"
        className="flex gap-1 rounded-full border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-1"
      >
        {([true, false] as const).map((v) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={weekly === v}
            onClick={() => setWeekly(v)}
            className={`flex-1 rounded-full px-3.5 py-1.5 text-sm ${
              weekly === v
                ? 'btn-lagoon font-semibold'
                : 'font-medium text-[var(--forest)]'
            }`}
          >
            {v ? 'Chaque semaine' : 'Une seule fois'}
          </button>
        ))}
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-child`}
          className="block text-sm font-medium text-gray-700"
        >
          Enfant concerné
        </label>
        <select
          id={`${idPrefix}-child`}
          value={childId}
          onChange={(e) => setChildId(e.target.value)}
          className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
        >
          {childrenList.map((child) => (
            <option key={child.id} value={child.id}>
              {child.first_name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-label`}
          className="block text-sm font-medium text-gray-700"
        >
          Activité
        </label>
        <input
          id={`${idPrefix}-label`}
          type="text"
          required
          placeholder="Par exemple : football, solfège…"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-location`}
          className="block text-sm font-medium text-gray-700"
        >
          Lieu (optionnel)
        </label>
        <PlaceField
          id={`${idPrefix}-location`}
          householdId={householdId}
          value={place}
          onChange={setPlace}
          placeholder="Par exemple : hall omnisports de Waterloo"
        />
      </div>

      {weekly ? (
        <div>
          <span className="block text-sm font-medium text-gray-700">
            Jours de la semaine
          </span>
          <div className="mt-1 flex flex-wrap gap-2">
            {WEEKDAYS.map((day) => (
              <label
                key={day.code}
                className={`cursor-pointer rounded-full border-[1.5px] px-3.5 py-1.5 text-sm font-semibold ${
                  days.includes(day.code)
                    ? 'border-[var(--turquoise)] bg-[var(--menthe)] text-[var(--forest)]'
                    : 'border-[var(--bordure)] bg-[var(--carte)] text-gray-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={days.includes(day.code)}
                  onChange={() => toggleDay(day.code)}
                  className="sr-only"
                />
                {day.label}
              </label>
            ))}
          </div>
        </div>
      ) : (
        <div>
          <label
            htmlFor={`${idPrefix}-date`}
            className="block text-sm font-medium text-gray-700"
          >
            Date
          </label>
          <input
            id={`${idPrefix}-date`}
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
          />
        </div>
      )}

      <div className="flex gap-3">
        <div className="w-full">
          <label
            htmlFor={`${idPrefix}-start`}
            className="block text-sm font-medium text-gray-700"
          >
            Heure de début
          </label>
          <input
            id={`${idPrefix}-start`}
            type="time"
            step={900}
            required
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
          />
        </div>
        <div className="w-full">
          <label
            htmlFor={`${idPrefix}-end`}
            className="block text-sm font-medium text-gray-700"
          >
            Heure de fin
          </label>
          <input
            id={`${idPrefix}-end`}
            type="time"
            step={900}
            required
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
          />
        </div>
      </div>

      {/* Parcours simplifié du 29/12 : enfant, activité, lieu, jour et
          heures d'abord (« Chaque semaine » d'office) ; le reste sous
          « Plus d'options ». Aucun champ ni
          règle retiré. Un champ invalide replié rouvre le panneau. */}
      <details className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] px-4 py-3">
        <summary className="cursor-pointer text-sm font-semibold text-[var(--forest)]">
          Plus d’options
        </summary>
        <div className="mt-3 space-y-4">
          <div>
            <label
              htmlFor={`${idPrefix}-distance`}
              className="block text-sm font-medium text-gray-700"
            >
              Distance du trajet depuis le domicile
            </label>
            <select
              id={`${idPrefix}-distance`}
              value={distanceBand}
              onChange={(e) => setDistanceBand(e.target.value as DistanceBand)}
              className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
            >
              {DISTANCE_BANDS.map((band) => (
                <option key={band.value} value={band.value}>
                  {band.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-500">
              Une simple tranche, sans adresse : elle sert à reconnaître l’aide
              apportée sur les trajets partagés.
            </p>
          </div>

          {/* Marges horaires : l'heure de l'activité n'est pas l'heure du
            trajet. Trois champs facultatifs ; vides, les valeurs par
            défaut s'appliquent. La durée de trajet est saisie, aucun
            service d'itinéraires n'est appelé. */}
          <div>
            <p className="text-sm font-medium text-gray-700">
              Horaires de trajet
            </p>
            <p className="mt-0.5 text-sm text-gray-500">
              Laissez vide pour les valeurs habituelles.
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <div className="min-w-[8rem] flex-1">
                <label
                  htmlFor={`${idPrefix}-arrival`}
                  className="block text-xs text-gray-600"
                >
                  Arriver combien de minutes avant
                </label>
                <input
                  id={`${idPrefix}-arrival`}
                  type="number"
                  min={0}
                  max={120}
                  inputMode="numeric"
                  placeholder="10"
                  value={arrivalMargin}
                  onChange={(e) => setArrivalMargin(e.target.value)}
                  className="field-lagoon mt-1 w-full px-3 py-2 text-sm"
                />
              </div>
              <div className="min-w-[8rem] flex-1">
                <label
                  htmlFor={`${idPrefix}-travel`}
                  className="block text-xs text-gray-600"
                >
                  Durée du trajet, en minutes
                </label>
                <input
                  id={`${idPrefix}-travel`}
                  type="number"
                  min={0}
                  max={180}
                  inputMode="numeric"
                  placeholder="15"
                  value={travelMinutes}
                  onChange={(e) => setTravelMinutes(e.target.value)}
                  className="field-lagoon mt-1 w-full px-3 py-2 text-sm"
                />
              </div>
              <div className="min-w-[8rem] flex-1">
                <label
                  htmlFor={`${idPrefix}-departure`}
                  className="block text-xs text-gray-600"
                >
                  Repartir combien de minutes après
                </label>
                <input
                  id={`${idPrefix}-departure`}
                  type="number"
                  min={0}
                  max={120}
                  inputMode="numeric"
                  placeholder="10"
                  value={departureDelay}
                  onChange={(e) => setDepartureDelay(e.target.value)}
                  className="field-lagoon mt-1 w-full px-3 py-2 text-sm"
                />
              </div>
            </div>
            <RecapHoraires
              startTime={startTime}
              endTime={endTime}
              arrivalMargin={arrivalMargin}
              travelMinutes={travelMinutes}
              departureDelay={departureDelay}
            />
          </div>
        </div>
      </details>

      {error && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>
      )}

      {reservesTouches !== null && (
        <p
          role="alert"
          className="rounded-2xl bg-[#fbe3a0] p-3 text-sm font-semibold text-[var(--forest)]"
        >
          {reservesTouches > 1
            ? `${reservesTouches} familles ont réservé ces trajets : elles recevront une proposition avec le nouvel horaire. L’ancien reste valable tant qu’elles n’ont pas dit oui.`
            : 'Une famille a réservé ce trajet : elle recevra une proposition avec le nouvel horaire. L’ancien reste valable tant qu’elle n’a pas dit oui.'}{' '}
          Appuyez de nouveau sur « Enregistrer » pour confirmer.
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="w-full btn-ghost px-4 py-2 text-sm"
        >
          Annuler
        </button>
        <button
          type="submit"
          disabled={submitting || label.trim() === ''}
          className="w-full btn-lagoon px-4 py-2.5 text-sm font-semibold"
        >
          {submitting
            ? 'Enregistrement…'
            : activity
              ? 'Enregistrer'
              : 'Ajouter'}
        </button>
      </div>
    </form>
  )
}
