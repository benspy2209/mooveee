import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Heart, House, Inbox, Users } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import { ceQuiVousAttend } from '@/lib/accueil'
import type { CeQuiVousAttend, DemandeAttente } from '@/lib/accueil'
import { LIBELLE_STATUT, statutTrajet } from '@/lib/parcours'
import { periodeDe } from '@/lib/vacances'
import { chargerVacances } from '@/components/Vacances'
import { messageErreur } from '@/lib/erreurs'
import { CarteVedette, LigneLien } from '@/components/ui-mooveee'
import { BoutonVocal } from '@/components/BoutonVocal'
import { DemarrageGuide, demarrageTermine } from '@/components/DemarrageGuide'
import { useNbDemandesCercle } from '@/components/TrouverQuelquun'
import type { EtatDemarrage } from '@/components/DemarrageGuide'
import { PictoEmmener, PictoOrganiser, PictoTrouver } from '@/components/Pictos'

// Accueil « Que voulez-vous faire ? » (dossier étape 2, décision 2 ;
// complément du 25/12, point 4 ; planches V5 01 et 28) : un bonjour,
// UNE carte « Ce qui vous attend » avec un seul bouton, les deux
// grandes tuiles, et les demandes avec leur pastille. Rien d'autre.
// Une proposition n'est jamais présentée comme confirmée : seul un
// conducteur engagé donne « Confirmé » (statutTrajet).

export const Route = createFileRoute('/_authed/accueil')({
  component: AccueilPage,
})

interface Trajet {
  id: string
  activity_id: string | null
  direction: 'aller' | 'retour'
  scheduled_at: string
  status: string
  driver_id: string | null
  published_to_hub: boolean
  activities: { label: string } | null
  trip_children: Array<{ child_id: string }>
}

