import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Baby, CalendarHeart, Mail } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { RelationsFamilles } from '@/components/RelationsFamilles'
import { whatsappShareUrl } from '@/lib/invitation'
import {
  foyerInvitationLink,
  foyerInvitationMessage,
  forgetFoyerInvitation,
  readFoyerInvitation,
} from '@/lib/invitation-foyer'

import type { FormEvent } from 'react'
import type { Database } from '@/types/database'
import {
  REGLAGES_PAR_DEFAUT,
  enregistrerReglages,
  lireReglages,
} from '@/lib/affichage'
import type { ReglagesAffichage } from '@/lib/affichage'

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
      setLoadError(membershipError.message)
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
      setLoadError(firstError?.message ?? 'Réponse inattendue du serveur')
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
            Une erreur est survenue : {loadError}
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
    <HouseholdScreen
      household={household}
      currentUserId={userId}
      onChanged={() => void load()}
      onSignOut={() => void signOut()}
    />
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
      setError(householdError.message)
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
      setError(memberError.message)
      setSubmitting(false)
      return
    }

    onCreated()
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm island-shell rounded-3xl p-8">
        <h1 className="display-title text-2xl font-semibold">
          Créez votre foyer
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          Vous n’appartenez encore à aucun foyer. Donnez-lui un nom pour
          commencer, par exemple le nom de votre famille.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="household-name"
              className="block text-sm font-medium text-gray-700"
            >
              Nom du foyer
            </label>
            <input
              id="household-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
            />
          </div>

          {error && (
            <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
              Une erreur est survenue : {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || name.trim() === ''}
            className="w-full btn-lagoon px-4 py-2.5 text-sm font-semibold"
          >
            {submitting ? 'Création en cours…' : 'Créer le foyer'}
          </button>
        </form>
      </div>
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

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <div className="island-shell rise-in rounded-3xl p-8">
          <p className="island-kicker">Mon foyer</p>
          <h1 className="display-title mt-1 text-3xl font-semibold">
            {household.name}
          </h1>

          <ul className="mt-6 space-y-3">
            {household.members.map((member, index) => (
              <li key={member.id} className="flex items-center gap-3">
                <span className={`avatar-dot alt-${index % 3}`}>
                  {(member.users?.first_name ?? '?').charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {member.users
                    ? `${member.users.first_name}${member.users.last_name ? ` ${member.users.last_name}` : ''}`
                    : 'Profil non renseigné'}
                  {member.user_id === currentUserId && (
                    <span className="font-normal text-gray-400"> (vous)</span>
                  )}
                </span>
                <span className="btn-ghost px-3 py-1 text-xs">
                  {ROLE_LABELS[member.role]}
                </span>
              </li>
            ))}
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

          {isAdmin && (
            <InviteForm householdId={household.id} onInvited={onChanged} />
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Link
            to="/enfants"
            className="island-shell feature-card rise-in d-1 flex flex-col items-start gap-2 rounded-3xl p-5"
          >
            <span className="avatar-dot alt-1">
              <Baby size={18} aria-hidden />
            </span>
            <span className="text-sm font-semibold">Les enfants</span>
            <span className="text-xs" style={{ color: 'var(--sea-ink-soft)' }}>
              Profils et photos du foyer
            </span>
          </Link>

          <Link
            to="/activites"
            className="island-shell feature-card rise-in d-2 flex flex-col items-start gap-2 rounded-3xl p-5"
          >
            <span className="avatar-dot alt-2">
              <CalendarHeart size={18} aria-hidden />
            </span>
            <span className="text-sm font-semibold">Les activités</span>
            <span className="text-xs" style={{ color: 'var(--sea-ink-soft)' }}>
              Foot, musique, école… et leurs trajets
            </span>
          </Link>
        </div>

        <RelationsFamilles />

        <ReglagesAffichageCarte />

        <Link
          to="/qui-voit-quoi"
          className="block text-center text-sm text-gray-600 underline"
        >
          Qui voit quoi de mes informations
        </Link>

        <Link
          to="/decouvrir"
          className="block text-center text-sm text-gray-600 underline"
        >
          Revoir la visite de Mooveee
        </Link>

        {household.members.length > 1 && (
          <QuitterFoyer householdId={household.id} onLeft={onChanged} />
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="rise-in d-3 w-full px-4 py-2 text-sm text-gray-500 hover:text-gray-700"
        >
          Se déconnecter
        </button>
      </div>
    </main>
  )
}

function InviteForm({
  householdId,
  onInvited,
}: {
  householdId: string
  onInvited: () => void
}) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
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
      setError(insertError.message)
      setSubmitting(false)
      return
    }

    // Le lien de partage apparaît sur la ligne de l'invitation, ouverte
    // d'office : aucun e-mail ne part tant qu'aucun service n'est choisi.
    setEmail('')
    setRole('parent')
    setOpen(false)
    setSubmitting(false)
    onInvited()
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-6 w-full btn-lagoon px-4 py-2.5 text-sm font-semibold"
      >
        Inviter un adulte responsable
      </button>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      <div>
        <label
          htmlFor="invite-email"
          className="block text-sm font-medium text-gray-700"
        >
          Email de l’adulte à inviter
        </label>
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
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          Une erreur est survenue : {error}
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => {
            setOpen(false)
            setError(null)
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
          {submitting ? 'Envoi…' : 'Inviter'}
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
      setError(deleteError.message)
      return
    }
    onChanged()
  }

  return (
    <li>
      <div className="flex items-center gap-3 opacity-80">
        <span className="avatar-dot" style={{ opacity: 0.45 }}>
          <Mail size={15} aria-hidden />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm">
          {invitation.email}
        </span>
        <span className="btn-ghost px-3 py-1 text-xs">
          {expired ? 'Lien expiré' : 'Invité·e'}
        </span>
      </div>
      {isAdmin && (
        <div className="mt-2 pl-11">
          {open && !expired ? (
            <div className="rounded-md border border-blue-100 bg-blue-50 p-3 text-sm text-blue-900">
              <p>
                Envoyez ce lien à {invitation.email}. Il est valable jusqu’au{' '}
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
                    className="btn-lagoon px-3.5 py-1.5 text-sm font-semibold"
                  >
                    Partager par WhatsApp
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void copy()}
                  className="rounded-md border border-blue-200 bg-white px-3.5 py-1.5 text-sm font-medium text-blue-800"
                >
                  {copied ? 'Message copié' : 'Copier le message'}
                </button>
              </div>
              {origin && (
                <p className="mt-2 break-all font-mono text-xs text-blue-700">
                  {link}
                </p>
              )}
            </div>
          ) : (
            !expired && (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="text-xs font-medium text-teal-800 underline"
              >
                Partager le lien d’invitation
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => void remove()}
            disabled={removing}
            className="mt-1 block text-xs text-gray-500 underline"
          >
            {expired ? 'Retirer et réinviter' : 'Retirer l’invitation'}
          </button>
          {error && (
            <p className="mt-1 text-xs text-red-700">
              Une erreur est survenue : {error}
            </p>
          )}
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

  const options: Array<[keyof ReglagesAffichage, string]> = [
    ['grandTexte', 'Texte plus grand'],
    ['contraste', 'Contraste renforcé'],
    ['sansAnimation', 'Sans animations'],
  ]

  return (
    <fieldset className="island-shell rounded-3xl p-5">
      <legend className="sr-only">Affichage</legend>
      <p className="text-sm font-semibold text-gray-900" aria-hidden>
        Affichage
      </p>
      <p className="mt-1 text-xs text-gray-500">Sur cet appareil seulement.</p>
      <div className="mt-3 space-y-2">
        {options.map(([cle, libelle]) => (
          <label key={cle} className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={r[cle]}
              onChange={() => basculer(cle)}
              className="h-4 w-4"
            />
            {libelle}
          </label>
        ))}
      </div>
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
      setErreur(error.message)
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
        <div className="rounded-md border border-gray-200 p-4 text-left text-sm">
          <p>
            Vous ne verrez plus les enfants, les activités ni les trajets de ce
            foyer, et vous quitterez les hubs où vous le représentiez. Rien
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
              className="w-full rounded-md border border-red-200 px-3 py-2 text-sm font-medium text-red-700"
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
      setError(rpcError.message)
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
      setError(rpcError.message)
      return
    }
    forgetFoyerInvitation()
    onAccepted()
  }

  return (
    <div className="px-4 pt-8">
      <div className="mx-auto w-full max-w-sm island-shell rounded-3xl p-6">
        {!preview ? (
          <>
            <p className="text-sm text-gray-800">
              Ce lien d’invitation ne correspond pas au compte connecté. Il ne
              fonctionne qu’avec l’adresse e-mail qui a été invitée.
            </p>
            <button
              type="button"
              onClick={() => {
                forgetFoyerInvitation()
                setChecked(false)
              }}
              className="mt-3 btn-ghost px-3.5 py-1.5 text-sm"
            >
              Ignorer
            </button>
          </>
        ) : preview.expired ? (
          <p className="text-sm text-gray-800">
            Cette invitation a expiré. Demandez un nouveau lien à{' '}
            {preview.inviter_first_name ?? 'la personne qui vous a invité'}.
          </p>
        ) : (
          <>
            <h2 className="display-title text-xl font-semibold">
              Rejoindre {preview.household_name}
            </h2>
            <p className="mt-2 text-sm text-gray-700">
              {preview.inviter_first_name ?? 'Un parent'} vous invite à
              rejoindre ce foyer. Vous verrez ses enfants, ses activités et ses
              trajets, et vous pourrez les organiser ensemble.
            </p>
            {error && (
              <p className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800">
                {error}
              </p>
            )}
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  forgetFoyerInvitation()
                  setChecked(false)
                }}
                className="w-full btn-ghost px-4 py-2 text-sm"
              >
                Pas maintenant
              </button>
              <button
                type="button"
                onClick={() => void decline()}
                disabled={submitting}
                className="w-full btn-ghost px-4 py-2 text-sm"
              >
                Refuser
              </button>
              <button
                type="button"
                onClick={() => void accept()}
                disabled={submitting}
                className="w-full btn-lagoon px-4 py-2.5 text-sm font-semibold"
              >
                {submitting ? 'Un instant…' : 'Rejoindre le foyer'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
