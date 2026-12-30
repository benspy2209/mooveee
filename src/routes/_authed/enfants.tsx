import { useCallback, useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Baby, Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { AdultesAutorises } from '@/components/AdultesAutorises'
import { ChoixCouleurEnfant, PastilleEnfant } from '@/components/CouleurEnfant'
import {
  TEINTE_ENFANT,
  couleurProposee,
  couleursEnfants,
} from '@/lib/couleur-enfant'
import {
  BoutonBas,
  BoutonBasLien,
  Illustration,
  LigneCarte,
  TitreEcran,
} from '@/components/ui-mooveee'

import type { FormEvent } from 'react'
import type { CouleurEnfant } from '@/lib/couleur-enfant'
import { messageErreur } from '@/lib/erreurs'

interface Child {
  id: string
  first_name: string
  birth_year: number | null
  photo_url: string | null
  photo_consent: boolean
  booster_seat: boolean
  color: string | null
}

const CURRENT_YEAR = new Date().getFullYear()

// Bucket privé (migration 0004). children.photo_url stocke le chemin
// relatif {household_id}/{child_id}.{ext}, jamais une URL publique.
const PHOTO_BUCKET = 'child-photos'
const SIGNED_URL_TTL_SECONDS = 3600 // 1 h maximum

// Validation côté client, par confort uniquement : la validation qui
// fait autorité est côté serveur, via les contraintes du bucket
// (allowed_mime_types jpeg/png/webp, file_size_limit 5 Mo — 0004).
const PHOTO_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
const PHOTO_MAX_BYTES = 5 * 1024 * 1024

export const Route = createFileRoute('/_authed/enfants')({
  component: EnfantsPage,
})

function EnfantsPage() {
  const { user } = useAuth()
  const userId = user?.id ?? null

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [householdId, setHouseholdId] = useState<string | null>(null)
  const [children, setChildren] = useState<Array<Child>>([])
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({})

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

    const { data: childrenData, error: childrenError } = await supabase
      .from('children')
      .select(
        'id, first_name, birth_year, photo_url, photo_consent, booster_seat, color',
      )
      .eq('household_id', membership.household_id)
      .order('created_at')

    if (childrenError) {
      setLoadError(messageErreur(childrenError))
      setLoading(false)
      return
    }

    // URLs signées de courte durée, demandées UNIQUEMENT pour les
    // enfants dont photo_consent est true. Sans consentement, aucune
    // signature n'est même demandée (§9.2).
    const consented = childrenData.filter((c) => c.photo_consent && c.photo_url)
    const urls: Record<string, string> = {}
    if (consented.length > 0) {
      const { data: signed } = await supabase.storage
        .from(PHOTO_BUCKET)
        .createSignedUrls(
          consented.map((c) => c.photo_url as string),
          SIGNED_URL_TTL_SECONDS,
        )
      signed?.forEach((entry, index) => {
        if (entry.signedUrl) {
          urls[consented[index].id] = entry.signedUrl
        }
      })
    }

    setHouseholdId(membership.household_id)
    setChildren(childrenData)
    setPhotoUrls(urls)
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
      <main className="min-h-screen px-4 py-8">
        <div className="mx-auto w-full max-w-lg space-y-4">
          <TitreEcran
            titre="Les enfants du foyer"
            sousTitre="Vous devez d’abord créer ou rejoindre un foyer avant d’ajouter des enfants."
          />
          <Illustration icone={Baby} teinte="menthe" />
          <BoutonBasLien to="/foyer">Aller à mon foyer</BoutonBasLien>
        </div>
      </main>
    )
  }

  return (
    <ChildrenScreen
      householdId={householdId}
      children={children}
      photoUrls={photoUrls}
      onChanged={() => void load()}
    />
  )
}

