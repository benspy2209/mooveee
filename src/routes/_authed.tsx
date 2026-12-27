import { useEffect, useRef, useState } from 'react'
import {
  Link,
  Outlet,
  createFileRoute,
  useLocation,
  useNavigate,
  useRouter,
} from '@tanstack/react-router'
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  CircleUserRound,
  House,
  UsersRound,
} from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { fetchPendingDropoffReminders } from '@/lib/dropoff-reminders'
import { fetchUpcomingTripReminders } from '@/lib/concierge'
import { forgetInvitation, readInvitation } from '@/lib/invitation'
import { readFoyerInvitation } from '@/lib/invitation-foyer'
import {
  countUnseenNotifications,
  onNotificationsSeen,
} from '@/lib/notifications'

import type { DropoffReminder } from '@/lib/dropoff-reminders'
import type { TripReminder } from '@/lib/concierge'
import { appliquerReglages, lireReglages } from '@/lib/affichage'
import { lireApercuInvitation } from '@/lib/apercuInvitation'
import type { ApercuInvitation } from '@/lib/apercuInvitation'
import {
  afficherFlecheRetour,
  doitRevenirAccueil,
  ongletActif,
} from '@/lib/navigation'
import type { Onglet } from '@/lib/navigation'

export const Route = createFileRoute('/_authed')({
  component: AuthedLayout,
})

// Quatre onglets (dossier étape 2, décision 2 ; complément du 25/12) :
// l'accueil en premier. Demandes passe sur l'accueil avec une pastille,
// l'équilibre d'entraide, les enfants et les activités dans Mon foyer.
const TAB_ITEMS: ReadonlyArray<{
  to: '/accueil' | '/semaine' | '/hubs' | '/foyer'
  onglet: Onglet
  label: string
  icon: typeof House
}> = [
  { to: '/accueil', onglet: 'accueil', label: 'Accueil', icon: House },
  {
    to: '/semaine',
    onglet: 'calendrier',
    label: 'Calendrier',
    icon: CalendarDays,
  },
  { to: '/hubs', onglet: 'cercles', label: 'Mes cercles', icon: UsersRound },
  { to: '/foyer', onglet: 'foyer', label: 'Mon foyer', icon: CircleUserRound },
]

// Bouton retour du téléphone (complément du 25/12, point 2) : ouverte
// directement sur un autre écran (lien partagé, notification, app
// rouverte), l'app n'avait aucun écran derrière elle, et le retour la
// fermait. On glisse l'accueil dessous, une seule fois par chargement :
// retour = écran précédent, puis l'accueil, et l'app ne se ferme que
// depuis l'accueil.
let accueilGlisseDessous = false

function GardeRetour({ pathname }: { pathname: string }) {
  const router = useRouter()
  useEffect(() => {
    if (accueilGlisseDessous) return
    accueilGlisseDessous = true
    if (pathname === '/accueil' || pathname === '/bienvenue') return
    if (router.history.canGoBack()) return
    const { href } = router.history.location
    // flush entre les deux : sans lui, le routeur fusionne les deux
    // écritures en une seule et l'accueil n'est jamais posé dessous.
    router.history.replace('/accueil')
    router.history.flush()
    router.history.push(href)
  }, [pathname, router])
  return null
}

// Rouvrir l'app installée après une longue absence ramène à l'accueil
// (complément du 25/12, point 1). Le démarrage à froid y mène déjà
// (start_url → / → /accueil).
function RetourAccueilAuReveil({ pathname }: { pathname: string }) {
  const navigate = useNavigate()
  const cacheDepuis = useRef<number | null>(null)
  useEffect(() => {
    const surChangement = () => {
      if (document.visibilityState === 'hidden') {
        cacheDepuis.current = Date.now()
        return
      }
      const depuis = cacheDepuis.current
      cacheDepuis.current = null
      if (depuis === null) return
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
      if (
        doitRevenirAccueil({
          standalone,
          pathname,
          absenceMs: Date.now() - depuis,
        })
      ) {
        void navigate({ to: '/accueil' })
      }
    }
    document.addEventListener('visibilitychange', surChangement)
    return () => document.removeEventListener('visibilitychange', surChangement)
  }, [navigate, pathname])
  return null
}

