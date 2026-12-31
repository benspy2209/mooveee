import { useCallback, useEffect, useState } from 'react'
import { CarteTrajet } from '@/components/CarteTrajet'
import { InviterRappel } from '@/components/InviterRappel'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import { periodeDe } from '@/lib/vacances'
import { chargerVacances } from '@/components/Vacances'
import { ReponsesBesoin } from '@/components/ReponsesBesoin'
import { FicheEchange } from '@/components/FicheEchange'
import { fromBrusselsWallClock, toBrusselsWallClock } from '@/lib/trips'
import {
  LIBELLE_EVENEMENT,
  LIBELLE_GARDE,
  enregistrerFiche,
  etapesDuJour,
  libelleAccueil,
  libelleBoutonDepot,
  lieuxAffiches,
  lireFicheLocale,
  liensItineraire,
  lienTelephone,
  remisesFaites,
} from '@/lib/fiche-trajet'

import type { Fiche, FicheEvenement } from '@/lib/fiche-trajet'
import { lectureRetard } from '@/lib/retard'
import {
  CalendarDays,
  Check,
  ChevronDown,
  Handshake,
  Heart,
  Navigation,
  Clock3,
  Flag,
  MapPin,
  PhoneCall,
  KeyRound,
  ShieldAlert,
  TriangleAlert,
  UserRound,
  UserX,
} from 'lucide-react'
import {
  CarteVedette,
  IconeStatut,
  LigneBouton,
  LigneCarte,
  Pastille,
  TitreEcran,
} from '@/components/ui-mooveee'
import { messageErreur } from '@/lib/erreurs'
import { BoutonJeNePeuxPlus, SuiviRemplacement } from '@/components/Desistement'
import { SuivreEnDirect } from '@/components/NiveauNotifications'
import { LienAssurance, QuiVientChercher } from '@/components/Confiance'
import { PictoDepot, PictoJourJ } from '@/components/Pictos'
import { ProposerTourDeRole } from '@/components/TourDeRole'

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

// Retour du 30/12 (0076) : ce que la fiche unique ajoute à trip_day_sheet.
interface Extras {
  rdv: { label: string; lat: number | null; lng: number | null } | null
  need_id: string | null
  need_status: 'recherche' | 'trouve' | 'confirme' | 'annule' | null
  family_trip_id: string | null
  offer_id: string | null
  handover_code: string | null
  first_time: boolean | null
  validated_hub: string | null
  partners: Array<{
    first_name: string | null
    phone: string | null
    role: 'parent' | 'conducteur'
  }>
  thanks_sent: boolean
  thanks_received: Array<{ first_name: string | null; body: string }>
}

