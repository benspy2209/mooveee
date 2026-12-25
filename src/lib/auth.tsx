import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'
import { supabase } from '@/lib/supabase'
import { traduireErreurAuth } from '@/lib/erreurs-auth'
import { messageErreur } from '@/lib/erreurs'

import type { ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

type UserProfile = Database['public']['Tables']['users']['Row']

interface AuthContextValue {
  session: Session | null
  user: User | null
  loading: boolean
  profile: UserProfile | null
  profileLoading: boolean
  signInWithEmail: (email: string) => Promise<{ error: string | null }>
  verifyEmailOtp: (
    email: string,
    token: string,
  ) => Promise<{ error: string | null }>
  createProfile: (
    firstName: string,
    lastName?: string,
  ) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  // Identifiant pour lequel le profil a été lu. Le chargement se DÉDUIT
  // de l'écart avec la session courante, dans le même rendu : un état
  // posé par un effet arrivait un rendu trop tard, la garde voyait
  // « session sans profil » et renvoyait tout lien direct vers
  // /bienvenue puis /foyer (retour de Stéphane, 22/12).
  const [profileFor, setProfileFor] = useState<string | null>(null)

  const userId = session?.user.id ?? null
  const profileLoading = userId !== null && profileFor !== userId

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
      setLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!userId) {
      setProfile(null)
      setProfileFor(null)
      return
    }

    let cancelled = false

    supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          console.error('Lecture du profil impossible :', error.message)
        }
        setProfile(data ?? null)
        setProfileFor(userId)
      })

    return () => {
      cancelled = true
    }
  }, [userId])

  const signInWithEmail = useCallback(async (email: string) => {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    })
    return { error: error ? traduireErreurAuth(error.message) : null }
  }, [])

  // Le même envoi signInWithOtp produit un lien ET un code à 6 chiffres
  // (si le template email Supabase inclut {{ .Token }}) : ici on valide
  // le code, la session arrive ensuite par onAuthStateChange.
  const verifyEmailOtp = useCallback(async (email: string, token: string) => {
    const { error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: 'email',
    })
    return { error: error ? traduireErreurAuth(error.message) : null }
  }, [])

  const createProfile = useCallback(
    async (firstName: string, lastName?: string) => {
      if (!userId) {
        return { error: 'Aucune session active' }
      }
      const { data, error } = await supabase
        .from('users')
        .insert({
          id: userId,
          first_name: firstName.trim(),
          last_name: lastName?.trim() ? lastName.trim() : null,
        })
        .select()
        .single()
      if (error) {
        return { error: messageErreur(error) }
      }
      setProfile(data)
      return { error: null }
    },
    [userId],
  )

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        loading,
        profile,
        profileLoading,
        signInWithEmail,
        verifyEmailOtp,
        createProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth doit être utilisé à l’intérieur de AuthProvider')
  }
  return ctx
}
