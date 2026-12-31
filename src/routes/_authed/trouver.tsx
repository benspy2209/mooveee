import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import { messageErreur } from '@/lib/erreurs'
import { periodeDe } from '@/lib/vacances'
import { chargerVacances } from '@/components/Vacances'
import { TitreEcran } from '@/components/ui-mooveee'
import { majuscule } from '@/lib/rendezvous'
import { dateTrajet } from '@/lib/fiche-trajet'
import { ReponsesBesoin } from '@/components/ReponsesBesoin'
import { PersonnePourLinstant } from '@/components/PersonnePourLinstant'
import { personnePourLinstant } from '@/lib/aide-chemin'
import {
  grouperLignes,
  heureCourte,
  jourCle,
  libelleJour,
} from '@/lib/trouver-lignes'
import type { Ligne, TrajetLigne } from '@/lib/trouver-lignes'

// Chemin 1 du « Parcours simplifié » (Stéphane, 29/12), revu le 30/12 :
// B4 : les 7 prochains jours groupés par jour, puis « Voir la semaine
//      suivante » ; en haut ce qui attend une action (« À accepter » puis
//      « Recherche en cours ») ; aller et retour d'une activité sur une ligne.
// A2 : le rendez-vous est choisi à la demande, toujours un point public
//      nommé (point habituel, favori, point d'un cercle), jamais le domicile.
// A6 : chaque information une seule fois, date complète.
// Les familles des cercles ne voient ni le prénom de l'enfant, ni
// l'adresse, ni un contact (interdit 9). Rien n'est confirmé sans le
// parent (interdit 4). Après une erreur, on relit la base.

export const Route = createFileRoute('/_authed/trouver')({
  component: TrouverPage,
  validateSearch: (search: Record<string, unknown>): { trajet?: string } => ({
    trajet: typeof search.trajet === 'string' ? search.trajet : undefined,
  }),
})

type Besoin = 'recherche' | 'trouve' | 'confirme' | 'annule'