function ChildrenScreen({
  householdId,
  children,
  photoUrls,
  onChanged,
}: {
  householdId: string
  children: Array<Child>
  photoUrls: Record<string, string>
  onChanged: () => void
}) {
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  // Une couleur par enfant, la même partout (lib/couleur-enfant).
  const couleurs = couleursEnfants(children)

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <TitreEcran
          titre="Les enfants du foyer"
          sousTitre="Données minimales, visibles seulement par ce foyer"
        />

        {children.length === 0 && !adding && (
          <>
            <p className="text-sm text-gray-600">
              Aucun enfant pour le moment. Ajoutez un premier enfant pour
              préparer vos trajets.
            </p>
            <Illustration icone={Baby} teinte="soleil" />
          </>
        )}

        {/* Topo point 13 : un cadre par enfant, sa carte en haut et ses
            adultes autorisés juste dessous, un vrai espace avant le suivant. */}
        <ul className="space-y-6">
          {children.map((child) =>
            editingId === child.id ? (
              <li key={child.id} className="island-shell rounded-3xl p-5">
                <ChildForm
                  householdId={householdId}
                  child={child}
                  couleurInitiale={
                    couleurs.get(child.id) ?? couleurProposee([])
                  }
                  onDone={() => {
                    setEditingId(null)
                    onChanged()
                  }}
                  onCancel={() => setEditingId(null)}
                />
              </li>
            ) : (
              <ChildRow
                key={child.id}
                child={child}
                couleur={couleurs.get(child.id) ?? couleurProposee([])}
                photoUrl={photoUrls[child.id] ?? null}
                onEdit={() => {
                  setAdding(false)
                  setEditingId(child.id)
                }}
                onDeleted={onChanged}
              />
            ),
          )}
        </ul>

        {adding ? (
          <div className="island-shell rounded-3xl p-5">
            <ChildForm
              householdId={householdId}
              couleurInitiale={couleurProposee(children)}
              onDone={() => {
                setAdding(false)
                onChanged()
              }}
              onCancel={() => setAdding(false)}
            />
          </div>
        ) : (
          <BoutonBas
            icone={Plus}
            onClick={() => {
              setEditingId(null)
              setAdding(true)
            }}
          >
            Ajouter un enfant
          </BoutonBas>
        )}
      </div>
    </main>
  )
}

function ChildRow({
  child,
  couleur,
  photoUrl,
  onEdit,
  onDeleted,
}: {
  child: Child
  couleur: CouleurEnfant
  photoUrl: string | null
  onEdit: () => void
  onDeleted: () => void
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleDelete() {
    setError(null)
    setDeleting(true)

    // Le cascade SQL ne supprime pas les objets Storage : suppression
    // explicite du fichier AVANT la ligne, pour ne jamais laisser de
    // photo orpheline en cas d'échec partiel.
    if (child.photo_url) {
      const { error: storageError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .remove([child.photo_url])

      if (storageError) {
        setError(messageErreur(storageError))
        setDeleting(false)
        return
      }
    }

    const { error: deleteError } = await supabase
      .from('children')
      .delete()
      .eq('id', child.id)

    if (deleteError) {
      setError(messageErreur(deleteError))
      setDeleting(false)
      return
    }

    onDeleted()
  }

  // Le consentement prime : photoUrl (URL signée) n'existe que si
  // photo_consent est true, la signature n'est jamais demandée sinon.
  const sousTitre = (
    <>
      {child.birth_year
        ? `Né(e) en ${child.birth_year}`
        : 'Année de naissance non renseignée'}
      {child.booster_seat && ' · Moins de 1,35 m (rehausseur)'}
    </>
  )

  return (
    <li
      className="island-shell space-y-2 rounded-3xl border-l-[6px] p-4"
      style={{ borderLeftColor: TEINTE_ENFANT[couleur].fort }}
    >
      <LigneCarte
        actif
        titre={child.first_name}
        sousTitre={sousTitre}
        droite={
          photoUrl ? (
            <img
              src={photoUrl}
              alt={`Photo de ${child.first_name}`}
              className="order-first h-12 w-12 shrink-0 rounded-full object-cover"
            />
          ) : (
            <PastilleEnfant
              initiale={child.first_name.charAt(0).toUpperCase()}
              teinte={TEINTE_ENFANT[couleur]}
              className="order-first"
            />
          )
        }
      />

      <div className="flex flex-wrap items-center justify-end gap-2">
        {confirmingDelete ? (
          <>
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
              className="rounded-2xl bg-red-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {deleting ? 'Suppression…' : 'Confirmer'}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onEdit}
              className="btn-ghost flex items-center gap-1.5 px-3.5 py-1.5 text-sm"
            >
              <Pencil aria-hidden className="h-4 w-4" />
              Modifier
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="flex items-center gap-1.5 rounded-2xl border border-red-200 px-3.5 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
            >
              <Trash2 aria-hidden className="h-4 w-4" />
              Supprimer
            </button>
          </>
        )}
      </div>

      {confirmingDelete && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          Supprimer {child.first_name} du foyer ? Sa photo éventuelle sera aussi
          supprimée. Cette action est définitive.
        </p>
      )}

      {error && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>
      )}
      <AdultesAutorises childId={child.id} prenom={child.first_name} />
    </li>
  )
}