// <Navigate> relance la navigation à chaque rendu (ses props changent à
// chaque fois) : à la déconnexion, le garde se rendait en boucle pendant
// le chargement de /login et figeait l'application (document unique, D,
// « plantage à la déconnexion »). Ici, une seule navigation.
function RedirigerUneFois({ to }: { to: '/login' | '/bienvenue' }) {
  const navigate = useNavigate()
  const fait = useRef(false)
  useEffect(() => {
    if (fait.current) return
    fait.current = true
    void navigate({ to, replace: true })
  }, [navigate, to])
  return null
}

function AuthedLayout() {
  const { session, loading, profile, profileLoading } = useAuth()
  const { pathname } = useLocation()

  // Réglages d'affichage choisis sur cet appareil (planche 87).
  useEffect(() => {
    appliquerReglages(lireReglages())
  }, [])

  if (loading || (session && profileLoading)) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-gray-500">Chargement…</p>
      </div>
    )
  }

  if (!session) {
    return <RedirigerUneFois to="/login" />
  }

  if (!profile && pathname !== '/bienvenue') {
    return <RedirigerUneFois to="/bienvenue" />
  }

  // Lot 9 (étape 2) : la visite est en plein écran, sans barre du bas ni
  // flèche retour, pour qu'on ne la quitte pas par mégarde.
  if (pathname === '/decouvrir') {
    return (
      <>
        <GardeRetour pathname={pathname} />
        <Outlet />
      </>
    )
  }

  return (
    <div className="with-tabbar">
      <GardeRetour pathname={pathname} />
      <RetourAccueilAuReveil pathname={pathname} />
      <AppHeader pathname={pathname} />
      <FoyerInvitationBanner pathname={pathname} />
      <HubInvitationBanner pathname={pathname} />
      <DropoffReminderBanner userId={session.user.id} />
      <TripReminderBanner userId={session.user.id} />
      <Outlet />
      <AppTabBar pathname={pathname} />
    </div>
  )
}

// Invitation au foyer reçue par lien (WhatsApp), en attente : le
// parcours de connexion et de profil peut passer par d'autres écrans,
// la personne doit retrouver l'invitation (document unique, bug A3).
function FoyerInvitationBanner({ pathname }: { pathname: string }) {
  const [token, setToken] = useState(() => readFoyerInvitation())

  useEffect(() => {
    setToken(readFoyerInvitation())
  }, [pathname])

  if (!token || pathname === '/foyer' || pathname === '/bienvenue') return null

  return (
    <div className="border-b border-teal-200 bg-teal-50 px-4 py-3">
      <div className="mx-auto flex w-full max-w-lg items-start justify-between gap-3">
        <p className="text-sm font-medium text-teal-900">
          Une invitation à rejoindre un foyer vous attend.
        </p>
        <Link
          to="/foyer"
          className="shrink-0 text-sm font-medium text-teal-800"
        >
          Voir l’invitation
        </Link>
      </div>
    </div>
  )
}