function TrouverPage() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const { trajet: trajetDemande } = Route.useSearch()
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [trajets, setTrajets] = useState<Array<TrajetLigne>>([])
  const [besoins, setBesoins] = useState<Map<string, Besoin>>(new Map())
  const [publies, setPublies] = useState<Map<string, string>>(new Map())
  const [autresAdultes, setAutresAdultes] = useState(false)
  const [choisi, setChoisi] = useState<string | null>(trajetDemande ?? null)
  const [jours, setJours] = useState(7)

  const charger = useCallback(async () => {
    if (!userId) return
    const { data: foyer } = await supabase
      .from('household_members')
      .select('household_id')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle()
    if (!foyer) {
      setChargement(false)
      return
    }
    const vacances = await chargerVacances(foyer.household_id)
    const [{ data, error }, { count }] = await Promise.all([
      supabase
        .from('trips')
        .select(
          'id, activity_id, direction, scheduled_at, status, driver_id, covered_by_trip_id, activities(label), trip_children(children(first_name))',
        )
        .eq('household_id', foyer.household_id)
        .not('activity_id', 'is', null)
        .neq('status', 'annule')
        .gte('scheduled_at', new Date().toISOString())
        .lte(
          'scheduled_at',
          new Date(Date.now() + 42 * 86_400_000).toISOString(),
        )
        .order('scheduled_at')
        .limit(300),
      supabase
        .from('household_members')
        .select('user_id', { count: 'exact', head: true })
        .eq('household_id', foyer.household_id),
    ])
    if (error) {
      setErreur(messageErreur(error))
      setChargement(false)
      return
    }
    const liste = (data as unknown as Array<TrajetLigne>).filter(
      (t) =>
        t.trip_children.length > 0 &&
        periodeDe(t.scheduled_at, vacances) === null,
    )
    setTrajets(liste)
    setAutresAdultes((count ?? 0) > 1)
    const ids = liste.map((t) => t.id)
    if (ids.length > 0) {
      const { data: b } = await supabase
        .from('trip_needs')
        .select('trip_id, status, created_at')
        .in('trip_id', ids)
      setBesoins(new Map((b ?? []).map((x) => [x.trip_id, x.status as Besoin])))
      setPublies(new Map((b ?? []).map((x) => [x.trip_id, x.created_at])))
    }
    setChargement(false)
  }, [userId])

  useEffect(() => {
    void charger()
  }, [charger])

  const lignes = grouperLignes(trajets, besoins)
  const ligne = choisi
    ? lignes.find(
        (l) => l.cle === choisi || l.legs.some((x) => x.id === choisi),
      )
    : undefined

  const aAccepter = lignes.filter((l) => l.etat === 'a_accepter')
  const enRecherche = lignes.filter((l) => l.etat === 'recherche')
  const limite = Date.now() + jours * 86_400_000
  const aOrganiser = lignes.filter(
    (l) =>
      l.etat === 'a_organiser' &&
      new Date(l.legs[0].scheduled_at).getTime() <= limite,
  )
  const reste = lignes.some(
    (l) =>
      l.etat === 'a_organiser' &&
      new Date(l.legs[0].scheduled_at).getTime() > limite,
  )
  const parJour = new Map<string, Array<Ligne>>()
  for (const l of aOrganiser) {
    const k = jourCle(l.legs[0].scheduled_at)
    parJour.set(k, [...(parJour.get(k) ?? []), l])
  }

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-5">
        {erreur && (
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {erreur}
          </p>
        )}
        {chargement ? (
          <p className="text-sm text-gray-500">Chargement…</p>
        ) : ligne ? (
          <Demande
            ligne={ligne}
            trajetDemande={trajetDemande}
            autresAdultes={autresAdultes}
            publies={publies}
            onRetour={() => setChoisi(null)}
            onChange={() => void charger()}
          />
        ) : (
          <>
            <TitreEcran
              titre="J’ai besoin d’un trajet"
              sousTitre="Vos prochains trajets sans conducteur. Choisissez-en un, Mooveee prévient votre foyer et vos cercles."
            />
            {aAccepter.length > 0 && (
              <Section titre="À accepter">
                {aAccepter.map((l) => (
                  <CarteLigne
                    key={l.cle}
                    ligne={l}
                    avecJour
                    onChoisir={setChoisi}
                  />
                ))}
              </Section>
            )}
            {enRecherche.length > 0 && (
              <Section titre="Recherche en cours">
                {enRecherche.map((l) => (
                  <CarteLigne
                    key={l.cle}
                    ligne={l}
                    avecJour
                    onChoisir={setChoisi}
                  />
                ))}
              </Section>
            )}
            {aOrganiser.length === 0 &&
            aAccepter.length === 0 &&
            enRecherche.length === 0 &&
            !reste ? (
              <div className="rounded-3xl bg-white/70 p-5 text-sm text-gray-700">
                Tous vos trajets des six prochaines semaines ont quelqu’un.{' '}
                <Link to="/activites" className="underline">
                  Ajouter une activité
                </Link>
              </div>
            ) : (
              [...parJour.entries()].map(([k, ls]) => (
                <Section
                  key={k}
                  titre={libelleJour(ls[0].legs[0].scheduled_at)}
                >
                  {ls.map((l) => (
                    <CarteLigne key={l.cle} ligne={l} onChoisir={setChoisi} />
                  ))}
                </Section>
              ))
            )}
            {aOrganiser.length === 0 && reste && (
              <p className="rounded-3xl bg-white/70 p-5 text-sm text-gray-700">
                Rien à organiser ces {jours} prochains jours.
              </p>
            )}
            {reste && (
              <button
                type="button"
                onClick={() => setJours((j) => j + 7)}
                className="w-full btn-ghost px-4 py-3 text-base font-semibold"
              >
                Voir la semaine suivante
              </button>
            )}
          </>
        )}
      </div>
    </main>
  )
}

function Section({
  titre,
  children,
}: {
  titre: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-bold uppercase tracking-wide text-gray-600">
        {titre}
      </h2>
      <ul className="space-y-3">{children}</ul>
    </section>
  )
}

const ETAT_LEG: Record<string, string> = {
  a_organiser: 'à organiser',
  recherche: 'recherche en cours',
  trouve: 'à accepter',
  confirme: 'confirmé',
}