function ChildForm({
  householdId,
  child,
  couleurInitiale,
  onDone,
  onCancel,
}: {
  householdId: string
  child?: Child
  couleurInitiale: CouleurEnfant
  onDone: () => void
  onCancel: () => void
}) {
  const [firstName, setFirstName] = useState(child?.first_name ?? '')
  const [birthYear, setBirthYear] = useState(
    child?.birth_year ? String(child.birth_year) : '',
  )
  const [boosterSeat, setBoosterSeat] = useState(child?.booster_seat ?? false)
  // Couleur proposée (la première libre du foyer), modifiable.
  const [couleur, setCouleur] = useState<CouleurEnfant>(couleurInitiale)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoConsent, setPhotoConsent] = useState(
    child?.photo_consent ?? false,
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Mémorise l'id créé pour ne pas insérer deux fois si l'upload de la
  // photo échoue et que le formulaire est re-soumis.
  const [createdChildId, setCreatedChildId] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (photoFile) {
      if (!photoConsent) {
        setError(
          'Pour enregistrer une photo, vous devez cocher la case de ' +
            'consentement ci-dessous.',
        )
        return
      }
      if (!(photoFile.type in PHOTO_EXTENSIONS)) {
        setError('Format non accepté. Formats autorisés : JPEG, PNG ou WebP.')
        return
      }
      if (photoFile.size > PHOTO_MAX_BYTES) {
        setError('La photo dépasse la taille maximale de 5 Mo.')
        return
      }
    }

    setSubmitting(true)

    const values = {
      first_name: firstName.trim(),
      birth_year: birthYear === '' ? null : Number(birthYear),
      booster_seat: boosterSeat,
      photo_consent: photoConsent,
      color: couleur,
    }

    // 1. Ligne enfant (sans photo pour une création : le chemin de
    //    stockage a besoin de l'id).
    let childId = child?.id ?? createdChildId
    if (!childId) {
      const { data: created, error: insertError } = await supabase
        .from('children')
        .insert({ ...values, household_id: householdId })
        .select('id')
        .single()

      if (insertError) {
        setError(messageErreur(insertError))
        setSubmitting(false)
        return
      }
      childId = created.id
      setCreatedChildId(created.id)
    } else if (child) {
      const { error: updateError } = await supabase
        .from('children')
        .update({ ...values, updated_at: new Date().toISOString() })
        .eq('id', child.id)

      if (updateError) {
        setError(messageErreur(updateError))
        setSubmitting(false)
        return
      }
    }

    // 2. Fichier dans Storage. Le cascade SQL ne touche pas aux objets
    //    Storage : remplacement et retrait de consentement suppriment
    //    explicitement l'ancien fichier.
    const oldPath = child?.photo_url ?? null
    let newPath = oldPath

    if (!photoConsent && oldPath) {
      // Consentement retiré : le fichier est supprimé, pas seulement masqué.
      const { error: removeError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .remove([oldPath])

      if (removeError) {
        setError(messageErreur(removeError))
        setSubmitting(false)
        return
      }
      newPath = null
    } else if (photoFile) {
      const extension = PHOTO_EXTENSIONS[photoFile.type]
      newPath = `${householdId}/${childId}.${extension}`

      const { error: uploadError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(newPath, photoFile, {
          upsert: true,
          contentType: photoFile.type,
        })

      if (uploadError) {
        setError(
          `La photo n’a pas pu être enregistrée : ${messageErreur(uploadError)}. ` +
            'Les autres informations ont bien été sauvegardées, vous pouvez ' +
            'réessayer.',
        )
        setSubmitting(false)
        return
      }

      // Extension différente = chemin différent : l'ancien fichier ne
      // serait pas écrasé par l'upsert, on le supprime.
      if (oldPath && oldPath !== newPath) {
        await supabase.storage.from(PHOTO_BUCKET).remove([oldPath])
      }
    }

    // 3. Chemin relatif en base (jamais d'URL publique).
    if (newPath !== oldPath || !child) {
      const { error: pathError } = await supabase
        .from('children')
        .update({ photo_url: newPath })
        .eq('id', childId)

      if (pathError) {
        setError(messageErreur(pathError))
        setSubmitting(false)
        return
      }
    }

    onDone()
  }

  const idPrefix = child ? `child-${child.id}` : 'child-new'

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <h2 className="text-lg font-bold text-[var(--forest)]">
        {child ? `Modifier ${child.first_name}` : 'Ajouter un enfant'}
      </h2>

      <div>
        <label
          htmlFor={`${idPrefix}-first-name`}
          className="block text-sm font-medium text-gray-700"
        >
          Prénom
        </label>
        <input
          id={`${idPrefix}-first-name`}
          type="text"
          required
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          className="mt-1 w-full field-lagoon px-4 py-3 text-base"
        />
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-birth-year`}
          className="block text-sm font-medium text-gray-700"
        >
          Année de naissance
        </label>
        <input
          id={`${idPrefix}-birth-year`}
          type="number"
          min={CURRENT_YEAR - 25}
          max={CURRENT_YEAR}
          value={birthYear}
          onChange={(e) => setBirthYear(e.target.value)}
          className="mt-1 w-full field-lagoon px-4 py-3 text-base"
        />
        <p className="mt-1 text-xs text-gray-500">
          Seule l’année est demandée, jamais la date complète.
        </p>
      </div>

      {/* Lot 5 (étape 2) : sous 1,35 m, le rehausseur est obligatoire ;
          aucune réservation ne passe tant que personne ne le fournit. */}
      <fieldset className="text-sm text-gray-700">
        <legend className="font-medium">Moins de 1,35 m ?</legend>
        <div className="mt-1 flex gap-4">
          {(
            [
              [true, 'Oui'],
              [false, 'Non'],
            ] as const
          ).map(([valeur, libelle]) => (
            <label key={libelle} className="flex items-center gap-2">
              <input
                type="radio"
                name="moins-135"
                checked={boosterSeat === valeur}
                onChange={() => setBoosterSeat(valeur)}
              />
              {libelle}
            </label>
          ))}
        </div>
        <span className="mt-1 block text-xs text-gray-500">
          Sous 1,35 m, un rehausseur est obligatoire : Mooveee demandera qui le
          fournit à chaque réservation.
        </span>
      </fieldset>

      <ChoixCouleurEnfant
        valeur={couleur}
        onChange={setCouleur}
        nom={`${idPrefix}-couleur`}
      />

      <div>
        <label
          htmlFor={`${idPrefix}-photo`}
          className="block text-sm font-medium text-gray-700"
        >
          Photo (optionnelle)
        </label>
        <input
          id={`${idPrefix}-photo`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
          className="mt-1 w-full text-sm text-gray-700 file:mr-3 file:rounded-md file:border file:border-gray-300 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-gray-700 hover:file:bg-gray-100"
        />
        <p className="mt-1 text-xs text-gray-500">
          JPEG, PNG ou WebP, 5 Mo maximum.
          {child?.photo_url && ' La nouvelle photo remplacera l’actuelle.'}
        </p>
      </div>

      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          checked={photoConsent}
          onChange={(e) => setPhotoConsent(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
        />
        <span>
          J’autorise explicitement l’enregistrement et l’affichage de la photo
          de cet enfant dans l’application. Si je retire cette autorisation, la
          photo est supprimée.
        </span>
      </label>

      {error && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>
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
          disabled={submitting || firstName.trim() === ''}
          className="flex w-full items-center justify-center gap-2 btn-lagoon px-4 py-2.5 text-sm font-semibold"
        >
          <Check aria-hidden className="h-4 w-4" />
          {submitting ? 'Enregistrement…' : child ? 'Enregistrer' : 'Ajouter'}
        </button>
      </div>
    </form>
  )
}
