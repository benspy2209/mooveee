// access-code-login — connexion par code d'accès SANS email dans le bundle.
//
// Contexte (rétro cadrage du 11/10/2026, trou B.1) : la table
// préfixe → email vivait dans src/routes/login.tsx, donc dans le bundle
// public de www.mooveee.app. Elle vit désormais dans le secret
// ACCESS_CODE_EMAILS (JSON {"prefixe": "email"}), lu ici uniquement.
//
// Le client envoie { code } ; le préfixe (avant le premier tiret) désigne
// le compte, le code complet est le mot de passe Supabase posé par
// `npm run set-dev-password`. La fonction fait le signInWithPassword avec
// la clé anon et renvoie les jetons ; le client appelle setSession.
//
// Mode PROVISOIRE (décision D2) : à supprimer avec le mode code d'accès
// dès que l'authentification par email (Brevo) fonctionne.
//
// Déployée avec verify_jwt = false : l'appelant n'est pas encore connecté.
// Aucune donnée enfant, aucune écriture en base. Rate limiting : celui de
// Supabase Auth sur /token, plus une réponse identique pour « préfixe
// inconnu » et « mot de passe faux » (pas d'énumération des comptes).

import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const INVALID = { error: 'Code d’accès invalide.' }

// Exception limitée au compte de test de Stéphane (décision du 24/12/2026,
// document unique, PLAN.md section 3) : le secret commun
// ACCESS_CODE_EMAILS n'est ni lu ni modifié pour ce compte. Le code fixe
// est le mot de passe posé sur ce seul compte (`npm run set-dev-password`) ;
// il n'ouvre aucun autre compte. Chaque tentative est notée dans les
// journaux de la fonction. À RETIRER avant l'arrivée des familles du
// pilote : passé la date ci-dessous, l'exception ne fonctionne plus.
const EXCEPTION_TEST = {
  prefixe: 'steftest',
  email: 'swauquaire+test@gmail.com',
  jusquAu: Date.parse('2027-01-31T23:59:59+01:00'),
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS })
  }
  if (req.method !== 'POST') {
    return json({ error: 'Méthode non autorisée.' }, 405)
  }

  let code = ''
  try {
    const body = await req.json()
    code = typeof body?.code === 'string' ? body.code.trim().toLowerCase() : ''
  } catch {
    return json({ error: 'Requête invalide.' }, 400)
  }
  if (!code || code.length > 64) {
    return json(INVALID, 401)
  }

  if (code.split('-')[0] === EXCEPTION_TEST.prefixe) {
    return connexionExceptionTest(code)
  }

  const raw = Deno.env.get('ACCESS_CODE_EMAILS')
  if (!raw) {
    return json(
      { error: 'Connexion par code non configurée (ACCESS_CODE_EMAILS).' },
      503,
    )
  }
  let mapping: Record<string, string>
  try {
    mapping = JSON.parse(raw)
  } catch {
    return json({ error: 'Configuration ACCESS_CODE_EMAILS invalide.' }, 503)
  }

  const email = mapping[code.split('-')[0]]
  if (!email) {
    return json(INVALID, 401)
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: code,
  })

  if (error || !data.session) {
    if (error && /disabled/i.test(error.message)) {
      return json(
        {
          error:
            'Connexion par code désactivée côté Supabase. À activer dans Authentication → Sign In / Providers.',
        },
        503,
      )
    }
    return json(INVALID, 401)
  }

  return json({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  })
})

async function connexionExceptionTest(code: string): Promise<Response> {
  const at = new Date().toISOString()
  if (Date.now() > EXCEPTION_TEST.jusquAu) {
    console.log(JSON.stringify({ evt: 'exception_test_expiree', at }))
    return json(INVALID, 401)
  }
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
  const { data, error } = await supabase.auth.signInWithPassword({
    email: EXCEPTION_TEST.email,
    password: code,
  })
  const ok = !error && Boolean(data.session)
  // Journal : l'événement, l'heure et le résultat. Jamais le code.
  console.log(JSON.stringify({ evt: 'connexion_exception_test', ok, at }))
  if (!ok || !data.session) return json(INVALID, 401)
  return json({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  })
}
