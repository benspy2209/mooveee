import { useCallback, useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import {
  Baby,
  Check,
  CalendarHeart,
  Eye,
  HeartHandshake,
  Home,
  LogOut,
  Mail,
  Palette,
  ShieldCheck,
  Type,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { RelationsFamilles } from '@/components/RelationsFamilles'
import {
  BoutonBas,
  Illustration,
  LigneCarte,
  LigneLien,
  Pastille,
  TitreEcran,
} from '@/components/ui-mooveee'
import { whatsappShareUrl } from '@/lib/invitation'
import {
  foyerInvitationLink,
  foyerInvitationMessage,
  forgetFoyerInvitation,
  readFoyerInvitation,
} from '@/lib/invitation-foyer'

import type { FormEvent } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { Database } from '@/types/database'
import {
  REGLAGES_PAR_DEFAUT,
  enregistrerReglages,
  lireReglages,
} from '@/lib/affichage'
import type { ReglagesAffichage } from '@/lib/affichage'
import { messageErreur } from '@/lib/erreurs'
import { NiveauNotifications } from '@/components/NiveauNotifications'
import {
  LienAssurance,
  MaVoiture,
  MotDePasseFamille,
} from '@/components/Confiance'
import { IllustrationPicto, PictoFoyer } from '@/components/Pictos'
import { RecapReglages, Suspension } from '@/components/RecapSemaine'
import { ZoneDepart } from '@/components/ZoneDepart'
import { ReglagesProximite } from '@/components/CercleProximite'
import { AlertesEmail } from '@/components/AlertesTelephone'
import { ReglageVacances } from '@/components/Vacances'
import { MesToursDeRole } from '@/components/TourDeRole'
import { PointHabituel } from '@/components/PointHabituel'
import { MesTrajetsReguliers } from '@/components/MesTrajetsReguliers'

type HouseholdRole = Database['public']['Enums']['household_role']

const ROLE_LABELS: Record<HouseholdRole, string> = {
  parent: 'Parent',
  beau_parent: 'Beau-parent',
  grand_parent: 'Grand-parent',
  autre_referent: 'Autre référent',
}

interface Member {
  id: string
  user_id: string
  role: HouseholdRole
  is_admin: boolean
  users: { first_name: string; last_name: string | null } | null
}

interface Invitation {
  id: string
  email: string
  role: HouseholdRole
  token: string
  expires_at: string
}

interface HouseholdData {
  id: string
  name: string
  members: Array<Member>
  invitations: Array<Invitation>
}

export const Route = createFileRoute('/_authed/foyer')({
  component: FoyerPage,
})

function FoyerPage() {
  const { user, signOut } = useAuth()
  const userId = user?.id ?? null

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [household, setHousehold] = useState<HouseholdData | null>(null)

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
      setHousehold(null)
      setLoading(false)
      return
    }

    const householdId = membership.household_id

    const [householdResult, membersResult, invitationsResult] =
      await Promise.all([
        supabase
          .from('households')
          .select('id, name')
          .eq('id', householdId)
          .single(),
        supabase
          .from('household_members')
          .select('id, user_id, role, is_admin, users(first_name, last_name)')
          .eq('household_id', householdId)
          .order('joined_at'),
        supabase
          .from('household_invitations')
          .select('id, email, role, token, expires_at')
          .eq('household_id', householdId)
          .eq('status', 'en_attente')
          .order('created_at'),
      ])

    const firstError =
      householdResult.error ?? membersResult.error ?? invitationsResult.error
    if (
      firstError ||
      !householdResult.data ||
      !membersResult.data ||
      !invitationsResult.data
    ) {
      setLoadError(messageErreur(firstError))
      setLoading(false)
      return
    }

    setHousehold({
      id: householdResult.data.id,
      name: householdResult.data.name,
      members: membersResult.data,
      invitations: invitationsResult.data,
    })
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

  if (!household) {
    return (
      <>
        <AcceptInvitationCard onAccepted={() => void load()} />
        <CreateHouseholdScreen onCreated={() => void load()} />
      </>
    )
  }

  return (
    <>
      <AcceptInvitationCard onAccepted={() => void load()} />
      <HouseholdScreen
        household={household}
        currentUserId={userId}
        onChanged={() => void load()}
        onSignOut={() => void signOut()}
      />
    </>
  )
}

function CreateHouseholdScreen({ onCreated }: { onCreated: () => void }) {
  const { user } = useAuth()
  const [name, setName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return
    setError(null)
    setSubmitting(true)

    const { data: created, error: householdError } = await supabase
      .from('households')
      .insert({ name: name.trim(), created_by: user.id })
      .select('id')
      .single()

    if (householdError) {
      setError(messageErreur(householdError))
      setSubmitting(false)
      return
    }

    const { error: memberError } = await supabase
      .from('household_members')
      .insert({
        household_id: created.id,
        user_id: user.id,
        role: 'parent',
        is_admin: true,
      })

    if (memberError) {
      setError(messageErreur(memberError))
      setSubmitting(false)
      return
    }

    onCreated()
  }

  return (
    <main className="min-h-screen px-4 py-8">
      <form
        onSubmit={handleSubmit}
        className="mx-auto w-full max-w-lg space-y-4"
      >
        <TitreEcran
          titre="Créez votre foyer"
          sousTitre="Vous n’appartenez encore à aucun foyer. Donnez-lui un nom pour commencer, par exemple le nom de votre famille."
        />

        <div>
          <label
            htmlFor="household-name"
            className="block text-sm font-semibold text-[var(--forest)]"
          >
            Nom du foyer
          </label>
          <input
            id="household-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full field-lagoon px-4 py-3 text-base"
          />
        </div>

        {error && (
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}

        <IllustrationPicto picto={PictoFoyer} teinte="menthe" />

        <BoutonBas
          type="submit"
          icone={Check}
          disabled={submitting || name.trim() === ''}
        >
          {submitting ? 'Création en cours…' : 'Créer le foyer'}
        </BoutonBas>
      </form>
    </main>
  )
}

function HouseholdScreen({
  household,
  currentUserId,
  onChanged,
  onSignOut,
}: {
  household: HouseholdData
  currentUserId: string | null
  onChanged: () => void
  onSignOut: () => void
}) {
  const isAdmin = household.members.some(
    (m) => m.user_id === currentUserId && m.is_admin,
  )

  const [inviteOpen, setInviteOpen] = useState(false)

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <TitreEcran
          titre="Mon foyer"
          sousTitre={`${household.name} · visible seulement par ce foyer`}
        />

        <ul className="space-y-3">
          {household.members.map((member, index) => {
            const moi = member.user_id === currentUserId
            return (
              <li key={member.id}>
                <LigneCarte
                  actif={moi}
                  statut="ok"
                  libelleStatut="membre du foyer"
                  titre={
                    <>
                      {member.users
                        ? `${member.users.first_name}${member.users.last_name ? ` ${member.users.last_name}` : ''}`
                        : 'Profil non renseigné'}
                      {moi && <span className="font-normal"> (vous)</span>}
                    </>
                  }
                  sousTitre={ROLE_LABELS[member.role]}
                  droite={
                    <span
                      aria-hidden
                      className={`avatar-dot order-first alt-${index % 3}`}
                      style={{ width: 48, height: 48, fontSize: 17 }}
                    >
                      {(member.users?.first_name ?? '?')
                        .charAt(0)
                        .toUpperCase()}
                    </span>
                  }
                />
              </li>
            )
          })}
          {household.invitations.map((invitation) => (
            <PendingInvitationRow
              key={invitation.id}
              invitation={invitation}
              householdName={household.name}
              isAdmin={isAdmin}
              onChanged={onChanged}
            />
          ))}
        </ul>

        {/* Parcours simplifié du 29/12 : « Inviter un adulte responsable »
            juste sous les adultes, avant les réglages (l'illustration qui
            l'accompagnait en bas de page est retirée : elle repoussait les
            enfants et les activités). */}
        {isAdmin && !inviteOpen && (
          <BoutonBas icone={UserPlus} onClick={() => setInviteOpen(true)}>
            Inviter un adulte responsable
          </BoutonBas>
        )}

        {isAdmin && inviteOpen && (
          <InviteForm
            householdId={household.id}
            onInvited={() => {
              setInviteOpen(false)
              onChanged()
            }}
            onCancel={() => setInviteOpen(false)}
          />
        )}

        <ul className="space-y-3">
          <li>
            <LigneLien
              to="/enfants"
              icone={Baby}
              teinte="menthe"
              titre="Les enfants"
              sousTitre="Profils et photos du foyer"
            />
          </li>
          <li>
            <LigneLien
              to="/activites"
              icone={CalendarHeart}
              teinte="peche"
              titre="Les activités"
              sousTitre="Foot, musique, école… et leurs trajets"
            />
          </li>
          {/* Quatre onglets (dossier étape 2) : l'équilibre d'entraide
              est rangé ici, visible par la famille seule. */}
          <li>
            <LigneLien
              to="/equilibre"
              icone={HeartHandshake}
              teinte="soleil"
              titre="Équilibre d’entraide"
              sousTitre="Aide apportée et aide reçue, visible par vous seuls"
            />
          </li>
        </ul>

        {/* L'essentiel d'abord : ce qui attend une réponse avant les
            réglages. */}
        <MesToursDeRole />

        {/* Retour du 30/12 : point habituel (C4) et trajets réguliers
            (E1), privés au foyer. */}
        <PointHabituel householdId={household.id} />
        <MesTrajetsReguliers householdId={household.id} />

        <RelationsFamilles />

        <ul className="space-y-3">
          <li>
            <LigneLien
              to="/qui-voit-quoi"
              icone={ShieldCheck}
              teinte="menthe"
              titre="Qui voit quoi de mes informations"
              statut="info"
              libelleStatut="à lire"
            />
          </li>
          <li>
            <LigneLien
              to="/decouvrir"
              icone={Home}
              teinte="lavande"
              titre="Revoir la visite de Mooveee"
            />
          </li>
        </ul>

        <LienAssurance />

        {household.members.length > 1 && (
          <QuitterFoyer householdId={household.id} onLeft={onChanged} />
        )}

        {/* L'essentiel d'abord : les réglages sont repliés, tout en bas. */}
        <details className="group rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4">
          <summary className="cursor-pointer font-bold text-[var(--forest)]">
            Mes réglages
            <span className="block text-sm font-normal text-gray-600">
              Notifications, alertes par e-mail, vacances scolaires, voiture,
              mot de passe, zone, récapitulatif, absences, affichage
            </span>
          </summary>
          <div className="mt-4 space-y-4">
            <NiveauNotifications />
            <AlertesEmail enCarte />
            <ReglageVacances householdId={household.id} />
            {currentUserId && (
              <>
                <MaVoiture userId={currentUserId} />
                <MotDePasseFamille
                  householdId={household.id}
                  userId={currentUserId}
                />
                <ZoneDepart userId={currentUserId} />
                <ReglagesProximite userId={currentUserId} />
                <RecapReglages householdId={household.id} />
                <Suspension userId={currentUserId} />
              </>
            )}
            {/* Parcours simplifié du 29/12 : texte plus grand, contraste
                et animations tout en bas, dans « Mes réglages ». */}
            <ReglagesAffichageCarte />
          </div>
        </details>

        <button
          type="button"
          onClick={onSignOut}
          className="rise-in d-3 flex w-full items-center justify-center gap-2 px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
        >
          <LogOut aria-hidden className="h-4 w-4" />
          Se déconnecter
        </button>
      </div>
    </main>
  )
}

function InviteForm({
  householdId,
  onInvited,
  onCancel,
}: {
  householdId: string
  onInvited: () => void
  onCancel: () => void
}) {
  const { user } = useAuth()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<HouseholdRole>('parent')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return
    setError(null)
    setSubmitting(true)

    const { error: insertError } = await supabase
      .from('household_invitations')
      .insert({
        household_id: householdId,
        email: email.trim().toLowerCase(),
        role,
        invited_by: user.id,
      })

    if (insertError) {
      setError(messageErreur(insertError))
      setSubmitting(false)
      return
    }

    // Le lien de partage apparaît sur la ligne de l'invitation, ouverte
    // d'office : aucun e-mail ne part tant qu'aucun service n'est choisi.
    setEmail('')
    setRole('parent')
    setSubmitting(false)
    onInvited()
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="island-shell space-y-4 rounded-3xl p-5"
    >
      <h2 className="text-base font-bold text-[var(--forest)]">
        Inviter un adulte responsable
      </h2>
      <div>
        <label
          htmlFor="invite-email"
          className="block text-sm font-medium text-gray-700"
        >
          Email de l’adulte à inviter
        </label>
        <p className="mt-1 text-xs text-gray-600">
          Mooveee n’envoie aucun e-mail : vous recevez un lien à lui partager,
          par WhatsApp par exemple. Il se connecte avec cette adresse.
        </p>
        <input
          id="invite-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label
          htmlFor="invite-role"
          className="block text-sm font-medium text-gray-700"
        >
          Rôle dans le foyer
        </label>
        <select
          id="invite-role"
          value={role}
          onChange={(e) => setRole(e.target.value as HouseholdRole)}
          className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
        >
          {Object.entries(ROLE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => {
            setError(null)
            onCancel()
          }}
          className="w-full btn-ghost px-4 py-2 text-sm"
        >
          Annuler
        </button>
        <button
          type="submit"
          disabled={submitting || email.trim() === ''}
          className="w-full btn-lagoon px-4 py-2.5 text-sm font-semibold"
        >
          {submitting ? 'Création du lien…' : 'Créer le lien d’invitation'}
        </button>
      </div>
    </form>
  )
}

// Invitation en attente : le lien se partage par WhatsApp ou se copie.
// Aucun e-mail ne part de Mooveee pour l'instant (service non choisi).
function PendingInvitationRow({
  invitation,
  householdName,
  isAdmin,
  onChanged,
}: {
  invitation: Invitation
  householdName: string
  isAdmin: boolean
  onChanged: () => void
}) {
  // Ouverte d'office si l'invitation vient d'être créée (expiration à
  // 7 jours, donc création = expiration - 7 j) : le lien est sous les yeux
  // de l'administrateur au moment où il en a besoin.
  const creeeIlYa =
    Date.now() - (new Date(invitation.expires_at).getTime() - 7 * 86_400_000)
  const [open, setOpen] = useState(creeeIlYa < 2 * 60_000)
  const [origin, setOrigin] = useState('')
  const [copied, setCopied] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const expired = new Date(invitation.expires_at).getTime() < Date.now()
  const link = origin ? foyerInvitationLink(invitation.token, origin) : ''
  const message = origin ? foyerInvitationMessage(householdName, link) : ''

  async function copy() {
    try {
      await navigator.clipboard.writeText(message)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  async function remove() {
    setError(null)
    setRemoving(true)
    const { error: deleteError } = await supabase
      .from('household_invitations')
      .delete()
      .eq('id', invitation.id)
    setRemoving(false)
    if (deleteError) {
      setError(messageErreur(deleteError))
      return
    }
    onChanged()
  }

  return (
    <li>
      <LigneCarte
        icone={Mail}
        teinte="lavande"
        titre={<span className="break-all">{invitation.email}</span>}
        sousTitre={
          expired ? 'Lien expiré' : 'Invité·e · en attente de son accord'
        }
        statut="attente"
        libelleStatut={expired ? 'lien expiré' : 'invitation en attente'}
      />
      {isAdmin && (
        <div className="mt-2 px-2">
          {open && !expired ? (
            <div className="rounded-2xl border border-[var(--turquoise)] bg-[var(--menthe)] p-4 text-sm text-[var(--forest)]">
              <p>
                Aucun e-mail n’est parti : partagez vous-même ce lien avec{' '}
                {invitation.email}. Il est valable jusqu’au{' '}
                {new Date(invitation.expires_at).toLocaleDateString('fr-BE', {
                  timeZone: 'Europe/Brussels',
                  day: 'numeric',
                  month: 'long',
                })}{' '}
                et ne fonctionne qu’avec cette adresse : c’est la personne
                invitée qui accepte.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {origin && (
                  <a
                    href={whatsappShareUrl(message)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-lagoon px-4 py-2 text-sm font-semibold"
                  >
                    Partager par WhatsApp
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void copy()}
                  className="rounded-2xl border border-[var(--bordure)] bg-white px-4 py-2 text-sm font-semibold text-[var(--forest)]"
                >
                  {copied ? 'Message copié' : 'Copier le message'}
                </button>
              </div>
              {origin && (
                <p className="mt-2 break-all font-mono text-xs text-[var(--turquoise-deep)]">
                  {link}
                </p>
              )}
            </div>
          ) : (
            !expired && (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="text-sm font-semibold text-[var(--turquoise-deep)] underline"
              >
                Partager le lien d’invitation
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => void remove()}
            disabled={removing}
            className="mt-1 block text-sm text-gray-600 underline"
          >
            {expired ? 'Retirer et réinviter' : 'Retirer l’invitation'}
          </button>
          {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
        </div>
      )}
    </li>
  )
}

// Planche 87 : texte plus grand, contraste renforcé, sans animations.
// Réglage propre à cet appareil, appliqué tout de suite.
function ReglagesAffichageCarte() {
  const [r, setR] = useState<ReglagesAffichage>(REGLAGES_PAR_DEFAUT)
  useEffect(() => {
    setR(lireReglages())
  }, [])

  function basculer(cle: keyof ReglagesAffichage) {
    const suivant = { ...r, [cle]: !r[cle] }
    setR(suivant)
    enregistrerReglages(suivant)
  }

  const options: Array<[keyof ReglagesAffichage, string, LucideIcon]> = [
    ['grandTexte', 'Texte plus grand', Type],
    ['contraste', 'Contraste renforcé', Palette],
    ['sansAnimation', 'Sans animations', Zap],
  ]

  return (
    <fieldset className="space-y-3">
      <legend className="sr-only">Affichage</legend>
      <p className="flex items-center gap-2 text-sm text-gray-600" aria-hidden>
        <Eye className="h-4 w-4" />
        <span>
          <span className="font-bold text-[var(--forest)]">Affichage</span> ·
          sur cet appareil seulement
        </span>
      </p>
      <p className="sr-only">Sur cet appareil seulement.</p>
      {options.map(([cle, libelle, Icone]) => (
        <label
          key={cle}
          className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] px-4 py-3.5 has-[:checked]:border-[var(--turquoise)] has-[:checked]:bg-[var(--menthe)]"
        >
          <Pastille icone={Icone} teinte="creme" />
          <span className="min-w-0 flex-1 font-bold text-[var(--forest)]">
            {libelle}
          </span>
          <input
            type="checkbox"
            checked={r[cle]}
            onChange={() => basculer(cle)}
            className="h-6 w-6 shrink-0 accent-[var(--turquoise)]"
          />
        </label>
      ))}
    </fieldset>
  )
}

// Planche 03 : on ne reste jamais dans un foyer contre son gré. Deux
// temps pour éviter le geste malheureux ; la base refuse et explique si
// partir laisserait quelqu'un dans l'embarras (0040).
function QuitterFoyer({
  householdId,
  onLeft,
}: {
  householdId: string
  onLeft: () => void
}) {
  const [confirmer, setConfirmer] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function quitter() {
    setErreur(null)
    setEnvoi(true)
    const { error } = await supabase.rpc('leave_household', {
      p_household: householdId,
    })
    setEnvoi(false)
    if (error) {
      setErreur(messageErreur(error))
      setConfirmer(false)
      return
    }
    onLeft()
  }

  return (
    <div className="text-center">
      {!confirmer ? (
        <button
          type="button"
          onClick={() => setConfirmer(true)}
          className="text-sm text-gray-600 underline"
        >
          Quitter ce foyer
        </button>
      ) : (
        <div className="rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-left text-sm">
          <p>
            Vous ne verrez plus les enfants, les activités ni les trajets de ce
            foyer, et vous quitterez les cercles où vous le représentiez. Rien
            n’est effacé pour les autres membres.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmer(false)}
              className="w-full btn-ghost px-3 py-2 text-sm"
            >
              Rester
            </button>
            <button
              type="button"
              disabled={envoi}
              onClick={() => void quitter()}
              className="w-full rounded-2xl border border-red-200 px-3 py-2 text-sm font-medium text-red-700"
            >
              {envoi ? 'Un instant…' : 'Quitter le foyer'}
            </button>
          </div>
        </div>
      )}
      {erreur && (
        <p className="mt-2 rounded-md bg-red-50 p-3 text-left text-sm text-red-800">
          {erreur}
        </p>
      )}
    </div>
  )
}

// L'invité arrive par le lien (/invitation-foyer) sans foyer : il voit
// qui l'invite et rejoint d'un geste. Rien ne se fait sans ce clic.
function AcceptInvitationCard({ onAccepted }: { onAccepted: () => void }) {
  const [token] = useState(() =>
    typeof window === 'undefined' ? null : readFoyerInvitation(),
  )
  const [preview, setPreview] = useState<{
    household_name: string
    inviter_first_name: string | null
    expired: boolean
    already_in_household: boolean
  } | null>(null)
  const [checked, setChecked] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    void supabase
      .rpc('household_invitation_preview', { p_token: token })
      .then(({ data }) => {
        setPreview(data?.[0] ?? null)
        setChecked(true)
      })
  }, [token])

  if (!token || !checked) return null

  // Planche 03 : refuser est un vrai choix, enregistré, pas seulement
  // « pas maintenant ».
  async function decline() {
    if (!token) return
    setError(null)
    setSubmitting(true)
    const { error: rpcError } = await supabase.rpc(
      'decline_household_invitation',
      { p_token: token },
    )
    setSubmitting(false)
    if (rpcError) {
      setError(messageErreur(rpcError))
      return
    }
    forgetFoyerInvitation()
    setChecked(false)
  }

  async function accept() {
    if (!token) return
    setError(null)
    setSubmitting(true)
    const { error: rpcError } = await supabase.rpc(
      'accept_household_invitation',
      { p_token: token },
    )
    setSubmitting(false)
    if (rpcError) {
      setError(messageErreur(rpcError))
      return
    }
    forgetFoyerInvitation()
    onAccepted()
  }

  return (
    <div className="px-4 pt-8">
      <div className="mx-auto w-full max-w-lg space-y-4">
        {!preview ? (
          <>
            <TitreEcran titre="Invitation" />
            <LigneCarte
              icone={Mail}
              teinte="lavande"
              statut="alerte"
              libelleStatut="invitation inutilisable"
              titre="Ce lien d’invitation ne correspond pas au compte connecté. Il ne fonctionne qu’avec l’adresse e-mail qui a été invitée."
            />
            <button
              type="button"
              onClick={() => {
                forgetFoyerInvitation()
                setChecked(false)
              }}
              className="btn-ghost px-4 py-2 text-sm"
            >
              Ignorer
            </button>
          </>
        ) : preview.already_in_household ? (
          <>
            <TitreEcran
              titre={`${preview.inviter_first_name ?? 'Un parent'} vous invite`}
              sousTitre={`Rejoindre ${preview.household_name}`}
            />
            <LigneCarte
              icone={Users}
              teinte="peche"
              statut="alerte"
              libelleStatut="déjà dans un foyer"
              titre="Vous faites déjà partie d’un foyer"
              sousTitre="Un compte ne peut appartenir qu’à un seul foyer. Pour rejoindre celui-ci, quittez d’abord le vôtre depuis « Mon foyer », puis rouvrez le lien."
            />
            <button
              type="button"
              onClick={() => {
                forgetFoyerInvitation()
                setChecked(false)
              }}
              className="btn-ghost px-4 py-2 text-sm"
            >
              Ignorer l’invitation
            </button>
          </>
        ) : preview.expired ? (
          <>
            <TitreEcran titre="Invitation expirée" />
            <LigneCarte
              icone={Mail}
              teinte="peche"
              statut="alerte"
              libelleStatut="invitation expirée"
              titre={
                <>
                  Cette invitation a expiré. Demandez un nouveau lien à{' '}
                  {preview.inviter_first_name ??
                    'la personne qui vous a invité'}
                  .
                </>
              }
            />
          </>
        ) : (
          <>
            <TitreEcran
              titre={`${preview.inviter_first_name ?? 'Un parent'} vous invite`}
              sousTitre={`Rejoindre ${preview.household_name}`}
            />
            <LigneCarte
              actif
              icone={Users}
              teinte="blanc"
              statut="info"
              libelleStatut="à savoir"
              titre="Vous verrez les enfants, les activités et les trajets de ce foyer"
              sousTitre="Vous pourrez les organiser ensemble."
            />
            {error && (
              <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
                {error}
              </p>
            )}
            <Illustration icone={ShieldCheck} teinte="lavande" />
            <BoutonBas
              icone={Check}
              onClick={() => void accept()}
              disabled={submitting}
            >
              {submitting ? 'Un instant…' : 'Rejoindre le foyer'}
            </BoutonBas>
            <BoutonBas
              variante="secondaire"
              icone={X}
              onClick={() => void decline()}
              disabled={submitting}
            >
              Refuser
            </BoutonBas>
            <button
              type="button"
              onClick={() => {
                forgetFoyerInvitation()
                setChecked(false)
              }}
              className="w-full px-4 py-2 text-sm text-gray-600 underline"
            >
              Pas maintenant
            </button>
          </>
        )}
      </div>
    </div>
  )
}
