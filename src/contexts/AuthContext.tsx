
import {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react'

import type { ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'

import { supabase } from '../lib/supabase'

// ==========================================
// RED ROC LEAGUE - AUTHENTICATION
// ==========================================

type AuthContextType = {
  session: Session | null
  user: User | null
  loading: boolean
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
}

// ==========================================
// AUTH CONTEXT
// ==========================================

const AuthContext = createContext<AuthContextType | undefined>(
  undefined
)

// ==========================================
// AUTH PROVIDER
// ==========================================

export function AuthProvider({
  children,
}: {
  children: ReactNode
}) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  // ==========================================
  // SESSION MANAGEMENT
  // ==========================================

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => {
        setSession(currentSession)
        setLoading(false)
      }
    )

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  // ==========================================
  // GOOGLE AUTHENTICATION
  // ==========================================

  async function signInWithGoogle() {
    sessionStorage.setItem(
      'redroc-auth-return',
      'account'
    )

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',

        options: {
          redirectTo: `${window.location.origin}/`,

          queryParams: {
            prompt: 'select_account',
          },
        },
      })

      if (error) {
        throw error
      }
    } catch (error) {
      sessionStorage.removeItem('redroc-auth-return')
      throw error
    }
  }

  // ==========================================
  // LOGOUT
  // ==========================================

  async function signOut() {
    const { error } = await supabase.auth.signOut()

    if (error) {
      throw error
    }

    sessionStorage.removeItem('redroc-auth-return')
    setSession(null)
  }

  // ==========================================
  // PROVIDER
  // ==========================================

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        loading,
        signInWithGoogle,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// ==========================================
// CUSTOM AUTH HOOK
// ==========================================

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error(
      'useAuth must be used inside AuthProvider'
    )
  }

  return context
}
