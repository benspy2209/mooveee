import { useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Download, Eye, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Illustration, Pastille, TitreEcran } from '@/components/ui-mooveee'
import { useAuth } from '@/lib/auth'
import { messageErreur } from '@/lib/erreurs'

// Planche 08 : expliquer, sans jargon, qui voit chaque donnée et quand le
// partage s'arrête. Ce texte décrit ce que la base applique réellement
// (RLS, hub_trips_view, trip_day_sheet) : à tenir à jour avec le code.
// Ce n'est PAS la politique de confidentialité, qui reste à rédiger avec
// l'avocate.

export const Route = createFileRoute('/_authed/qui-voit-quoi')({
  component: QuiVoitQuoi,
})

const LIGNES: Array<{ quoi: string; qui: string; quand: string }> = [
  {
    quoi: 'Vos enfants (prénom, année, photo)',
    qui: 'Les adultes de votre foyer.',
    quand:
      'Le prénom est montré au conducteur seulement quand une place est réservée, pour le trajet concerné. La photo n’est jamais partagée hors du foyer.',
  },
  {
    quoi: 'Votre calendrier et vos activités',
    qui: 'Les adultes de votre foyer.',
    quand:
      'Jamais publié en entier. Seuls les trajets que vous publiez vous-même dans un cercle sont visibles de ce cercle.',
  },
  {
    quoi: 'Un trajet publié dans un cercle',
    qui: 'Les familles validées de ce cercle.',
    quand:
      'Elles voient le jour, l’heure, le départ et l’arrivée en libellés, les places, votre prénom et le nombre d’enfants. Jamais votre adresse, les prénoms des enfants ni vos notes.',
  },
  {
    quoi: 'Votre domicile',
    qui: 'Personne.',
    quand:
      'Il reste le mot « Domicile ». Aucune adresse ni position n’est enregistrée pour un domicile.',
  },
  {
    quoi: 'La discussion et la proposition d’un trajet',
    qui: 'Les deux familles concernées, et elles seules.',
    quand: 'Elles restent attachées à la demande. Le cercle ne les voit pas.',
  },
  {
    quoi: 'Le jour du trajet (prise en charge, remise, retard)',
    qui: 'Le conducteur et les familles des enfants à bord.',
    quand:
      'Chaque ligne est attribuée à la personne qui l’a déclarée et n’est jamais effacée. Aucune position GPS n’est suivie.',
  },
  {
    quoi: 'Votre photo, votre voiture et votre plaque (quand vous conduisez)',
    qui: 'Les familles qui ont un trajet réservé avec vous.',
    quand:
      'Rien n’est montré avant la réservation. La plaque seulement si vous l’acceptez.',
  },
  {
    quoi: 'Votre zone de départ (commune et rayon)',
    qui: 'Vous et les adultes de votre foyer. Jamais les cercles.',
    quand:
      'Seulement si vous l’acceptez. Mooveee s’en sert pour proposer des trajets proches ; elle ne donne jamais votre adresse.',
  },
  {
    quoi: 'La distance entre vos deux communes, arrondie au kilomètre',
    qui: 'Une famille hors de vos cercles, reliée à vous par une personne qui vous connaît tous les deux, quand vous publiez un trajet.',
    quand:
      'Jamais ni la commune ni l’adresse. Vous pouvez refuser dans Mon foyer : vous ne verrez alors personne hors de votre quartier non plus.',
  },
  {
    quoi: 'Le mot de passe de famille',
    qui: 'Votre foyer, et le conducteur du trajet réservé.',
    quand: 'Le conducteur ne le voit que le jour du trajet.',
  },
  {
    quoi: 'Votre équilibre d’entraide',
    qui: 'Votre foyer uniquement.',
    quand: 'Aucune autre famille ne le voit, nulle part.',
  },
  {
    quoi: 'Un blocage ou une suspension',
    qui: 'Le foyer qui bloque ; les responsables du cercle pour une suspension.',
    quand: 'La personne concernée n’en est pas informée par l’application.',
  },
  {
    quoi: 'Un signalement',
    qui: 'Vous et l’équipe Mooveee.',
    quand: 'Il est lu par une personne. Rien n’est décidé automatiquement.',
  },
]