// Invitation à un hub reçue par lien, en attente de traitement.
//
// Le parcours d'inscription peut passer par le profil puis le foyer avant
// d'arriver aux hubs : sans ce rappel, la personne qui a cliqué un lien
// WhatsApp se retrouverait sur son foyer sans savoir où aller. La
// bannière reste tant que la demande n'est pas envoyée, et disparaît
// d'elle-même sur l'écran Hubs, où le code est déjà pré-rempli.
function HubInvitationBanner({ pathname }: { pathname: string }) {
  const [invitation, setInvitation] = useState(() => readInvitation())
  const [apercu, setApercu] = useState<ApercuInvitation | null>(null)

  useEffect(() => {
    setInvitation(readInvitation())
  }, [pathname])

  useEffect(() => {
    if (!invitation) return
    let annule = false
    void lireApercuInvitation(invitation.code, invitation.lien).then((a) => {
      if (!annule) setApercu(a)
    })
    return () => {
      annule = true
    }
  }, [invitation])

  if (!invitation || pathname === '/hubs') return null

  return (
    <div className="border-b border-teal-200 bg-teal-50 px-4 py-3">
      <div className="mx-auto flex w-full max-w-lg items-start justify-between gap-3">
        <div className="text-sm text-teal-900">
          <p className="font-medium">
            {apercu?.cercle
              ? `Invitation à rejoindre « ${apercu.cercle} ».`
              : 'Invitation à rejoindre un cercle.'}
          </p>
          {apercu?.trajet && (
            <p className="mt-0.5">Trajet demandé : {apercu.trajet}.</p>
          )}
          <p className="mt-0.5">
            Elle vous attend dans l’écran Mes cercles (code {invitation.code}).
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <Link to="/hubs" className="text-sm font-medium text-teal-800">
            Continuer
          </Link>
          <button
            type="button"
            onClick={() => {
              forgetInvitation()
              setInvitation(null)
            }}
            className="text-sm text-teal-700 hover:text-teal-900"
          >
            Ignorer
          </button>
        </div>
      </div>
    </div>
  )
}

// Chrome translucide : header en verre, le contenu défile dessous.
// La cloche porte le nombre de notifications non vues (0031), relu à
// chaque changement d'écran : pas de connexion permanente au serveur.
function AppHeader({ pathname }: { pathname: string }) {
  const [nonVues, setNonVues] = useState(0)
  const router = useRouter()
  const navigate = useNavigate()

  useEffect(() => {
    let cancelled = false
    const compter = () =>
      void countUnseenNotifications().then((n) => {
        if (!cancelled) setNonVues(n)
      })
    compter()
    // Tests du 25/12 : une notification créée pendant qu'on reste sur la
    // même page (« Trajet annulé ») doit aussi allumer la pastille.
    const minuterie = window.setInterval(compter, 30_000)
    const auRetour = () => {
      if (document.visibilityState === 'visible') compter()
    }
    document.addEventListener('visibilitychange', auRetour)
    const off = onNotificationsSeen(() => setNonVues(0))
    return () => {
      cancelled = true
      window.clearInterval(minuterie)
      document.removeEventListener('visibilitychange', auRetour)
      off()
    }
  }, [pathname])

  return (
    <header className="app-header sticky top-0 z-40">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-1">
          {/* Flèche retour (planche V5 02) : écran précédent, sinon
              l'accueil. Partout sauf sur l'accueil. */}
          {afficherFlecheRetour(pathname) && (
            <button
              type="button"
              aria-label="Retour"
              onClick={() => {
                if (router.history.canGoBack()) router.history.back()
                else void navigate({ to: '/accueil' })
              }}
              className="-ml-2 rounded-full p-2 text-white hover:bg-white/10"
            >
              <ArrowLeft size={22} aria-hidden />
            </button>
          )}
          <Link to="/accueil" className="app-wordmark text-2xl">
            Moov<em>eee</em>
          </Link>
        </div>
        <Link
          to="/notifications"
          aria-label={
            nonVues > 0
              ? `Notifications, ${nonVues} non vue${nonVues > 1 ? 's' : ''}`
              : 'Notifications'
          }
          className="relative rounded-full p-2 text-white hover:bg-white/10"
        >
          <Bell size={22} aria-hidden />
          {nonVues > 0 && (
            <span
              aria-hidden
              className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-red-600 px-1.5 text-center text-[11px] font-bold leading-5 text-white"
            >
              {nonVues > 9 ? '9+' : nonVues}
            </span>
          )}
        </Link>
      </div>
    </header>
  )
}

