import { useEffect, useState } from 'react'
import { Car, KeyRound, ShieldCheck } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'

// Lot 8 (étape 2) : qui vient chercher l'enfant. La photo, la voiture et
// la plaque (si le conducteur l'accepte) ne sont visibles que par les
// familles qui ont un trajet réservé avec lui (décision g, 0058). Le mot
// de passe de famille n'est montré au conducteur que le jour J.

const BUCKET = 'driver-photos'
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
const CARTE =
  'rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-[var(--forest)]'
const CHAMP = 'mt-1 w-full field-lagoon px-3 py-2 text-sm'

// L'écran assurance attend la validation du juriste : tant qu'il n'est
// pas validé, aucun lien n'y mène en production.
export const ASSURANCE_VALIDEE = false as boolean
export function lienAssuranceVisible(): boolean {
  return ASSURANCE_VALIDEE || import.meta.env.DEV
}

export function LienAssurance() {
  if (!lienAssuranceVisible()) return null
  return (
    <Link
      to="/assurance"
      className="flex items-center gap-2 text-sm font-semibold text-[var(--turquoise-deep)] underline"
    >
      <ShieldCheck aria-hidden className="h-4 w-4" />
      Et si un accident arrivait ?
    </Link>
  )
}

export function MaVoiture({ userId }: { userId: string }) {
  const [charge, setCharge] = useState(false)
  const [modele, setModele] = useState('')
  const [couleur, setCouleur] = useState('')
  const [plaque, setPlaque] = useState('')
  const [montrerPlaque, setMontrerPlaque] = useState(false)
  const [photoPath, setPhotoPath] = useState<string | null>(null)
  const [apercu, setApercu] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    void supabase
      .from('driver_profiles')
      .select('car_model, car_color, plate, share_plate, photo_path')
      .eq('user_id', userId)
      .maybeSingle()
      .then(async ({ data }) => {
        if (data) {
          setModele(data.car_model ?? '')
          setCouleur(data.car_color ?? '')
          setPlaque(data.plate ?? '')
          setMontrerPlaque(data.share_plate)
          setPhotoPath(data.photo_path)
          if (data.photo_path) {
            const { data: s } = await supabase.storage
              .from(BUCKET)
              .createSignedUrl(data.photo_path, 3600)
            setApercu(s?.signedUrl ?? null)
          }
        }
        setCharge(true)
      })
  }, [userId])

  async function enregistrer(photo: File | null) {
    setErreur(null)
    setMessage(null)
    setEnvoi(true)
    let chemin = photoPath
    if (photo) {
      const ext = EXTENSIONS[photo.type] as string | undefined
      if (!ext || photo.size > 5 * 1024 * 1024) {
        setEnvoi(false)
        setErreur('Photo JPEG, PNG ou WebP de 5 Mo au plus.')
        return
      }
      chemin = `${userId}/photo.${ext}`
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(chemin, photo, { upsert: true, contentType: photo.type })
      if (error) {
        setEnvoi(false)
        setErreur(messageErreur(error))
        return
      }
      if (photoPath && photoPath !== chemin) {
        await supabase.storage.from(BUCKET).remove([photoPath])
      }
    }
    const { error } = await supabase.from('driver_profiles').upsert({
      user_id: userId,
      car_model: modele.trim() || null,
      car_color: couleur.trim() || null,
      plate: plaque.trim() || null,
      share_plate: montrerPlaque && plaque.trim() !== '',
      photo_path: chemin,
      updated_at: new Date().toISOString(),
    })
    setEnvoi(false)
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setPhotoPath(chemin)
    if (photo) setApercu(URL.createObjectURL(photo))
    setMessage('Enregistré.')
  }

  if (!charge) return null

  return (
    <section className={CARTE}>
      <h2 className="flex items-center gap-2 font-bold">
        <Car aria-hidden className="h-5 w-5" />
        Quand je conduis
      </h2>
      <p className="mt-1 text-gray-700">
        Montré seulement aux familles qui ont un trajet réservé avec vous, pour
        que leur enfant vous reconnaisse.
      </p>
      <div className="mt-3 flex items-center gap-3">
        {apercu ? (
          <img
            src={apercu}
            alt="Votre photo"
            className="h-16 w-16 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--bordure)] text-xs text-gray-600">
            Photo
          </span>
        )}
        <label className="btn-ghost cursor-pointer px-3.5 py-2 text-sm">
          {apercu ? 'Changer la photo' : 'Ajouter une photo'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void enregistrer(f)
            }}
          />
        </label>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="block font-medium text-gray-700">
          Voiture
          <input
            value={modele}
            onChange={(e) => setModele(e.target.value)}
            placeholder="Ex. : Peugeot 308"
            className={CHAMP}
          />
        </label>
        <label className="block font-medium text-gray-700">
          Couleur
          <input
            value={couleur}
            onChange={(e) => setCouleur(e.target.value)}
            placeholder="Ex. : grise"
            className={CHAMP}
          />
        </label>
      </div>
      <label className="mt-2 block font-medium text-gray-700">
        Plaque (facultatif)
        <input
          value={plaque}
          onChange={(e) => setPlaque(e.target.value)}
          placeholder="Ex. : 1-ABC-123"
          className={CHAMP}
        />
      </label>
      <label className="mt-2 flex items-start gap-2 text-gray-700">
        <input
          type="checkbox"
          checked={montrerPlaque}
          disabled={plaque.trim() === ''}
          onChange={(e) => setMontrerPlaque(e.target.checked)}
          className="mt-1 h-4 w-4 accent-[var(--forest)]"
        />
        J’accepte de montrer ma plaque aux familles qui ont un trajet réservé
        avec moi.
      </label>
      {erreur && <p className="mt-2 text-red-700">{erreur}</p>}
      {message && <p className="mt-2 text-gray-700">{message}</p>}
      <button
        type="button"
        disabled={envoi}
        onClick={() => void enregistrer(null)}
        className="mt-3 btn-lagoon px-4 py-2.5 text-sm font-semibold"
      >
        {envoi ? 'Enregistrement…' : 'Enregistrer'}
      </button>
    </section>
  )
}