function FicheTrajetPage() {
  const { id } = Route.useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [fiche, setFiche] = useState<Fiche | null>(null)
  const [extras, setExtras] = useState<Extras | null>(null)
  const [enVacances, setEnVacances] = useState(false)
  const [itineraireOuvert, setItineraireOuvert] = useState(false)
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
  // Parcours simplifié du 29/12 : les imprévus derrière « Un problème ? ».
  const [problemeOuvert, setProblemeOuvert] = useState(false)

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
        setErreur(messageErreur(error))
      }
      return
    }
    const f = data as unknown as Fiche
    // A1 (retour du 30/12) : un trajet = une seule fiche. Le trajet d'une
    // famille couvert par un conducteur s'ouvre sur la fiche partagée.
    if (f.covered_by_trip_id) {
      void navigate({
        to: '/trajet/$id',
        params: { id: f.covered_by_trip_id },
        replace: true,
      })
      return
    }
    setFiche(f)
    setHorsLigne(null)
    enregistrerFiche(f)
    const { data: x } = await supabase.rpc('trip_fiche_extras', { p_trip: id })
    setExtras((x as unknown as Extras | null) ?? null)
    const { data: m } = await supabase.rpc('trip_arrival_margin', {
      p_trip: id,
    })
    setMarge(typeof m === 'number' ? m : null)
  }, [id, navigate])

  // B6 : un trajet du foyer tombé en vacances n'a pas d'étapes.
  useEffect(() => {
    if (!user || !fiche?.driver_household) return
    const etat = { actif: true }
    void (async () => {
      const { data: foyer } = await supabase
        .from('household_members')
        .select('household_id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()
      if (!foyer) return
      const vac = await chargerVacances(foyer.household_id).catch(() => [])
      if (etat.actif) setEnVacances(periodeDe(fiche.scheduled_at, vac) !== null)
    })()
    return () => {
      etat.actif = false
    }
  }, [user, fiche?.driver_household, fiche?.scheduled_at])

  async function noterAppel(resultat: (typeof RESULTATS_APPEL)[number]) {
    setErreurAction(null)
    setEnvoi(true)
    const { error } = await supabase.rpc('note_call_attempt', {
      p_trip: id,
      p_result: resultat,
    })
    setEnvoi(false)
    if (error) setErreurAction(messageErreur(error))
    else setAppelOuvert(false)
    void charger()
  }

  useEffect(() => {
    void charger()
  }, [charger])

  // Document unique (C), décision de Stéphane du 24/12 : rien ne se
  // déclare avant le jour du trajet (boutons masqués, la base refuse aussi,
  // 0046), et une arrivée ou une prise en charge plus de 15 min avant
  // l'heure demande une confirmation.
  const [aConfirmer, setAConfirmer] = useState<{
    kind: string
    childId: string | null
  } | null>(null)

  function demander(kind: string, childId: string | null) {
    if (
      fiche &&
      (kind === 'arrive_rdv' || kind === 'prise_en_charge') &&
      Date.now() < new Date(fiche.scheduled_at).getTime() - 15 * 60_000
    ) {
      setAConfirmer({ kind, childId })
      return
    }
    void declarer(kind, childId)
  }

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
    if (error) setErreurAction(messageErreur(error))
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
  const jourBxl = (d: Date) =>
    d.toLocaleDateString('en-CA', { timeZone: 'Europe/Brussels' })
  const avantLeJour =
    jourBxl(new Date()) < jourBxl(new Date(fiche.scheduled_at))
  const bloque = envoi || avantLeJour
  const enfantsAffiches = fiche.children.filter(
    (c) => c.mine || fiche.driver_household,
  )
  const nomEnfant = new Map(
    fiche.children.map((c) => [c.child_id, c.first_name ?? 'Un enfant']),
  )
  const retardEnCours = [...fiche.events]
    .reverse()
    .find((e) => e.kind === 'retard' && e.active)

  const vacancesSansConducteur = enVacances && !fiche.driver_first_name
  const etapes = etapesDuJour(fiche, { vacances: enVacances })
  const arriveDeclaree = fiche.events.some(
    (e) => e.kind === 'arrive_rdv' && e.active,
  )
  // A2 : le rendez-vous a toujours un nom, jamais « le point du cercle ».
  const rdvLabel = extras?.rdv?.label ?? fiche.meeting_point
  const itineraire = extras?.rdv
    ? liensItineraire(extras.rdv.lat, extras.rdv.lng, extras.rdv.label)
    : liensItineraire(
        fiche.meeting_point_lat,
        fiche.meeting_point_lng,
        fiche.meeting_point,
      )
  const partenaires = extras?.partners ?? []
  const contacts = fiche.contacts ?? []
  const remises = fiche.driver_household ? [] : remisesFaites(fiche)
  const enRecherche =
    fiche.driver_household &&
    !fiche.driver_first_name &&
    fiche.status !== 'annule' &&
    (extras?.need_status === 'recherche' || extras?.need_status === 'trouve')
  const aOrganiser =
    fiche.driver_household &&
    !fiche.driver_first_name &&
    fiche.status !== 'annule' &&
    !enRecherche &&
    !vacancesSansConducteur &&
    fiche.children.some((c) => c.mine) &&
    new Date(fiche.scheduled_at).getTime() > Date.now()
  const nomContact = (c: (typeof contacts)[number]) =>
    c.first_name ?? (c.role === 'conducteur' ? 'le conducteur' : 'le parent')

  const Direction = fiche.direction === 'aller' ? 'Aller' : 'Retour'
  const classeAction = 'btn-lagoon px-4 py-2 text-sm font-semibold'

  return (
    <main className="min-h-screen px-4 py-6">
      <div className="mx-auto w-full max-w-lg space-y-4">
        {horsLigne && (
          <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
            <strong>Hors ligne.</strong> Dernière version enregistrée le{' '}
            {dateLongue(horsLigne)}. Rien de ce qui suit n’est confirmé par le
            serveur ; aucune action n’est possible. Vous pouvez toujours
            appeler.
          </p>
        )}

        <TitreEcran
          titre={
            <>
              {Direction} · {heure(fiche.scheduled_at)}
            </>
          }
          sousTitre="Fiche du trajet"
        />

        <CarteVedette
          etiquette={
            fiche.status === 'annule'
              ? 'Annulé'
              : retardEnCours?.eta
                ? 'Retard annoncé'
                : Direction
          }
          teinteEtiquette={
            fiche.status === 'annule' || retardEnCours?.eta ? 'peche' : 'menthe'
          }
        >
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[var(--peche)]">
              <PictoJourJ className="h-10 w-10" />
            </span>
            <div className="min-w-0 border-l-2 border-[var(--forest)]/40 pl-4">
              <p className="text-lg font-bold leading-snug text-[var(--forest)]">
                {lieuxAffiches(fiche).depart} → {lieuxAffiches(fiche).arrivee}
              </p>
              <p className="mt-1 flex items-center gap-2 text-sm text-gray-700">
                <CalendarDays aria-hidden className="h-4 w-4 shrink-0" />
                {dateLongue(fiche.scheduled_at)}
              </p>
            </div>
          </div>
          {fiche.status === 'annule' && (
            <p className="mt-4 rounded-xl bg-gray-100 p-3 text-sm">
              Trajet annulé. L’historique reste consultable.
            </p>
          )}
          {retardEnCours?.eta && (
            <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              Retard annoncé par{' '}
              {retardEnCours.actor_first_name ?? 'le conducteur'} : nouvelle
              heure estimée {heure(retardEnCours.eta)}. C’est une estimation,
              pas un engagement.
            </p>
          )}
        </CarteVedette>

        {/* C2 (retour du 30/12) : rendez-vous → activité par les rues. */}
        {!horsLigne && !vacancesSansConducteur && fiche.status !== 'annule' && (
          <CarteTrajet tripId={fiche.id} />
        )}

        {/* Lot 17 (étape 2) : tour de rôle depuis un trajet régulier, haut
            de fiche pour être trouvé (retour client du 29/12). */}
        <ProposerTourDeRole tripId={id} />

        {/* Parcours simplifié du 29/12, point 3 : avant le jour, seulement
            qui, où, quand. Le jour même, un grand bouton et « Un problème ? ». */}
        {vacancesSansConducteur && (
          <p className="rounded-2xl bg-[var(--carte)] p-4 text-base font-semibold text-[var(--forest)]">
            Pas de cours (vacances)
          </p>
        )}

        {!vacancesSansConducteur && (
          <LigneCarte
            icone={UserRound}
            teinte="menthe"
            titre={
              fiche.i_am_driver
                ? 'Vous conduisez'
                : fiche.driver_first_name
                  ? `Conduit par ${fiche.driver_first_name}`
                  : 'Conducteur : pas encore trouvé'
            }
            sousTitre={
              <>
                Rendez-vous : {rdvLabel ?? 'à convenir par écrit'}
                {extras?.validated_hub && !fiche.driver_household && (
                  <span className="block text-xs">
                    Membre du cercle {extras.validated_hub}, validé par son
                    responsable
                  </span>
                )}
              </>
            }
            statut={fiche.driver_first_name ? 'ok' : 'attente'}
            libelleStatut={fiche.driver_first_name ? 'confirmé' : 'à organiser'}
          />
        )}

        {/* A1 : tant qu'il y a des réponses, elles sont ici, avec Accepter. */}
        {enRecherche && (
          <section className="space-y-3">
            <ReponsesBesoin
              tripId={fiche.id}
              heureRdv={heure(fiche.scheduled_at)}
              direction={fiche.direction}
              onAccepte={(driverTrip) => {
                if (driverTrip)
                  void navigate({
                    to: '/trajet/$id',
                    params: { id: driverTrip },
                  })
                else void charger()
              }}
            />
            {extras.need_status === 'recherche' && (
              <p className="rounded-2xl bg-[#fdf3e1] p-4 text-sm text-gray-800">
                <strong>Recherche en cours.</strong> Vos cercles sont prévenus,
                vous recevrez une notification dès qu’une famille peut conduire.
              </p>
            )}
          </section>
        )}
        {aOrganiser && (
          <Link
            to="/trouver"
            search={{ trajet: fiche.id }}
            className="block btn-lagoon px-4 py-3 text-center text-base font-semibold no-underline"
          >
            Trouver quelqu’un
          </Link>
        )}

        {/* G1 : premier trajet ensemble, remise en main propre ; code de
            remise des deux côtés, seulement après l'acceptation. */}
        {extras?.first_time && extras.handover_code && (
          <div className="flex gap-3 rounded-2xl border-[1.5px] border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <Handshake aria-hidden className="h-6 w-6 shrink-0" />
            <p>
              <strong className="block">Remise en main propre</strong>
              C’est votre premier trajet ensemble : le parent est présent au
              rendez-vous et confie lui-même l’enfant.
            </p>
          </div>
        )}
        {extras?.handover_code && (
          <div className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-center">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
              Code de remise
            </p>
            <p
              className="mt-1 text-3xl font-bold tracking-[0.4em] text-[var(--forest)]"
              aria-label={`Code ${extras.handover_code.split('').join(' ')}`}
            >
              {extras.handover_code}
            </p>
            <p className="mt-2 text-sm text-gray-700">
              {fiche.driver_household
                ? 'Le parent vous demandera « Ton code ? » au rendez-vous : donnez-lui ce code.'
                : 'Au rendez-vous, demandez « Ton code ? » : le conducteur doit vous donner ce code. Sinon, ne confiez pas votre enfant.'}{' '}
              Un nouveau code à chaque trajet.
            </p>
          </div>
        )}

        {/* A5 : après l'accord, l'autre parent et trois boutons. */}
        {partenaires.length > 0 ? (
          <section className="space-y-2 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4">
            {/* Côté famille, le conducteur est déjà nommé plus haut. */}
            {fiche.driver_household && (
              <p className="text-sm font-bold text-[var(--forest)]">
                Parent :{' '}
                {partenaires.map((p) => p.first_name ?? 'parent').join(', ')}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {partenaires
                .filter((p) => p.phone)
                .map((p) => (
                  <a
                    key={p.phone}
                    href={lienTelephone(p.phone ?? '')}
                    className="btn-lagoon inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold no-underline"
                  >
                    <PhoneCall aria-hidden className="h-4 w-4" />
                    Appeler {p.first_name ?? ''}
                  </a>
                ))}
              {itineraire && (
                <button
                  type="button"
                  aria-expanded={itineraireOuvert}
                  onClick={() => setItineraireOuvert(!itineraireOuvert)}
                  className="btn-ghost inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold"
                >
                  <MapPin aria-hidden className="h-4 w-4" />
                  Itinéraire
                </button>
              )}
            </div>
            {extras?.offer_id && (
              <FicheEchange
                offerId={extras.offer_id}
                avec={partenaires[0].first_name}
              />
            )}
          </section>
        ) : (
          (itineraire || contacts.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {itineraire && (
                <button
                  type="button"
                  aria-expanded={itineraireOuvert}
                  onClick={() => setItineraireOuvert(!itineraireOuvert)}
                  className="btn-ghost inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold"
                >
                  <MapPin aria-hidden className="h-4 w-4" />
                  Itinéraire
                </button>
              )}
              {contacts.map((c) => (
                <a
                  key={c.phone}
                  href={lienTelephone(c.phone)}
                  className="btn-lagoon inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold no-underline"
                >
                  <PhoneCall aria-hidden className="h-4 w-4" />
                  Appeler {nomContact(c)}
                </a>
              ))}
            </div>
          )
        )}
        {itineraire && itineraireOuvert && (
          <div
            role="group"
            aria-label={`Itinéraire vers ${rdvLabel ?? 'le rendez-vous'}`}
            className="flex flex-wrap gap-2 rounded-2xl bg-[var(--carte)] p-3"
          >
            {(
              [
                ['Waze', itineraire.waze],
                ['Google Maps', itineraire.google],
                ['Plans', itineraire.plans],
                ['Autre application', itineraire.geo],
              ] as const
            ).map(([nom, href]) => (
              <a
                key={nom}
                href={href}
                target={href.startsWith('geo:') ? undefined : '_blank'}
                rel="noopener noreferrer"
                className="btn-ghost inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold no-underline"
              >
                <Navigation aria-hidden className="h-4 w-4" />
                {nom}
              </a>
            ))}
          </div>
        )}

        {/* G3 : à la remise, qui et quand ; puis un merci, sans note. */}
        {remises.map((r) => (
          <div
            key={r.childId}
            className="rounded-2xl bg-[var(--menthe)] p-4 text-[var(--forest)]"
          >
            <p className="flex items-center gap-2 text-lg font-bold">
              <Check aria-hidden className="h-5 w-5" />
              {r.prenom} est bien arrivé(e)
            </p>
            <p className="text-sm">
              Remis(e){r.par ? ` par ${r.par}` : ''} à {heure(r.heure)}
            </p>
          </div>
        ))}
        {remises.length > 0 &&
          fiche.driver_first_name &&
          extras &&
          !extras.thanks_sent && (
            <DireMerci
              tripId={fiche.id}
              prenom={fiche.driver_first_name}
              onEnvoye={() => void charger()}
            />
          )}
        {extras?.thanks_sent && (
          <>
            <p className="rounded-2xl bg-[var(--carte)] p-3 text-sm text-gray-700">
              Merci envoyé à {fiche.driver_first_name ?? 'la famille'}.
            </p>
            {/* G5 : le meilleur moment pour inviter, juste après le merci. */}
            <InviterRappel texte="Ça a marché ! D’autres parents de l’école ou du club pourraient en profiter. Inviter des parents ?" />
          </>
        )}
        {(extras?.thanks_received ?? []).map((t, i) => (
          <p
            key={i}
            className="flex gap-2 rounded-2xl bg-[var(--peche-douce)] p-3 text-sm text-[var(--forest)]"
          >
            <Heart aria-hidden className="h-4 w-4 shrink-0" />
            <span>
              <strong>{t.first_name ?? 'Une famille'} vous dit merci</strong> :
              « {t.body} »
            </span>
          </p>
        ))}

        {/* Lot 8 (étape 2) : qui vient chercher l'enfant, après réservation. */}
        {!fiche.i_am_driver && fiche.driver_card && (
          <QuiVientChercher
            prenom={fiche.driver_first_name}
            carte={fiche.driver_card}
          />
        )}

        {fiche.agreements.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[var(--forest)]">
              Ce qui a été convenu
            </h2>
            {fiche.agreements.map((a) => (
              <div
                key={a.request_id}
                className="space-y-2 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm"
              >
                <dl className="space-y-2">
                  <div className="flex items-start gap-3">
                    <Pastille icone={MapPin} teinte="menthe" taille="sm" />
                    <div>
                      <dt className="text-xs text-gray-500">Prise en charge</dt>
                      <dd className="font-semibold text-[var(--forest)]">
                        {a.pickup_label}, {heure(a.pickup_at)}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Pastille icone={Flag} teinte="menthe" taille="sm" />
                    <div>
                      <dt className="text-xs text-gray-500">Arrivée</dt>
                      <dd className="font-semibold text-[var(--forest)]">
                        {a.dropoff_label}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Pastille icone={UserRound} teinte="menthe" taille="sm" />
                    <div>
                      <dt className="text-xs text-gray-500">À l’arrivée</dt>
                      <dd className="font-semibold text-[var(--forest)]">
                        {libelleAccueil(a)}
                      </dd>
                    </div>
                  </div>
                  {a.family_password && (
                    <div className="flex items-start gap-3 rounded-xl bg-[var(--peche-douce)] p-2">
                      <Pastille icone={KeyRound} teinte="peche" taille="sm" />
                      <div>
                        <dt className="text-xs text-gray-500">
                          Mot de passe de la famille (l’enfant vous le
                          demandera)
                        </dt>
                        <dd className="text-base font-bold text-[var(--forest)]">
                          {a.family_password}
                        </dd>
                      </div>
                    </div>
                  )}
                  <div className="flex items-start gap-3">
                    <Pastille icone={ShieldAlert} teinte="peche" taille="sm" />
                    <div>
                      <dt className="text-xs text-gray-500">
                        Plan de secours, en cas d’urgence ou de retard
                      </dt>
                      <dd className="font-bold text-[var(--forest)]">
                        {a.emergency}
                      </dd>
                    </div>
                  </div>
                </dl>
              </div>
            ))}
          </section>
        )}

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-[var(--forest)]">Enfants</h2>
          {enfantsAffiches.length === 0 && (
            <p className="text-sm text-gray-500">
              Aucun de vos enfants sur ce trajet.
            </p>
          )}
          {enfantsAffiches.map((c) => (
            <LigneCarte
              key={c.child_id}
              initiale={(c.first_name ?? 'U').slice(0, 1).toUpperCase()}
              teinte="peche"
              titre={`${c.first_name ?? 'Un enfant'}${c.booster ? ' · rehausseur' : ''}`}
              sousTitre={
                avantLeJour ? null : (
                  <>
                    Responsable maintenant :{' '}
                    <strong>{LIBELLE_GARDE[c.custody]}</strong>
                  </>
                )
              }
              actif={c.custody === 'conducteur'}
              statut={c.custody === 'conducteur' ? 'info' : undefined}
              libelleStatut="avec le conducteur"
            />
          ))}
        </section>

        {actif && avantLeJour && !vacancesSansConducteur && (
          <p className="rounded-2xl bg-[var(--carte)] p-4 text-sm text-gray-700">
            Ce trajet a lieu le {dateLongue(fiche.scheduled_at)}. Le jour même,
            un seul bouton vous guidera : à bord, puis remis.
          </p>
        )}

        {actif && !avantLeJour && !vacancesSansConducteur && (
          <section aria-label="Étape du trajet" className="space-y-3">
            {aConfirmer && (
              <div
                role="alertdialog"
                aria-label="Confirmer la déclaration"
                className="space-y-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900"
              >
                <p>
                  Le trajet est prévu à {heure(fiche.scheduled_at)}, il est{' '}
                  {heure(new Date().toISOString())}. Vous déclarez plus de 15
                  minutes avant l’heure : est-ce bien le cas ?
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={envoi}
                    onClick={() => {
                      const a = aConfirmer
                      setAConfirmer(null)
                      void declarer(a.kind, a.childId)
                    }}
                    className={classeAction}
                  >
                    Oui, confirmer
                  </button>
                  <button
                    type="button"
                    onClick={() => setAConfirmer(null)}
                    className="btn-ghost px-4 py-2 text-sm"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            )}
            {fiche.i_am_driver &&
              !arriveDeclaree &&
              etapes.some((e) => e.kind === 'prise_en_charge') && (
                <button
                  type="button"
                  disabled={bloque}
                  onClick={() => demander('arrive_rdv', null)}
                  className="btn-ghost inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold"
                >
                  <MapPin aria-hidden className="h-4 w-4" />
                  Je suis au rendez-vous
                </button>
              )}
            {etapes.map((e) => {
              const depot =
                e.kind === 'remise_declaree'
                  ? libelleBoutonDepot(
                      fiche.agreements.find((a) => a.child_id === e.childId),
                    )
                  : null
              return (
                <button
                  key={`${e.childId}-${e.kind}`}
                  type="button"
                  disabled={bloque}
                  onClick={() => demander(e.kind, e.childId)}
                  className="btn-lagoon block w-full px-5 py-5 text-center text-xl font-bold"
                >
                  {e.kind === 'remise_declaree' && (
                    <PictoDepot className="mr-2 inline h-8 w-8 align-middle" />
                  )}
                  {e.libelle}
                  {depot && depot !== 'Enfant déposé' && (
                    <span className="mt-1 block text-sm font-normal">
                      {depot}
                    </span>
                  )}
                </button>
              )
            })}
            {etapes.length > 0 && (
              <p className="px-1 text-xs text-gray-500">
                Un seul geste suffit. Les autres adultes du trajet sont prévenus
                aussitôt.
              </p>
            )}
          </section>
        )}

        <SuiviRemplacement
          key={`suivi-${fiche.driver_first_name ?? ''}`}
          tripId={id}
        />

        {actif && (
          <section className="space-y-3">
            <button
              type="button"
              aria-expanded={problemeOuvert}
              onClick={() => setProblemeOuvert(!problemeOuvert)}
              className="flex w-full items-center justify-center gap-2 btn-ghost px-4 py-3 text-base font-semibold"
            >
              Un problème ?
              <ChevronDown
                aria-hidden
                className={`h-5 w-5 ${problemeOuvert ? 'rotate-180' : ''}`}
              />
            </button>
            {problemeOuvert && (
              <div className="space-y-3">
                {/* Tests du 25/12 : chaque geste n'apparaît qu'à qui il
                    concerne, et seulement le jour du trajet. */}
                {!avantLeJour && fiche.driver_household && (
                  <LigneBouton
                    icone={Clock3}
                    teinte="soleil"
                    titre="J’ai du retard"
                    onClick={() => setSaisie({ kind: 'retard' })}
                  />
                )}
                {!avantLeJour && fiche.driver_household && (
                  <LigneBouton
                    icone={UserX}
                    teinte="creme"
                    titre="L’enfant n’est pas là"
                    onClick={() => {
                      setTexte('')
                      setSaisie({ kind: 'absence' })
                    }}
                  />
                )}
                {fiche.i_am_driver &&
                  new Date(fiche.scheduled_at).getTime() >
                    Date.now() - 3600_000 && (
                    <BoutonJeNePeuxPlus
                      tripId={id}
                      libelle="Je ne peux plus conduire"
                      onFait={() => void charger()}
                    />
                  )}
                {!avantLeJour && (
                  <LigneBouton
                    icone={TriangleAlert}
                    teinte="blanc"
                    titre="Incident"
                    statut="alerte"
                    libelleStatut="à signaler"
                    onClick={() => setSaisie({ kind: 'incident' })}
                  />
                )}
                {!avantLeJour && (
                  <LigneBouton
                    icone={PhoneCall}
                    teinte="menthe"
                    titre="J’ai tenté d’appeler"
                    onClick={() => setAppelOuvert(!appelOuvert)}
                    droite={
                      <ChevronDown
                        aria-hidden
                        className={`h-5 w-5 ${appelOuvert ? 'rotate-180' : ''}`}
                      />
                    }
                  />
                )}
                {!avantLeJour && appelOuvert && (
                  <div
                    role="group"
                    aria-label="Résultat de l’appel"
                    className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4"
                  >
                    <p className="text-sm text-gray-700">
                      Résultat de l’appel (noté au journal, les autres adultes
                      du trajet sont prévenus) :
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
                {contacts.map((c) => (
                  <a
                    key={c.phone}
                    href={lienTelephone(c.phone)}
                    className="flex w-full items-center justify-center gap-2 btn-lagoon px-4 py-3 text-base font-semibold no-underline"
                  >
                    <PhoneCall aria-hidden className="h-5 w-5" />
                    Appeler {nomContact(c)}
                  </a>
                ))}
                <a
                  href="tel:112"
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border-[1.5px] border-red-300 bg-red-50 px-4 py-3 text-base font-bold text-red-800 no-underline"
                >
                  <ShieldAlert aria-hidden className="h-5 w-5" />
                  Danger : 112
                </a>
                {!avantLeJour && (
                  <p className="px-1 text-xs text-gray-500">
                    Une absence ne change jamais l’adulte responsable : on
                    attend, on appelle, on contacte l’adulte de secours. Si
                    l’enfant est déjà à bord, le trajet ne peut pas être annulé
                    ; convenez d’un lieu sûr.
                  </p>
                )}
                <Link
                  to="/signaler"
                  search={{ trajet: fiche.id }}
                  className="flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] px-4 py-3.5 text-left no-underline hover:border-[var(--turquoise)]"
                >
                  <Pastille icone={ShieldAlert} teinte="peche" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold leading-snug text-[var(--forest)]">
                      Signaler un problème sur ce trajet
                    </span>
                    <span className="mt-0.5 block text-sm text-gray-600">
                      Confidentiel, lu par une personne de l’équipe
                    </span>
                  </span>
                </Link>
              </div>
            )}
          </section>
        )}

        {actif && saisie && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void declarer(saisie.kind, null, {
                note: texte,
                // Heure saisie = heure bruxelloise, le jour du trajet.
                eta:
                  saisie.kind === 'retard' && eta
                    ? fromBrusselsWallClock({
                        ...toBrusselsWallClock(new Date(fiche.scheduled_at)),
                        hh: Number(eta.split(':')[0]),
                        mm: Number(eta.split(':')[1]),
                      }).toISOString()
                    : undefined,
                corrects: saisie.corrects,
              })
            }}
            className="space-y-3 rounded-2xl border-[1.5px] border-[var(--turquoise)] bg-[var(--carte)] p-4"
          >
            <p className="text-sm font-bold text-[var(--forest)]">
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

        {erreurAction && (
          <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-800">
            {erreurAction}
          </p>
        )}

        {/* Suivi en direct et assurance restent, plus bas. */}
        <SuivreEnDirect tripId={id} />
        <LienAssurance />

        {/* Le journal n'a de sens que le jour même ou après. */}
        {(!avantLeJour || fiche.events.length > 0) && (
          <Chronologie
            evenements={fiche.events}
            nomEnfant={nomEnfant}
            actif={actif}
            onCorriger={(e) => {
              setSaisie({ kind: 'correction', corrects: e.id })
              setTexte('')
            }}
          />
        )}
      </div>
    </main>
  )
}

// G3 : quelques phrases toutes faites ou un mot libre, un appui pour
// envoyer. Pas de note, pas d'étoiles.
const MERCIS = [
  'Merci beaucoup !',
  'Super, merci !',
  'Tu m’as sauvé la journée',
] as const

function DireMerci({
  tripId,
  prenom,
  onEnvoye,
}: {
  tripId: string
  prenom: string
  onEnvoye: () => void
}) {
  const [texte, setTexte] = useState<string>(MERCIS[0])
  const [libre, setLibre] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function envoyer() {
    setEnvoi(true)
    setErreur(null)
    const { error } = await supabase.rpc('send_trip_thanks', {
      p_trip: tripId,
      p_body: texte,
    })
    setEnvoi(false)
    if (error) setErreur(messageErreur(error))
    onEnvoye()
  }

  return (
    <section className="space-y-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4">
      <p className="font-bold text-[var(--forest)]">Dire merci à {prenom} ?</p>
      <div className="flex flex-wrap gap-2">
        {MERCIS.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={!libre && texte === m}
            onClick={() => {
              setLibre(false)
              setTexte(m)
            }}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
              !libre && texte === m
                ? 'bg-[var(--forest)] text-white'
                : 'bg-white text-[var(--forest)] ring-1 ring-[var(--bordure)]'
            }`}
          >
            {m}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={libre}
          onClick={() => {
            setLibre(true)
            setTexte('')
          }}
          className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
            libre
              ? 'bg-[var(--forest)] text-white'
              : 'bg-white text-[var(--forest)] ring-1 ring-[var(--bordure)]'
          }`}
        >
          Écrire un mot
        </button>
      </div>
      {libre && (
        <input
          value={texte}
          maxLength={280}
          onChange={(e) => setTexte(e.target.value)}
          aria-label={`Votre mot pour ${prenom}`}
          className="w-full field-lagoon px-3 py-2 text-sm"
        />
      )}
      <button
        type="button"
        disabled={envoi || !texte.trim()}
        onClick={() => void envoyer()}
        className="w-full btn-lagoon px-4 py-3 font-semibold"
      >
        Envoyer le merci
      </button>
      <p className="text-xs text-gray-500">
        Pas de note, pas d’étoiles : {prenom} le reçoit dans ses notifications.
      </p>
      {erreur && <p className="text-sm text-red-700">{erreur}</p>}
    </section>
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
    <section>
      <h2 className="text-lg font-bold text-[var(--forest)]">
        Journal du trajet
      </h2>
      <p className="mt-1 text-xs text-gray-500">
        Chaque ligne est déclarée par la personne nommée. Rien n’est effacé :
        une erreur se corrige par une nouvelle ligne.
      </p>
      {evenements.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500">Rien n’est encore déclaré.</p>
      ) : (
        <ol className="mt-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] px-4 py-1">
          {evenements.map((e) => (
            <li
              key={e.id}
              className={`flex items-start gap-3 border-b border-dashed border-[var(--bordure)] py-3 text-sm last:border-b-0 ${e.active ? 'text-[var(--forest)]' : 'text-gray-400 line-through'}`}
            >
              <span className="w-12 shrink-0 font-bold tabular-nums">
                {heure(e.occurred_at)}
              </span>
              <IconeStatut
                statut={e.active ? 'ok' : 'attente'}
                libelle={e.active ? 'déclaré' : 'corrigé'}
              />
              <span className="min-w-0 flex-1">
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
                    className="mt-0.5 block text-xs text-gray-500 underline"
                  >
                    Signaler une erreur
                  </button>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