// Navigation principale : barre d'onglets fixe en bas, pensée pouce
// (encapsulage iOS prévu, safe-area gérée en CSS).
function AppTabBar({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Navigation principale" className="app-tabbar">
      <ul className="mx-auto grid w-full max-w-md grid-cols-4">
        {TAB_ITEMS.map((item) => {
          const active = ongletActif(pathname) === item.onglet
          const Icon = item.icon
          return (
            <li key={item.to}>
              <Link
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`tab-item flex flex-col items-center gap-0.5 pt-2 pb-2.5 text-[11px] font-semibold ${
                  active ? 'is-active' : ''
                }`}
              >
                <span className="tab-glyph">
                  <Icon
                    size={21}
                    strokeWidth={active ? 2.4 : 1.9}
                    aria-hidden
                  />
                </span>
                {item.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

// Relance du bulletin de trajet (Doc1 §12.2) : affichée à l'ouverture
// de l'app pour le conducteur concerné. Pas de push pour l'instant —
// le point d'accroche est documenté dans lib/dropoff-reminders.ts.
function DropoffReminderBanner({ userId }: { userId: string }) {
  const [reminders, setReminders] = useState<Array<DropoffReminder>>([])
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    let cancelled = false
    void fetchPendingDropoffReminders(userId).then((result) => {
      if (!cancelled) setReminders(result)
    })
    return () => {
      cancelled = true
    }
  }, [userId])

  if (dismissed || reminders.length === 0) return null

  return (
    <div className="border-b border-amber-200 bg-amber-50 px-4 py-3">
      <div className="mx-auto flex w-full max-w-lg items-start justify-between gap-3">
        <div className="text-sm text-amber-900">
          <p className="font-medium">Une remise d’enfant reste à déclarer.</p>
          <ul className="mt-1 space-y-0.5">
            {reminders.map((r) => (
              <li key={r.tripId}>
                <Link
                  to="/trajet/$id"
                  params={{ id: r.tripId }}
                  className="underline hover:text-amber-700"
                >
                  Trajet de{' '}
                  {new Date(r.scheduledAt).toLocaleString('fr-BE', {
                    timeZone: 'Europe/Brussels',
                    weekday: 'long',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  {r.originLabel && r.destinationLabel
                    ? ` (${r.originLabel} → ${r.destinationLabel})`
                    : ''}
                </Link>{' '}
                : {r.unconfirmedCount} remise
                {r.unconfirmedCount > 1 ? 's' : ''} à déclarer.
              </li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="shrink-0 text-sm text-amber-700 hover:text-amber-900"
        >
          Masquer
        </button>
      </div>
    </div>
  )
}

// Concierge (étape 9) : rappel avant un trajet à venir, pour le
// conducteur comme pour les familles dont un enfant est à bord.
// Détection au chargement, fenêtre app_settings
// (concierge_trip_reminder_hours). Accroche push : lib/concierge.ts.
function TripReminderBanner({ userId }: { userId: string }) {
  const [reminders, setReminders] = useState<Array<TripReminder>>([])
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    let cancelled = false
    void supabase
      .from('household_members')
      .select('household_id')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle()
      .then(async ({ data: membership }) => {
        if (!membership) return
        const result = await fetchUpcomingTripReminders(
          userId,
          membership.household_id,
        )
        if (!cancelled) setReminders(result)
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  if (dismissed || reminders.length === 0) return null

  return (
    <div className="border-b border-blue-200 bg-blue-50 px-4 py-3">
      <div className="mx-auto flex w-full max-w-lg items-start justify-between gap-3">
        <div className="text-sm text-blue-900">
          <p className="font-medium">
            Trajet{reminders.length > 1 ? 's' : ''} à venir prochainement.
          </p>
          <ul className="mt-1 space-y-0.5">
            {reminders.map((r) => (
              <li key={`${r.tripId}-${r.role}`}>
                {new Date(r.scheduledAt).toLocaleString('fr-BE', {
                  timeZone: 'Europe/Brussels',
                  weekday: 'long',
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                ({r.originLabel} → {r.destinationLabel}) —{' '}
                {r.role === 'conducteur'
                  ? 'vous conduisez'
                  : r.childFirstName
                    ? `${r.childFirstName} est à bord`
                    : 'votre enfant est à bord'}
                .
              </li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="shrink-0 text-sm text-blue-700 hover:text-blue-900"
        >
          Masquer
        </button>
      </div>
    </div>
  )
}