export function MotDePasseFamille({
  householdId,
  userId,
}: {
  householdId: string
  userId: string
}) {
  const [charge, setCharge] = useState(false)
  const [mot, setMot] = useState('')
  const [existe, setExiste] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    void supabase
      .from('household_passwords')
      .select('word')
      .eq('household_id', householdId)
      .maybeSingle()
      .then(({ data }) => {
        setMot(data?.word ?? '')
        setExiste(Boolean(data))
        setCharge(true)
      })
  }, [householdId])

  async function enregistrer() {
    setErreur(null)
    setMessage(null)
    const { error } = await supabase.from('household_passwords').upsert({
      household_id: householdId,
      word: mot.trim(),
      updated_by: userId,
      updated_at: new Date().toISOString(),
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setExiste(true)
    setMessage('Enregistré.')
  }

  async function retirer() {
    setErreur(null)
    const { error } = await supabase
      .from('household_passwords')
      .delete()
      .eq('household_id', householdId)
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setMot('')
    setExiste(false)
    setMessage('Mot de passe retiré.')
  }

  if (!charge) return null

  return (
    <section className={CARTE}>
      <h2 className="flex items-center gap-2 font-bold">
        <KeyRound aria-hidden className="h-5 w-5" />
        Mot de passe de famille (facultatif)
      </h2>
      <p className="mt-1 text-gray-700">
        Choisissez un mot que votre enfant connaît. Le jour du trajet, Mooveee
        le montre au conducteur, et votre enfant le lui demande avant de monter.
      </p>
      <input
        value={mot}
        onChange={(e) => setMot(e.target.value)}
        placeholder="Ex. : Pingouin"
        maxLength={40}
        className={CHAMP}
      />
      {erreur && <p className="mt-2 text-red-700">{erreur}</p>}
      {message && <p className="mt-2 text-gray-700">{message}</p>}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={mot.trim().length < 2}
          onClick={() => void enregistrer()}
          className="btn-lagoon px-4 py-2.5 text-sm font-semibold"
        >
          Enregistrer
        </button>
        {existe && (
          <button
            type="button"
            onClick={() => void retirer()}
            className="btn-ghost px-4 py-2.5 text-sm"
          >
            Retirer
          </button>
        )}
      </div>
    </section>
  )
}

export interface CarteConducteur {
  car_model: string | null
  car_color: string | null
  plate: string | null
  photo_path: string | null
}

export function QuiVientChercher({
  prenom,
  carte,
}: {
  prenom: string | null
  carte: CarteConducteur
}) {
  const [photo, setPhoto] = useState<string | null>(null)
  useEffect(() => {
    if (!carte.photo_path) return
    void supabase.storage
      .from(BUCKET)
      .createSignedUrl(carte.photo_path, 3600)
      .then(({ data }) => setPhoto(data?.signedUrl ?? null))
  }, [carte.photo_path])

  const voiture = [carte.car_model, carte.car_color].filter(Boolean).join(', ')
  if (!photo && !voiture && !carte.plate) return null
  return (
    <section
      aria-label="Qui vient chercher l’enfant"
      className={`${CARTE} flex items-center gap-3`}
    >
      {photo && (
        <img
          src={photo}
          alt={prenom ? `Photo de ${prenom}` : 'Photo du conducteur'}
          className="h-16 w-16 rounded-full object-cover"
        />
      )}
      <div>
        <p className="font-bold">
          {prenom ? `${prenom} vient chercher l’enfant` : 'Le conducteur'}
        </p>
        {voiture && <p className="text-gray-700">{voiture}</p>}
        {carte.plate && <p className="text-gray-700">Plaque {carte.plate}</p>}
      </div>
    </section>
  )
}