function heure(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-BE', {
    timeZone: 'Europe/Brussels',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function jourLong(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-BE', {
    timeZone: 'Europe/Brussels',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

function quand(iso: string): string {
  const j = jourLong(iso)
  return `${j.charAt(0).toUpperCase()}${j.slice(1)} · ${heure(iso)}`
}

const sensDe = (d: 'aller' | 'retour') => (d === 'aller' ? 'aller' : 'retour')

function AccueilPage() {
  const { user, profile } = useAuth()
  const userId = user?.id ?? null
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [aDesActivites, setADesActivites] = useState(false)
  const [demarrage, setDemarrage] = useState<EtatDemarrage>({
    enfant: false,
    activite: false,
    cercle: false,
  })
  const [attente, setAttente] = useState<CeQuiVousAttend>({ type: 'rien' })
  const [nbDemandes, setNbDemandes] = useState(0)
  const [nbAValider, setNbAValider] = useState(0)
  const nbBesoinsCercle = useNbDemandesCercle()

  const charger = useCallback(async () => {
    if (!userId) return
    setErreur(null)
    const { data: foyer, error: foyerError } = await supabase
      .from('household_members')
      .select('household_id')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle()
    if (foyerError || !foyer) {
      setErreur(foyerError ? messageErreur(foyerError) : null)
      setChargement(false)
      return
    }
    const monFoyer = foyer.household_id

    // Fenêtre : depuis le début de la journée (trajet en cours) jusqu'à
    // 60 jours. Au-delà, le calendrier prend le relais.
    const debut = new Date()
    debut.setHours(0, 0, 0, 0)
    const fin = new Date(Date.now() + 60 * 86_400_000)

    const vacances = await chargerVacances(monFoyer)

    const [
      trajetsRes,
      membresRes,
      activitesRes,
      envoyeesRes,
      recuesRes,
      enfantsRes,
      cerclesRes,
    ] = await Promise.all([
      supabase
        .from('trips')
        .select(
          'id, activity_id, direction, scheduled_at, status, driver_id, published_to_hub, activities(label), trip_children(child_id)',
        )
        .eq('household_id', monFoyer)
        .not('activity_id', 'is', null)
        .neq('status', 'annule')
        .gte('scheduled_at', debut.toISOString())
        .lte('scheduled_at', fin.toISOString())
        .order('scheduled_at')
        .limit(200),
      supabase
        .from('household_members')
        .select('user_id')
        .eq('household_id', monFoyer),
      supabase
        .from('activities')
        .select('id', { count: 'exact', head: true })
        .eq('household_id', monFoyer),
      // Mes demandes en discussion : une proposition peut attendre
      // mon accord.
      supabase
        .from('trip_requests')
        .select('id, trip_id, status')
        .eq('requester_household_id', monFoyer)
        .eq('status', 'en_discussion'),
      // Demandes posées sur les trajets de mon foyer.
      supabase
        .from('trip_requests')
        .select(
          'id, trip_id, status, trips!inner(household_id, scheduled_at, direction, activities(label))',
        )
        .eq('trips.household_id', monFoyer)
        .in('status', ['en_attente', 'en_discussion']),
      // Lot 9 : les trois étapes du démarrage guidé.
      supabase
        .from('children')
        .select('id', { count: 'exact', head: true })
        .eq('household_id', monFoyer),
      supabase
        .from('hub_members')
        .select('hub_id', { count: 'exact', head: true })
        .eq('user_id', userId),
    ])

    const premiereErreur =
      trajetsRes.error ??
      membresRes.error ??
      activitesRes.error ??
      envoyeesRes.error ??
      recuesRes.error
    if (premiereErreur) {
      setErreur(messageErreur(premiereErreur))
      setChargement(false)
      return
    }

    const liste = (trajetsRes.data ?? []) as Array<Trajet>
    const membres = (membresRes.data ?? []).map((m) => m.user_id)
    const recues = recuesRes.data ?? []
    const envoyees = envoyeesRes.data ?? []
    setADesActivites((activitesRes.count ?? 0) > 0)
    setDemarrage({
      enfant: (enfantsRes.count ?? 0) > 0,
      activite: (activitesRes.count ?? 0) > 0,
      cercle: (cerclesRes.count ?? 0) > 0,
    })

    // Demandes encore sans réponse définitive, par trajet du foyer :
    // distingue « aide demandée » de « en attente d'accord ».
    const parTrajet = new Map<string, number>()
    for (const d of recues) {
      parTrajet.set(d.trip_id, (parTrajet.get(d.trip_id) ?? 0) + 1)
    }

    // Une proposition attend mon accord : dernière version non refusée,
    // pas encore approuvée par mon foyer (même règle que Demandes).
    const enDiscussion = [
      ...envoyees.map((r) => r.id),
      ...recues.filter((r) => r.status === 'en_discussion').map((r) => r.id),
    ]
    const aMoi = new Set<string>()
    if (enDiscussion.length > 0) {
      const { data: props } = await supabase
        .from('trip_request_proposals')
        .select('id, request_id, version, rejected_at')
        .in('request_id', enDiscussion)
      const derniere = new Map<string, { id: string; version: number }>()
      for (const p of props ?? []) {
        if (p.rejected_at) continue
        const d = derniere.get(p.request_id)
        if (!d || p.version > d.version) derniere.set(p.request_id, p)
      }
      const ids = [...derniere.values()].map((p) => p.id)
      if (ids.length > 0) {
        const { data: accords } = await supabase
          .from('trip_request_approvals')
          .select('proposal_id, household_id')
          .in('proposal_id', ids)
        const approuvees = new Set(
          (accords ?? [])
            .filter((a) => a.household_id === monFoyer)
            .map((a) => a.proposal_id),
        )
        derniere.forEach((p, requestId) => {
          if (!approuvees.has(p.id)) aMoi.add(requestId)
        })
      }
    }

    // Heure et libellé des trajets demandés par mon foyer : vue filtrée
    // du cercle uniquement (jamais de select direct sur trips).
    const envoyeesAMoi = envoyees.filter((r) => aMoi.has(r.id))
    const infosEnvoyees = new Map<
      string,
      { scheduled_at: string; direction: 'aller' | 'retour' }
    >()
    if (envoyeesAMoi.length > 0) {
      const { data: vues } = await supabase
        .from('hub_trips_view')
        .select('id, scheduled_at, direction')
        .in(
          'id',
          envoyeesAMoi.map((r) => r.trip_id),
        )
      for (const v of vues ?? []) {
        if (v.id && v.scheduled_at && v.direction) {
          infosEnvoyees.set(v.id, {
            scheduled_at: v.scheduled_at,
            direction: v.direction,
          })
        }
      }
    }

    const aApprouver: Array<DemandeAttente> = [
      ...envoyeesAMoi.flatMap((r) => {
        const info = infosEnvoyees.get(r.trip_id)
        return info
          ? [
              {
                requestId: r.id,
                scheduled_at: info.scheduled_at,
                libelle: `Trajet ${sensDe(info.direction)}`,
              },
            ]
          : []
      }),
      ...recues
        .filter((r) => aMoi.has(r.id))
        .map((r) => ({
          requestId: r.id,
          scheduled_at: r.trips.scheduled_at,
          libelle: `${r.trips.activities?.label ?? 'Trajet'}, ${sensDe(r.trips.direction)}`,
        })),
    ]
    const nouvelles: Array<DemandeAttente> = recues
      .filter((r) => r.status === 'en_attente')
      .map((r) => ({
        requestId: r.id,
        scheduled_at: r.trips.scheduled_at,
        libelle: `${r.trips.activities?.label ?? 'Trajet'}, ${sensDe(r.trips.direction)}`,
      }))

    // Mes cercles : adhésions à valider dans les cercles que j'anime, et
    // tours de rôle proposés qui attendent ma réponse.
    const { data: mesAdmins } = await supabase
      .from('hub_members')
      .select('hub_id')
      .eq('user_id', userId)
      .eq('is_admin', true)
      .not('validated_at', 'is', null)
    const hubsAdmin = (mesAdmins ?? []).map((m) => m.hub_id)
    let aValider = 0
    if (hubsAdmin.length > 0) {
      const { count } = await supabase
        .from('hub_members')
        .select('id', { count: 'exact', head: true })
        .in('hub_id', hubsAdmin)
        .is('validated_at', null)
      aValider = count ?? 0
    }
    setNbAValider(aValider)

    const maintenant = new Date()
    const aVenir = (iso: string) =>
      new Date(iso).getTime() > maintenant.getTime()
    setNbDemandes(
      [...aApprouver, ...nouvelles].filter((d) => aVenir(d.scheduled_at))
        .length,
    )
    setAttente(
      ceQuiVousAttend({
        aApprouver,
        recues: nouvelles,
        trajets: liste.map((t) => ({
          id: t.id,
          scheduled_at: t.scheduled_at,
          direction: t.direction,
          libelle: t.activities?.label ?? 'Trajet',
          statut: statutTrajet({
            annule: t.status === 'annule',
            conducteurId: t.driver_id,
            mesUserIds: membres,
            publieAuHub: t.published_to_hub,
            demandesEnAttente: parTrajet.get(t.id) ?? 0,
            scheduledAt: t.scheduled_at,
            enVacances: periodeDe(t.scheduled_at, vacances) !== null,
          }),
        })),
        maintenant,
      }),
    )
    setChargement(false)
  }, [userId])

  useEffect(() => {
    void charger()
  }, [charger])

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-5">
        {/* Maquette de navigation du 28/12 : en-tête vert avec le grand
            bouton vocal (« Bientôt » pendant le pilote). */}
        <header className="space-y-3 rounded-3xl bg-[var(--forest)] px-5 py-5 text-white">
          <h1 className="flex items-center gap-2 text-3xl font-bold">
            Bonjour{profile?.first_name ? ` ${profile.first_name}` : ''} !
            <Heart
              aria-hidden
              className="h-7 w-7 -rotate-12 text-[#f07b5c]"
              strokeWidth={2.2}
            />
          </h1>
          <p className="text-sm opacity-90">Que voulez-vous faire ?</p>
          <BoutonVocal variante="entete" />
        </header>

        {erreur && (
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {erreur}
          </p>
        )}

        {chargement ? (
          <p className="text-sm text-gray-500">Chargement…</p>
        ) : !aDesActivites || !demarrageTermine(demarrage) ? (
          <DemarrageGuide etat={demarrage} />
        ) : (
          <CarteAttente attente={attente} />
        )}

        {/* Quatre grandes tuiles sous la carte du prochain trajet
            (maquette de navigation du 28/12). */}
        <nav
          aria-label="Que voulez-vous faire ?"
          className="grid grid-cols-2 gap-3"
        >
          <Tuile
            to="/semaine"
            titre="J’ai besoin d’un trajet"
            sousTitre="Trouver quelqu’un"
            icone={<PictoTrouver className="h-9 w-9" />}
            principale
          />
          <Tuile
            to="/hubs"
            titre="Je peux emmener un enfant"
            sousTitre={
              nbBesoinsCercle > 0
                ? `${nbBesoinsCercle} famille${nbBesoinsCercle > 1 ? 's cherchent' : ' cherche'} quelqu’un`
                : 'Voir qui cherche'
            }
            icone={<PictoEmmener className="h-9 w-9" />}
          />
          <Tuile
            to="/hubs"
            titre="Mes cercles"
            sousTitre={
              nbAValider > 0
                ? `${nbAValider} demande${nbAValider > 1 ? 's' : ''} à valider`
                : 'Club, école, quartier'
            }
            icone={
              <Users aria-hidden className="h-8 w-8 text-[var(--forest)]" />
            }
            pastille={nbAValider}
          />
          <Tuile
            to="/foyer"
            titre="Mon foyer"
            sousTitre="Enfants, adultes, réglages"
            icone={
              <House aria-hidden className="h-8 w-8 text-[var(--forest)]" />
            }
          />
        </nav>

        {/* Demandes : sur l'accueil, avec une pastille (quatre onglets). */}
        <LigneLien
          to="/demandes"
          icone={Inbox}
          teinte="menthe"
          actif={nbDemandes > 0}
          titre="Demandes"
          sousTitre={
            nbDemandes === 0
              ? 'Rien n’attend votre réponse'
              : nbDemandes === 1
                ? 'Une demande attend votre réponse'
                : `${nbDemandes} demandes attendent votre réponse`
          }
          droite={
            nbDemandes > 0 ? (
              <span
                aria-hidden
                className="min-w-6 rounded-full bg-red-600 px-2 text-center text-xs font-bold leading-6 text-white"
              >
                {nbDemandes > 9 ? '9+' : nbDemandes}
              </span>
            ) : undefined
          }
        />
      </div>
    </main>
  )
}

// Une seule carte, un seul bouton : ce que le parent doit faire
// maintenant, dit en clair (« À vous d'approuver », « Rien à faire »).
function CarteAttente({ attente }: { attente: CeQuiVousAttend }) {
  if (attente.type === 'a_approuver' || attente.type === 'demande_recue') {
    const d = attente.demande
    return (
      <CarteVedette
        etiquette={
          attente.type === 'a_approuver'
            ? 'Proposition à valider'
            : 'Une famille demande une place'
        }
        teinteEtiquette="peche"
      >
        <p className="text-xl font-bold text-gray-900">
          {quand(d.scheduled_at)}
        </p>
        <p className="mt-1 text-sm text-gray-600">{d.libelle}</p>
        <Link
          to="/demande/$id"
          params={{ id: d.requestId }}
          className="mt-4 block btn-lagoon px-4 py-3 text-center text-base font-semibold"
        >
          {attente.type === 'a_approuver' ? 'Voir et approuver' : 'Répondre'}
        </Link>
      </CarteVedette>
    )
  }

  if (attente.type === 'aujourdhui') {
    const t = attente.trajet
    return (
      <CarteVedette etiquette="Aujourd’hui" teinteEtiquette="menthe">
        <p className="text-xl font-bold text-gray-900">
          {t.libelle}, {sensDe(t.direction)} · {heure(t.scheduled_at)}
        </p>
        <p className="mt-1 text-sm text-gray-600">{LIBELLE_STATUT[t.statut]}</p>
        <Link
          to="/trajet/$id"
          params={{ id: t.id }}
          className="mt-4 block btn-lagoon px-4 py-3 text-center text-base font-semibold"
        >
          Ouvrir le trajet
        </Link>
      </CarteVedette>
    )
  }

  if (attente.type === 'a_organiser') {
    const t = attente.trajet
    return (
      <CarteVedette
        etiquette="Prochain trajet à organiser"
        teinteEtiquette="soleil"
      >
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[var(--peche)]">
            <PictoOrganiser className="h-10 w-10" />
          </span>
          <div>
            <p className="text-xl font-bold text-gray-900">
              {quand(t.scheduled_at)}
            </p>
            <p className="mt-1 text-sm text-gray-600">
              {t.libelle}, {sensDe(t.direction)}
            </p>
          </div>
        </div>
        <Link
          to="/semaine"
          search={{
            trajet: t.id,
            // Ouvre la semaine du trajet, pas la semaine en cours.
            jour: new Date(t.scheduled_at).toLocaleDateString('sv-SE', {
              timeZone: 'Europe/Brussels',
            }),
          }}
          className="mt-4 block btn-lagoon px-4 py-3 text-center text-base font-semibold"
        >
          Trouver quelqu’un
        </Link>
      </CarteVedette>
    )
  }

  return (
    <CarteVedette etiquette="Rien à faire" teinteEtiquette="menthe">
      <p className="text-lg font-bold text-gray-900">
        Vos prochains trajets sont organisés.
      </p>
    </CarteVedette>
  )
}

function Tuile({
  to,
  titre,
  sousTitre,
  icone,
  principale = false,
  pastille = 0,
}: {
  to: '/semaine' | '/hubs' | '/foyer'
  titre: string
  sousTitre: string
  icone: React.ReactNode
  principale?: boolean
  pastille?: number
}) {
  return (
    <Link
      to={to}
      className={`relative flex min-h-36 flex-col justify-between gap-3 rounded-3xl px-4 py-4 no-underline ${
        principale ? 'btn-lagoon' : 'btn-ghost'
      }`}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/90">
        {icone}
      </span>
      <span>
        <span className="block text-base font-bold leading-tight">{titre}</span>
        <span
          className={`mt-0.5 block text-xs ${principale ? 'opacity-90' : 'text-gray-600'}`}
        >
          {sousTitre}
        </span>
      </span>
      {pastille > 0 && (
        <span
          aria-hidden
          className="absolute right-3 top-3 min-w-6 rounded-full bg-red-600 px-2 text-center text-xs font-bold leading-6 text-white"
        >
          {pastille > 9 ? '9+' : pastille}
        </span>
      )}
    </Link>
  )
}
