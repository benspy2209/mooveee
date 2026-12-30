// Lot 13 (étape 2) : récapitulatif de la semaine.
// - RecapReglages (Mon foyer) : jour et heures de la notification et du
//   rappel. Seuls les adultes qui n'ont pas répondu sont prévenus, et rien
//   ne part si la semaine suivante est déjà couverte (0061).
// - Suspension (Mon foyer) : « Suspendre mes trajets du … au … ».
// - BoutonSemaineRemplie (calendrier) : « J'ai fini pour cette semaine »
//   (arrête seulement les relances pour soi ; rien n'est envoyé à personne).
import { useEffect, useState } from 'react'
import { CalendarClock, PauseCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { messageErreur } from '@/lib/erreurs'

const CARTE =
  'rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4 text-sm text-[var(--forest)]'
const CHAMP = 'mt-1 w-full field-lagoon px-3 py-2 text-sm'
const JOURS = [
  'Dimanche',
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
]
const HEURES = Array.from({ length: 24 }, (_, h) => h)

export function RecapReglages({ householdId }: { householdId: string }) {
  const [charge, setCharge] = useState(false)
  const [jour, setJour] = useState(0)
  const [heure, setHeure] = useState(18)
  const [rappel, setRappel] = useState(20)
  const [message, setMessage] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    void supabase
      .from('households')
      .select('recap_jour, recap_heure, rappel_heure')
      .eq('id', householdId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setJour(data.recap_jour)
          setHeure(data.recap_heure)
          setRappel(data.rappel_heure)
        }
        setCharge(true)
      })
  }, [householdId])

  async function enregistrer() {
    setErreur(null)
    setMessage(null)
    const { error } = await supabase.rpc('set_household_recap', {
      p_household: householdId,
      p_jour: jour,
      p_heure: heure,
      p_rappel: rappel,
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setMessage('Enregistré.')
  }

  if (!charge) return null
  return (
    <section className={CARTE}>
      <h2 className="flex items-center gap-2 font-bold">
        <CalendarClock aria-hidden className="h-5 w-5" />
        Préparer la semaine suivante
      </h2>
      <p className="mt-1 text-gray-700">
        S’il reste des trajets sans conducteur la semaine suivante, Mooveee
        prévient les adultes du foyer qui n’ont pas encore répondu, puis les
        relance. Si tout est couvert, personne n’est dérangé.
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <label className="text-xs font-semibold">
          Jour
          <select
            value={jour}
            onChange={(e) => setJour(Number(e.target.value))}
            className={CHAMP}
          >
            {JOURS.map((j, i) => (
              <option key={j} value={i}>
                {j}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold">
          Notification
          <select
            value={heure}
            onChange={(e) => setHeure(Number(e.target.value))}
            className={CHAMP}
          >
            {HEURES.map((h) => (
              <option key={h} value={h}>
                {h} h
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold">
          Rappel
          <select
            value={rappel}
            onChange={(e) => setRappel(Number(e.target.value))}
            className={CHAMP}
          >
            {HEURES.map((h) => (
              <option key={h} value={h}>
                {h} h
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="mt-2 text-xs text-gray-600">
        Chaque adulte qui conduit reçoit aussi son programme le lundi matin et
        un rappel la veille de chacun de ses trajets.
      </p>
      {erreur && <p className="mt-2 text-red-700">{erreur}</p>}
      {message && <p className="mt-2 text-gray-700">{message}</p>}
      <button
        type="button"
        onClick={() => void enregistrer()}
        className="mt-3 btn-lagoon px-4 py-2.5 text-sm font-semibold"
      >
        Enregistrer
      </button>
    </section>
  )
}

interface Suspension {
  id: string
  date_from: string
  date_to: string
}

function dateCourte(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString('fr-BE', {
    day: 'numeric',
    month: 'long',
  })
}

export function Suspension({ userId }: { userId: string }) {
  const [liste, setListe] = useState<Array<Suspension>>([])
  const [du, setDu] = useState('')
  const [au, setAu] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [cle, setCle] = useState(0)

  useEffect(() => {
    void supabase
      .from('user_suspensions')
      .select('id, date_from, date_to')
      .eq('user_id', userId)
      .gte('date_to', new Date().toISOString().slice(0, 10))
      .order('date_from')
      .then(({ data }) => setListe(data ?? []))
  }, [userId, cle])

  async function ajouter() {
    setErreur(null)
    const { error } = await supabase
      .from('user_suspensions')
      .insert({ user_id: userId, date_from: du, date_to: au })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setDu('')
    setAu('')
    setCle((c) => c + 1)
  }

  async function retirer(id: string) {
    setErreur(null)
    const { error } = await supabase
      .from('user_suspensions')
      .delete()
      .eq('id', id)
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setCle((c) => c + 1)
  }

  return (
    <section className={CARTE}>
      <h2 className="flex items-center gap-2 font-bold">
        <PauseCircle aria-hidden className="h-5 w-5" />
        Suspendre mes trajets
      </h2>
      <p className="mt-1 text-gray-700">
        Vacances, déplacement : pendant cette période, vous ne recevez ni
        récapitulatif ni rappel. Vos trajets déjà prévus ne changent pas.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="text-xs font-semibold">
          Du
          <input
            type="date"
            value={du}
            onChange={(e) => setDu(e.target.value)}
            className={CHAMP}
          />
        </label>
        <label className="text-xs font-semibold">
          Au
          <input
            type="date"
            value={au}
            min={du || undefined}
            onChange={(e) => setAu(e.target.value)}
            className={CHAMP}
          />
        </label>
      </div>
      {erreur && <p className="mt-2 text-red-700">{erreur}</p>}
      <button
        type="button"
        disabled={!du || !au || au < du}
        onClick={() => void ajouter()}
        className="mt-3 btn-lagoon px-4 py-2.5 text-sm font-semibold"
      >
        Suspendre
      </button>
      {liste.length > 0 && (
        <ul className="mt-3 space-y-2">
          {liste.map((s) => (
            <li
              key={s.id}
              className="flex items-center justify-between rounded-xl bg-[var(--menthe)] px-3 py-2"
            >
              <span>
                Du {dateCourte(s.date_from)} au {dateCourte(s.date_to)}
              </span>
              <button
                type="button"
                onClick={() => void retirer(s.id)}
                className="text-xs font-semibold underline"
              >
                Retirer
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function BoutonSemaineRemplie({
  householdId,
  userId,
  weekStart,
  aOrganiser,
}: {
  /** Trajets de la semaine encore sans conducteur (hors vacances). */
  aOrganiser: number
  householdId: string
  userId: string
  weekStart: string
}) {
  const [fait, setFait] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    void supabase
      .from('household_week_responses')
      .select('user_id')
      .eq('household_id', householdId)
      .eq('week_start', weekStart)
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data }) => setFait(Boolean(data)))
  }, [householdId, userId, weekStart])

  async function marquer() {
    setErreur(null)
    const { error } = await supabase.rpc('mark_week_filled', {
      p_household: householdId,
      p_week_start: weekStart,
    })
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    setFait(true)
  }

  // Topo du 28/12, point 4 : le bouton ne sert que s'il reste des trajets
  // sans conducteur. Rien à indiquer (tout est organisé, ou semaine de
  // vacances) : on ne montre rien.
  if (aOrganiser === 0) return null
  if (fait) {
    return (
      <p className="text-sm text-gray-600">
        Mooveee ne vous relancera plus cette semaine. Les trajets sans
        conducteur restent visibles par le foyer.
      </p>
    )
  }
  return (
    <div>
      <button
        type="button"
        onClick={() => void marquer()}
        className="btn-ghost px-3.5 py-1.5 text-sm font-semibold"
      >
        J’ai fini pour cette semaine
      </button>
      <p className="mt-1 text-xs text-gray-600">
        Mooveee ne vous relancera plus. Les trajets sans conducteur restent
        visibles par le foyer.
      </p>
      {erreur && <p className="mt-1 text-xs text-red-700">{erreur}</p>}
    </div>
  )
}
