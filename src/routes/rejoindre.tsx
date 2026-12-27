import { useEffect, useState } from 'react'
import { Navigate, createFileRoute, useSearch } from '@tanstack/react-router'
import { QrCode, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import {
  BoutonBasLien,
  CarteVedette,
  LigneCarte,
  Pastille,
  TitreEcran,
} from '@/components/ui-mooveee'
import { normalizeJoinCode, rememberInvitation } from '@/lib/invitation'
import { libelleTrajetDemande } from '@/lib/apercuInvitation'
import { supabase } from '@/lib/supabase'

export const Route = createFileRoute('/rejoindre')({
  validateSearch: (search: Record<string, unknown>) => ({
    code: typeof search.code === 'string' ? search.code : '',
    // Jeton du lien de partage d'une demande (0038), facultatif.
    l: typeof search.l === 'string' ? search.l : undefined,
  }),
  component: RejoindrePage,
})

// Atterrissage d'un lien d'invitation partagé par WhatsApp, SMS ou email.
//
// Cette page ne fait rien d'autre que mémoriser le code et envoyer la
// personne au bon endroit : la demande d'adhésion elle-même reste dans
// l'écran Hubs, avec son Pacte de Hub et sa validation par un
// responsable. Une seule implémentation du parcours d'adhésion, donc
// aucun risque qu'un raccourci oublie le pacte ou la validation.
//
// Route publique : un visiteur non connecté doit pouvoir ouvrir le lien.
// Le code ne lui apprend rien — le rôle anon ne peut résoudre aucun hub,
// le nom n'apparaît qu'une fois connecté.
function RejoindrePage() {
  const { code, l } = useSearch({ from: '/rejoindre' })
  const { session, loading } = useAuth()
  const [remembered, setRemembered] = useState(false)
  // Lot 2 (0052) : nom du cercle et trajet demandé, lisibles sans compte
  // grâce au jeton du lien. Jamais de prénom d'enfant ni d'adresse.
  const [apercu, setApercu] = useState<{
    cercle: string
    trajet: string | null
  } | null>(null)

  useEffect(() => {
    if (!l) return
    void supabase.rpc('share_link_preview', { p_token: l }).then(({ data }) => {
      const ligne = data?.[0]
      if (!ligne?.hub_name) return
      setApercu({
        cercle: ligne.hub_name,
        trajet:
          ligne.direction && ligne.scheduled_at
            ? libelleTrajetDemande(
                ligne.direction,
                ligne.scheduled_at,
                ligne.lieu,
              )
            : null,
      })
    })
  }, [l])

  const valid = normalizeJoinCode(code)

  useEffect(() => {
    if (valid) {
      rememberInvitation(valid, l)
    }
    setRemembered(true)
  }, [valid, l])

  if (!valid) {
    return (
      <Shell>
        <p className="text-sm text-gray-600">
          Ce lien d'invitation est incomplet ou périmé. Demandez à la personne
          qui vous l'a envoyé de le partager à nouveau, ou saisissez le code
          d'adhésion directement dans l'application.
        </p>
      </Shell>
    )
  }

  if (loading || !remembered) {
    return (
      <Shell>
        <p className="text-sm text-gray-500">Un instant…</p>
      </Shell>
    )
  }

  // Connecté : l'écran Hubs reprend l'invitation, ouvre le formulaire et
  // pré-remplit le code. S'il manque le profil ou le foyer, la garde du
  // groupe authentifié renvoie d'abord vers l'inscription, et la
  // bannière ramène ensuite ici.
  if (session) {
    return <Navigate to="/hubs" />
  }

  return (
    <Shell>
      <p className="text-sm text-gray-600">
        Vous êtes invité à rejoindre un groupe de familles qui partagent les
        trajets de leurs enfants.
      </p>
      <p className="text-sm text-gray-600">
        Connectez-vous avec votre adresse email, ou créez votre compte : nous
        garderons cette invitation de côté. Un responsable du groupe devra
        accepter votre demande avant que vous ne voyiez les trajets.
      </p>

      <CarteVedette etiquette="Cercle">
        <div className="flex items-center gap-4">
          <Pastille icone={QrCode} teinte="peche" taille="lg" />
          <p className="border-l-2 border-[var(--forest)]/40 pl-4 text-sm text-[var(--forest)]">
            {apercu ? (
              <>
                <span className="block font-bold">« {apercu.cercle} »</span>
                {apercu.trajet && (
                  <span className="mt-1 block">
                    Trajet demandé : {apercu.trajet}
                  </span>
                )}
              </>
            ) : (
              'Le nom du cercle s’affiche dès que vous êtes connecté.'
            )}
            <span className="mt-1 block text-xs text-gray-500">
              Code d’invitation : {valid}
            </span>
          </p>
        </div>
      </CarteVedette>

      <LigneCarte
        icone={ShieldCheck}
        titre="Un responsable valide chaque demande"
        statut="info"
        libelleStatut="information"
      />

      <BoutonBasLien to="/login" icone={QrCode}>
        Continuer
      </BoutonBasLien>
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-8">
      <div className="rise-in w-full max-w-sm space-y-4">
        <h1 className="app-wordmark text-4xl">
          Moov<em>eee</em>
        </h1>
        <TitreEcran
          titre="Invitation reçue"
          sousTitre="Accès privé, limité à un cercle"
        />
        {children}
      </div>
    </main>
  )
}