// Droit d'accès et portabilité (art. 15 et 20). export_mes_donnees (0037)
// tourne sous la RLS de l'appelant : elle ne renvoie que ce qu'il voit déjà.
function ExportDonnees() {
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function telecharger() {
    setEnvoi(true)
    setErreur(null)
    const { data, error } = await supabase.rpc('export_mes_donnees')
    setEnvoi(false)
    if (error) {
      setErreur(messageErreur(error))
      return
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    })
    const lien = document.createElement('a')
    lien.href = URL.createObjectURL(blob)
    lien.download = `mooveee-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`
    lien.click()
    URL.revokeObjectURL(lien.href)
  }

  return (
    <div className="flex items-start gap-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] p-4">
      <Pastille icone={Download} />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-[var(--forest)]">Vos données</p>
        <p className="mt-1 text-sm text-gray-600">
          Téléchargez une copie de ce que Mooveee garde sur vous et votre foyer,
          dans un fichier lisible par un autre service.
        </p>
        <button
          type="button"
          onClick={() => void telecharger()}
          disabled={envoi}
          className="mt-3 btn-ghost px-3 py-1.5 text-sm"
        >
          {envoi ? 'Préparation…' : 'Télécharger mes données'}
        </button>
        {erreur && (
          <p className="mt-2 rounded-md bg-red-50 p-3 text-sm text-red-800">
            {erreur}
          </p>
        )}
      </div>
    </div>
  )
}

// Planche 90 : demander l'effacement (art. 17). Une personne exécute la
// suppression (erase_user, 0021) après avoir traité les trajets en cours :
// jamais d'effacement automatique d'un compte qui conduit des enfants.
function SuppressionCompte() {
  const { user } = useAuth()
  const [confirmer, setConfirmer] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [fait, setFait] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  async function demander() {
    if (!user) return
    setErreur(null)
    setEnvoi(true)
    const { error } = await supabase.from('reports').insert({
      reporter_id: user.id,
      category: 'suppression_compte',
      body: 'Demande de suppression du compte et des données (RGPD, art. 17).',
      involves_minor: false,
    })
    setEnvoi(false)
    if (error) setErreur(messageErreur(error))
    else setFait(true)
  }

  return (
    <div className="flex items-start gap-3 rounded-2xl border-[1.5px] border-[#f3b9a8] bg-[#fff1ec] p-4">
      <Pastille icone={Trash2} teinte="blanc" />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-[var(--forest)]">Supprimer mon compte</p>
        {fait ? (
          <p className="mt-1 text-sm text-teal-800">
            Demande reçue. Une personne de l’équipe Mooveee la traite dans le
            mois et vous prévient ; les trajets en cours sont réglés d’abord.
            Vous la suivez dans « Signaler un problème ».
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm text-gray-600">
              Vos données sont effacées par une personne, dans le mois, après
              règlement des trajets en cours. Les autres membres du foyer
              gardent les leurs.
            </p>
            {!confirmer ? (
              <button
                type="button"
                onClick={() => setConfirmer(true)}
                className="mt-3 btn-ghost px-3 py-1.5 text-sm"
              >
                Demander la suppression
              </button>
            ) : (
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmer(false)}
                  className="w-full btn-ghost px-3 py-2 text-sm"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={envoi}
                  onClick={() => void demander()}
                  className="w-full rounded-md border border-red-200 px-3 py-2 text-sm font-medium text-red-700"
                >
                  {envoi ? 'Un instant…' : 'Confirmer la demande'}
                </button>
              </div>
            )}
          </>
        )}
        {erreur && (
          <p className="mt-2 rounded-md bg-red-50 p-3 text-sm text-red-800">
            {erreur}
          </p>
        )}
      </div>
    </div>
  )
}

function QuiVoitQuoi() {
  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <TitreEcran
          titre="Qui voit quoi"
          sousTitre="Ce que chaque personne peut voir de vos informations, et à quel moment le partage commence ou s’arrête."
        />
        <dl className="space-y-3">
          {LIGNES.map((l) => (
            <div
              key={l.quoi}
              className="flex items-start gap-3 rounded-2xl border-[1.5px] border-[var(--bordure)] bg-[var(--carte)] px-4 py-3.5"
            >
              <Pastille icone={Eye} />
              <div className="min-w-0 flex-1">
                <dt className="font-bold leading-snug text-[var(--forest)]">
                  {l.quoi}
                </dt>
                <dd className="mt-1 text-sm text-[var(--forest)]">
                  <span className="font-semibold">Qui : </span>
                  {l.qui}
                </dd>
                <dd className="mt-0.5 text-sm text-gray-600">{l.quand}</dd>
              </div>
            </div>
          ))}
        </dl>
        <p className="text-sm">
          Vous pouvez retirer le consentement photo d’un enfant depuis{' '}
          <Link to="/enfants" className="underline">
            Les enfants
          </Link>
          , révoquer un adulte autorisé, quitter un cercle ou demander la
          suppression de votre compte depuis{' '}
          <Link
            to="/signaler"
            search={{ trajet: undefined }}
            className="underline"
          >
            Signaler un problème
          </Link>
          .
        </p>
        <h2 className="pt-2 text-xl font-bold text-[var(--forest)]">
          Vie privée
        </h2>
        <ExportDonnees />
        <SuppressionCompte />
        <Illustration icone={Eye} teinte="peche" />
      </div>
    </main>
  )
}
