import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { fromBrusselsWallClock, toBrusselsWallClock } from '@/lib/trips'
import {
  LIBELLE_EVENEMENT,
  LIBELLE_GARDE,
  enregistrerFiche,
  lireFicheLocale,
} from '@/lib/fiche-trajet'

import type { Fiche, FicheEvenement } from '@/lib/fiche-trajet'
import { lectureRetard } from '@/lib/retard'

// Fiche du jour (planches 38 à 52). Chaque bouton DÉCLARE un fait au nom
// de la personne connectée : l'application ne voit pas l'enfant. Les
// étapes sont distinctes : être au rendez-vous n'est pas prendre en
// charge, remettre n'est pas arriver. Aucune position GPS.

export const Route = createFileRoute('/_authed/trajet/$id')({
  component: FicheTrajetPage,
})

// Liste fermée, identique à la contrainte trip_events_absence_motif (0037).
// Liste fermée, identique à la contrainte trip_events_appel_resultat (0039).
const RESULTATS_APPEL = [
  'Pas de réponse',
  'Message laissé',
  'Personne jointe',
] as const

const MOTIFS_ABSENCE = [
  'Enfant indisponible',
  'Changement de programme',
  'Enfant pas au rendez-vous',
  'Autre raison',
] as const

function heure(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-BE', {
    timeZone: 'Europe/Brussels',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function dateLongue(iso: string): string {
  return new Date(iso).toLocaleString('fr-BE', {
    timeZone: 'Europe/Brussels',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function FicheTrajetPage() {
  const { id } = Route.useParams()
  const [fiche, setFiche] = useState<Fiche | null>(null)
  const [horsLigne, setHorsLigne] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [erreurAction, setErreurAction] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [saisie, setSaisie] = useState<{
    kind: 'retard' | 'absence' | 'incident' | 'correction'
    corrects?: string
  } | null>(null)
  const [texte, setTexte] = useState('')
  const [eta, setEta] = useState('')
  // Planche 56 : marge d'arrivée de l'activité (0039), null si inconnue.
  const [marge, setMarge] = useState<number | null>(null)
  // Planche 91 : noter un appel tenté, résultat en liste fermée (0039).
  const [appelOuvert, setAppelOuvert] = useState(false)

  const charger = useCallback(async () => {
    const { data, error } = await supabase.rpc('trip_day_sheet', {
      p_trip: id,
    })
    if (error || !data) {
      // Réseau coupé ou serveur injoignable : dernière copie enregistrée.
      const locale = lireFicheLocale(id)
      if (locale) {
        setFiche(locale.fiche)
        setHorsLigne(locale.savedAt)
      } else {
        setErreur(error?.message ?? 'Fiche introuvable.')
      }
      return
    }
    const f = data as unknown as Fiche
    setFiche(f)
    setHorsLigne(null)
    enregistrerFiche(f)
    const { data: m } = await supabase.rpc('trip_arrival_margin', {
      p_trip: id,
    })
    setMarge(typeof m === 'number' ? m : null)
  }, [id])

  async function noterAppel(resultat: (typeof RESULTATS_APPEL)[number]) {
    setErreurAction(null)
    setEnvoi(true)
    const { error } = await supabase.rpc('note_call_attempt', {
      p_trip: id,
      p_result: resultat,
    })
    setEnvoi(false)
    if (error) setErreurAction(error.message)
    else setAppelOuvert(false)
    void charger()
  }

  useEffect(() => {
    void charger()
  }, [charger])

  async function declarer(
    kind: string,
    childId: string | null,
    options: { eta?: string; note?: string; corrects?: string } = {},
  ) {
    setErreurAction(null)
    setEnvoi(true)
    const { error } = await supabase.rpc('declare_trip_event', {
      p_trip: id,
      p_kind: kind,
      p_child: childId ?? undefined,
      p_eta: options.eta ?? undefined,
      p_note: options.note ?? undefined,
      p_corrects: options.corrects ?? undefined,
    })
    setEnvoi(false)
    if (error) setErreurAction(error.message)
    else {
      setSaisie(null)
      setTexte('')
      setEta('')
    }
    // Toujours relire l'état réel du serveur.
    void charger()
  }

  if (erreur) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm island-shell rounded-3xl p-8 text-sm">
          <p>{erreur}</p>
          <Link to="/semaine" className="mt-3 inline-block underline">
            Retour au calendrier
          </Link>
        </div>
      </main>
    )
  }
  if (!fiche) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500">Chargement…</p>
      </div>
    )
  }

  const actif = !horsLigne && fiche.status !== 'annule'
  const enfantsAffiches = fiche.children.filter(
    (c) => c.mine || fiche.driver_household,
  )
  const nomEnfant = new Map(
    fiche.children.map((c) => [c.child_id, c.first_name ?? 'Un enfant']),
  )
  const retardEnCours = [...fiche.events]
    .reverse()
    .find((e) => e.kind === 'retard' && e.active)

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-5">
        {horsLigne && (
          <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
            <strong>Hors ligne.</strong> Dernière version enregistrée le{' '}
            {dateLongue(horsLigne)}. Rien de ce qui suit n’est confirmé par le
            serveur ; aucune action n’est possible. Vous pouvez toujours
            appeler.
          </p>
        )}

        <div className="island-shell rounded-3xl p-6">
          <p className="island-kicker">Fiche du trajet</p>
          <h1 className="display-title mt-1 text-2xl font-semibold">
            {fiche.direction === 'aller' ? 'Aller' : 'Retour'} ·{' '}
            {heure(fiche.scheduled_at)}
          </h1>
          <p className="mt-1 text-sm text-gray-700">
            {dateLongue(fiche.scheduled_at)}
            <br />
            {fiche.origin_label} → {fiche.destination_label}
          </p>
          <p className="mt-2 text-sm text-gray-700">
            Conducteur : {fiche.driver_first_name ?? 'non désigné'}
            {fiche.meeting_point && (
              <>
                <br />
                Rendez-vous : {fiche.meeting_point}
              </>
            )}
          </p>
          {fiche.status === 'annule' && (
            <p className="mt-3 rounded-md bg-gray-100 p-3 text-sm">
              Trajet annulé. L’historique reste consultable.
            </p>
          )}
          {retardEnCours?.eta && (
            <p className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
              Retard annoncé par{' '}
              {retardEnCours.actor_first_name ?? 'le conducteur'} : nouvelle
              heure estimée {heure(retardEnCours.eta)}. C’est une estimation,
              pas un engagement.
            </p>
          )}
        </div>

        {fiche.agreements.length > 0 && (
          <div className="island-shell rounded-3xl p-6 text-sm">
            <h2 className="text-base font-semibold">Ce qui a été convenu</h2>
            {fiche.agreements.map((a) => (
              <dl key={a.request_id} className="mt-3 space-y-1">
                <div>
                  <dt className="text-xs text-gray-500">Prise en charge</dt>
                  <dd>
                    {a.pickup_label}, {heure(a.pickup_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Arrivée</dt>
                  <dd>{a.dropoff_label}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">
                    Adulte qui reçoit l’enfant
                  </dt>
                  <dd>{a.receiver_name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">
                    Plan de secours, en cas d’urgence ou de retard
                  </dt>
                  <dd className="font-medium">{a.emergency}</dd>
                </div>
              </dl>
            ))}
          </div>
        )}

        <div className="island-shell rounded-3xl p-6">
          <h2 className="text-base font-semibold">Enfants à bord</h2>
          {enfantsAffiches.length === 0 && (
            <p className="mt-2 text-sm text-gray-500">
              Aucun de vos enfants sur ce trajet.
            </p>
          )}
          <ul className="mt-3 space-y-4">
            {enfantsAffiches.map((c) => (
              <li
                key={c.child_id}
                className="rounded-2xl border border-gray-200 p-4"
              >
                <p className="text-sm font-semibold">
                  {c.first_name ?? 'Un enfant'}
                  {c.booster ? ' · rehausseur' : ''}
                </p>
                <p className="mt-0.5 text-sm text-gray-700">
                  Responsable maintenant :{' '}
                  <strong>{LIBELLE_GARDE[c.custody]}</strong>
                </p>
                {/* L'enfant du foyer conducteur reste avec son propre parent :
                    pas de transfert à déclarer, seulement l'arrivée. */}
                {actif && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {c.custody === 'famille' &&
                      !(c.mine && fiche.driver_household) &&
                      (fiche.i_am_driver || c.mine) && (
                        <button
                          type="button"
                          disabled={envoi}
                          onClick={() =>
                            void declarer('prise_en_charge', c.child_id)
                          }
                          className="btn-lagoon px-3 py-1.5 text-sm font-semibold"
                        >
                          {fiche.i_am_driver
                            ? 'J’ai pris l’enfant en charge'
                            : 'J’ai confié l’enfant au conducteur'}
                        </button>
                      )}
                    {c.custody === 'conducteur' && fiche.i_am_driver && (
                      <button
                        type="button"
                        disabled={envoi}
                        onClick={() =>
                          void declarer('remise_declaree', c.child_id)
                        }
                        className="btn-lagoon px-3 py-1.5 text-sm font-semibold"
                      >
                        J’ai remis l’enfant
                      </button>
                    )}
                    {c.custody === 'conducteur' &&
                      c.mine &&
                      !fiche.driver_household && (
                        <button
                          type="button"
                          disabled={envoi}
                          onClick={() =>
                            void declarer('remise_confirmee', c.child_id)
                          }
                          className="btn-lagoon px-3 py-1.5 text-sm font-semibold"
                        >
                          J’ai bien reçu l’enfant
                        </button>
                      )}
                    {c.custody !== 'conducteur' &&
                      (c.mine || fiche.driver_household) && (
                        <button
                          type="button"
                          disabled={envoi}
                          onClick={() =>
                            void declarer('arrivee_finale', c.child_id)
                          }
                          className="btn-ghost px-3 py-1.5 text-sm"
                        >
                          Arrivé à destination
                        </button>
                      )}
                  </div>
                )}
                {c.custody === 'conducteur' && (
                  <p className="mt-2 text-xs text-gray-500">
                    Tant que la famille n’a pas confirmé la remise, le
                    conducteur reste responsable. Une remise déclarée seule
                    reste « à confirmer ».
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>

        {actif && (
          <div className="island-shell rounded-3xl p-6">
            <h2 className="text-base font-semibold">Pendant le trajet</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={envoi}
                onClick={() => void declarer('arrive_rdv', null)}
                className="btn-ghost px-3 py-1.5 text-sm"
              >
                Je suis au rendez-vous
              </button>
              {fiche.driver_household && (
                <button
                  type="button"
                  onClick={() => setSaisie({ kind: 'retard' })}
                  className="btn-ghost px-3 py-1.5 text-sm"
                >
                  Annoncer un retard
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setTexte('')
                  setSaisie({ kind: 'absence' })
                }}
                className="btn-ghost px-3 py-1.5 text-sm"
              >
                Quelqu’un est absent
              </button>
              <button
                type="button"
                onClick={() => setSaisie({ kind: 'incident' })}
                className="rounded-md border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700"
              >
                Incident
              </button>
              <button
                type="button"
                onClick={() => setAppelOuvert(!appelOuvert)}
                aria-expanded={appelOuvert}
                className="btn-ghost px-3 py-1.5 text-sm"
              >
                J’ai tenté d’appeler
              </button>
            </div>
            {appelOuvert && (
              <div className="mt-3 rounded-md border border-gray-200 p-3">
                <p className="text-sm text-gray-700">
                  Résultat de l’appel (noté au journal, les autres adultes du
                  trajet sont prévenus) :
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {RESULTATS_APPEL.map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={envoi}
                      onClick={() => void noterAppel(r)}
                      className="btn-ghost px-3 py-1.5 text-sm"
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <p className="mt-3 text-xs text-gray-500">
              Une absence ne change jamais l’adulte responsable : on attend, on
              appelle, on contacte l’adulte de secours. Si l’enfant est déjà à
              bord, le trajet ne peut pas être annulé ; convenez d’un lieu sûr.
              Urgence :{' '}
              <a href="tel:112" className="underline">
                112
              </a>
              .
            </p>

            {saisie && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void declarer(saisie.kind, null, {
                    note: texte,
                    // Heure saisie = heure bruxelloise, le jour du trajet.
                    eta:
                      saisie.kind === 'retard' && eta
                        ? fromBrusselsWallClock({
                            ...toBrusselsWallClock(
                              new Date(fiche.scheduled_at),
                            ),
                            hh: Number(eta.split(':')[0]),
                            mm: Number(eta.split(':')[1]),
                          }).toISOString()
                        : undefined,
                    corrects: saisie.corrects,
                  })
                }}
                className="mt-4 space-y-3 rounded-md border border-gray-200 p-4"
              >
                <p className="text-sm font-medium">
                  {saisie.kind === 'retard'
                    ? 'Annoncer un retard'
                    : saisie.kind === 'absence'
                      ? 'Signaler une absence'
                      : saisie.kind === 'incident'
                        ? 'Signaler un incident'
                        : 'Corriger le journal'}
                </p>
                {saisie.kind === 'retard' && (
                  <label className="block text-sm text-gray-700">
                    Nouvelle heure estimée
                    <input
                      type="time"
                      required
                      value={eta}
                      onChange={(e) => setEta(e.target.value)}
                      className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
                    />
                    <LectureDuRetard
                      direction={fiche.direction}
                      prevu={fiche.scheduled_at}
                      eta={eta}
                      marge={marge}
                    />
                  </label>
                )}
                {saisie.kind === 'absence' ? (
                  // Motif fermé (dossier RGPD, planche 60) : un texte libre
                  // invite à écrire « malade », donnée de santé.
                  <label className="block text-sm text-gray-700">
                    Motif
                    <select
                      required
                      value={texte}
                      onChange={(e) => setTexte(e.target.value)}
                      className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
                    >
                      <option value="">Choisir…</option>
                      {MOTIFS_ABSENCE.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="block text-sm text-gray-700">
                    {saisie.kind === 'retard'
                      ? 'Précision (facultatif)'
                      : 'Ce qui se passe'}
                    <input
                      required={saisie.kind !== 'retard'}
                      value={texte}
                      maxLength={500}
                      onChange={(e) => setTexte(e.target.value)}
                      className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
                    />
                    <span className="mt-1 block text-xs text-gray-500">
                      Pas d’information médicale ni de diagnostic : décrivez
                      seulement ce qui se passe pour le trajet.
                    </span>
                  </label>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSaisie(null)}
                    className="w-full btn-ghost px-3 py-2 text-sm"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={envoi}
                    className="w-full btn-lagoon px-3 py-2 text-sm font-semibold"
                  >
                    Envoyer
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {erreurAction && (
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {erreurAction}
          </p>
        )}

        <Chronologie
          evenements={fiche.events}
          nomEnfant={nomEnfant}
          actif={actif}
          onCorriger={(e) => {
            setSaisie({ kind: 'correction', corrects: e.id })
            setTexte('')
          }}
        />

        <p className="text-center text-sm">
          <Link
            to="/signaler"
            search={{ trajet: fiche.id }}
            className="text-gray-600 underline"
          >
            Signaler un problème sur ce trajet
          </Link>
        </p>
      </div>
    </main>
  )
}

// Planche 56 : dans la marge ou hors marge, dit en toutes lettres.
function LectureDuRetard({
  direction,
  prevu,
  eta,
  marge,
}: {
  direction: 'aller' | 'retour'
  prevu: string
  eta: string
  marge: number | null
}) {
  if (!/^\d{2}:\d{2}$/.test(eta)) return null
  const [hh, mm] = eta.split(':').map(Number)
  const etaIso = fromBrusselsWallClock({
    ...toBrusselsWallClock(new Date(prevu)),
    hh,
    mm,
  }).toISOString()
  const lecture = lectureRetard(direction, prevu, etaIso, marge)
  if (!lecture) return null
  return (
    <span
      className={`mt-2 block rounded-md p-2 text-xs font-normal ${lecture.horsMarge ? 'bg-amber-50 text-amber-900' : 'bg-teal-50 text-teal-900'}`}
    >
      {lecture.texte}
    </span>
  )
}

function Chronologie({
  evenements,
  nomEnfant,
  actif,
  onCorriger,
}: {
  evenements: Array<FicheEvenement>
  nomEnfant: Map<string, string>
  actif: boolean
  onCorriger: (e: FicheEvenement) => void
}) {
  return (
    <div className="island-shell rounded-3xl p-6">
      <h2 className="text-base font-semibold">Journal du trajet</h2>
      <p className="mt-1 text-xs text-gray-500">
        Chaque ligne est déclarée par la personne nommée. Rien n’est effacé :
        une erreur se corrige par une nouvelle ligne.
      </p>
      {evenements.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500">Rien n’est encore déclaré.</p>
      ) : (
        <ol className="mt-3 space-y-2">
          {evenements.map((e) => (
            <li
              key={e.id}
              className={`text-sm ${e.active ? '' : 'text-gray-400 line-through'}`}
            >
              <span className="tabular-nums">{heure(e.occurred_at)}</span> ·{' '}
              {LIBELLE_EVENEMENT[e.kind] ?? e.kind}
              {e.child_id && ` · ${nomEnfant.get(e.child_id) ?? 'un enfant'}`}
              {' · '}
              {e.actor_first_name ?? 'un adulte'}
              {e.eta && ` · estimé ${heure(e.eta)}`}
              {e.note && (
                <span className="block text-gray-600">« {e.note} »</span>
              )}
              {actif && e.active && e.kind !== 'correction' && (
                <button
                  type="button"
                  onClick={() => onCorriger(e)}
                  className="ml-2 text-xs text-gray-500 underline"
                >
                  Signaler une erreur
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