function CarteLigne({
  ligne,
  avecJour = false,
  onChoisir,
}: {
  ligne: Ligne
  avecJour?: boolean
  onChoisir: (cle: string) => void
}) {
  const couleur =
    ligne.etat === 'a_accepter'
      ? '#1f8a5b'
      : ligne.etat === 'recherche'
        ? '#e8a33d'
        : '#d9534f'
  return (
    <li
      className="rounded-3xl border-l-[6px] bg-white p-4"
      style={{ borderLeftColor: couleur }}
    >
      <p className="font-bold text-gray-900">{ligne.titre}</p>
      {avecJour && (
        <p className="text-sm font-semibold text-gray-700">
          {libelleJour(ligne.legs[0].scheduled_at)}
        </p>
      )}
      <ul className="mt-1 space-y-0.5 text-sm text-gray-700">
        {ligne.legs.map((x) => (
          <li key={x.id}>
            {x.direction === 'aller' ? 'Aller' : 'Retour'}{' '}
            {heureCourte(x.scheduled_at)} · {ETAT_LEG[x.etat]}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => onChoisir(ligne.cle)}
        className="mt-3 w-full btn-lagoon px-4 py-3 text-base font-semibold"
      >
        {ligne.etat === 'a_accepter'
          ? 'Voir les réponses'
          : ligne.etat === 'recherche'
            ? 'Voir la demande'
            : 'Trouver quelqu’un'}
      </button>
    </li>
  )
}

interface OptionRdv {
  kind: string
  id: string
  label: string
  is_usual: boolean
  is_default: boolean
}

function Demande({
  ligne,
  trajetDemande,
  autresAdultes,
  publies,
  onRetour,
  onChange,
}: {
  ligne: Ligne
  trajetDemande: string | undefined
  autresAdultes: boolean
  publies: Map<string, string>
  onRetour: () => void
  onChange: () => void
}) {
  const navigate = useNavigate()
  const libres = ligne.legs.filter((x) => x.etat === 'a_organiser')
  const [choix, setChoix] = useState<Set<string>>(() => {
    const demande = libres.find((x) => x.id === trajetDemande)
    return new Set([(demande ?? libres.at(0))?.id].filter(Boolean) as string[])
  })
  const [options, setOptions] = useState<Map<string, Array<OptionRdv>>>(
    new Map(),
  )
  const [rdv, setRdv] = useState<Map<string, string>>(new Map())
  const [rdvActuel, setRdvActuel] = useState<Map<string, string | null>>(
    new Map(),
  )
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const cleLegs = ligne.legs.map((x) => `${x.id}:${x.etat}`).join(',')
  useEffect(() => {
    const etat = { actif: true }
    void (async () => {
      const opts = new Map<string, Array<OptionRdv>>()
      const choisis = new Map<string, string>()
      const actuels = new Map<string, string | null>()
      for (const x of ligne.legs) {
        if (x.etat === 'a_organiser') {
          const { data } = await supabase.rpc('need_meeting_options', {
            p_trip: x.id,
          })
          const liste = (data ?? []) as Array<OptionRdv>
          opts.set(x.id, liste)
          const defaut =
            liste.find((o) => o.is_default) ??
            (x.direction === 'aller'
              ? liste.find((o) => o.is_usual)
              : undefined) ??
            liste.find((o) => o.kind === 'point')
          if (defaut) choisis.set(x.id, `${defaut.kind}:${defaut.id}`)
        } else if (x.etat !== 'confirme') {
          const { data } = await supabase.rpc('trip_fiche_extras', {
            p_trip: x.id,
          })
          const r = (data as { rdv?: { label?: string } | null } | null)?.rdv
          actuels.set(x.id, r?.label ?? null)
        }
      }
      if (!etat.actif) return
      setOptions(opts)
      setRdv(choisis)
      setRdvActuel(actuels)
    })()
    return () => {
      etat.actif = false
    }
    // cleLegs résume les legs et leur état.
  }, [cleLegs])

  async function demander() {
    setOccupe(true)
    setErreur(null)
    for (const x of libres.filter((l) => choix.has(l.id))) {
      if (autresAdultes) {
        // Le foyer d'abord : une erreur ici (déjà demandé) ne bloque pas.
        await supabase.rpc('ask_household', { p_trip: x.id })
      }
      const [kind, pid] = (rdv.get(x.id) ?? ':').split(':')
      const { error } = await supabase.rpc('publish_need_at', {
        p_trip: x.id,
        p_place: kind === 'place' ? pid : undefined,
        p_point: kind === 'point' ? pid : undefined,
      })
      if (error) {
        setErreur(messageErreur(error))
        break
      }
    }
    setOccupe(false)
    onChange()
  }

  async function arreter(tripId: string) {
    setOccupe(true)
    setErreur(null)
    const { error } = await supabase.rpc('cancel_need', { p_trip: tripId })
    setOccupe(false)
    if (error) setErreur(messageErreur(error))
    onChange()
  }

  const nbEnfants = (x: TrajetLigne) => x.trip_children.length
  const activite = majuscule(ligne.legs[0].activities?.label ?? 'Trajet')

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onRetour}
        className="text-sm font-semibold text-[var(--forest)] underline"
      >
        ← Mes trajets sans conducteur
      </button>
      <TitreEcran titre="Trouver quelqu’un" sousTitre={ligne.titre} />

      {erreur && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          {erreur}
        </p>
      )}

      {ligne.legs
        .filter((x) => x.etat !== 'a_organiser')
        .map((x) => (
          <div key={x.id} className="space-y-3 rounded-3xl bg-white p-5">
            <p className="font-bold text-gray-900">
              {dateTrajet(x.scheduled_at)} · {activite} · {x.direction} ·{' '}
              {nbEnfants(x)} enfant{nbEnfants(x) > 1 ? 's' : ''}
            </p>
            {x.etat === 'confirme' ? (
              <>
                <p className="font-bold text-[#1f8a5b]">Trajet confirmé</p>
                <Link
                  to="/trajet/$id"
                  params={{ id: x.covered_by_trip_id ?? x.id }}
                  className="block btn-lagoon px-4 py-3 text-center font-semibold no-underline"
                >
                  Ouvrir la fiche du trajet
                </Link>
              </>
            ) : (
              <>
                {rdvActuel.get(x.id) && (
                  <p className="text-sm text-gray-700">
                    Rendez-vous : {rdvActuel.get(x.id)}
                  </p>
                )}
                <ReponsesBesoin
                  tripId={x.id}
                  heureRdv={heureCourte(x.scheduled_at)}
                  direction={x.direction}
                  onAccepte={(driverTrip) => {
                    if (driverTrip)
                      void navigate({
                        to: '/trajet/$id',
                        params: { id: driverTrip },
                      })
                    else onChange()
                  }}
                />
                {x.etat === 'recherche' && (
                  <p className="rounded-2xl bg-[#fdf3e1] p-4 text-sm text-gray-800">
                    <strong>Recherche en cours.</strong>{' '}
                    {autresAdultes
                      ? 'Votre foyer et vos cercles sont prévenus.'
                      : 'Vos cercles sont prévenus.'}{' '}
                    Vous recevrez une notification dès qu’une famille peut
                    conduire.
                  </p>
                )}
                {x.etat === 'recherche' &&
                  publies.get(x.id) &&
                  personnePourLinstant(
                    new Date(publies.get(x.id) ?? ''),
                    new Date(x.scheduled_at),
                    new Date(),
                  ) && (
                    <PersonnePourLinstant
                      tripId={x.id}
                      direction={x.direction}
                      scheduledAt={x.scheduled_at}
                      lieu={rdvActuel.get(x.id) ?? null}
                      onChange={onChange}
                    />
                  )}
                <button
                  type="button"
                  disabled={occupe}
                  onClick={() => void arreter(x.id)}
                  className="text-sm text-gray-700 underline"
                >
                  Arrêter la recherche ({x.direction})
                </button>
              </>
            )}
          </div>
        ))}

      {libres.length > 0 && (
        <div className="space-y-3 rounded-3xl bg-white p-5">
          <p className="text-sm font-semibold text-gray-700">
            Pour quel trajet ?
          </p>
          <div className="flex flex-wrap gap-2">
            {libres.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={choix.has(x.id)}
                onClick={() =>
                  setChoix((c) => {
                    const n = new Set(c)
                    if (n.has(x.id)) n.delete(x.id)
                    else n.add(x.id)
                    return n
                  })
                }
                className={`rounded-full px-4 py-2 text-sm font-semibold ${
                  choix.has(x.id)
                    ? 'bg-[var(--forest)] text-white'
                    : 'bg-white text-[var(--forest)] ring-1 ring-[var(--bordure)]'
                }`}
              >
                {x.direction === 'aller' ? 'Aller' : 'Retour'}{' '}
                {heureCourte(x.scheduled_at)}
              </button>
            ))}
          </div>
          {libres
            .filter((x) => choix.has(x.id))
            .map((x) => {
              const opts = options.get(x.id) ?? []
              return (
                <div key={x.id} className="space-y-1">
                  <p className="font-bold text-gray-900">
                    {dateTrajet(x.scheduled_at)} · {activite} · {x.direction} ·{' '}
                    {nbEnfants(x)} enfant{nbEnfants(x) > 1 ? 's' : ''}
                  </p>
                  {opts.length > 0 ? (
                    <label className="block text-sm text-gray-700">
                      Rendez-vous
                      <select
                        value={rdv.get(x.id) ?? ''}
                        onChange={(e) =>
                          setRdv((m) => new Map(m).set(x.id, e.target.value))
                        }
                        className="mt-1 w-full field-lagoon px-3 py-2 text-sm"
                      >
                        {opts.map((o) => (
                          <option key={o.id} value={`${o.kind}:${o.id}`}>
                            {o.label}
                            {o.is_usual ? ' (mon point habituel)' : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <p className="text-sm text-gray-700">
                      Pas encore de point de rendez-vous : convenez-en par écrit
                      avec la famille qui répond.{' '}
                      <Link to="/foyer" className="underline">
                        Choisir mon point habituel
                      </Link>
                    </p>
                  )}
                </div>
              )
            })}
          <p className="text-sm text-gray-700">
            On prévient {autresAdultes ? 'votre foyer et ' : ''}vos cercles. Le
            prénom de votre enfant reste caché jusqu’à votre accord, votre
            adresse et votre téléphone ne sont jamais montrés. Le rendez-vous
            est toujours un lieu public.
          </p>
          <button
            type="button"
            disabled={occupe || choix.size === 0}
            onClick={() => void demander()}
            className="w-full btn-lagoon px-4 py-3.5 text-base font-semibold"
          >
            Demander
          </button>
        </div>
      )}
    </div>
  )
}
