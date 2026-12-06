import { useEffect, useState} from 'react'

export type Session = {
  user?: {
    name?: string | null
    email?: string | null
    image?: string | null
  }
} | null

export type AuthState = {
  session: Session
  csrfToken: string
  loading: boolean
  error: string
  configured: boolean
}

export function useAuthState() {
  const [auth, setAuth] = useState<AuthState>({
    session: null,
    csrfToken: '',
    loading: true,
    error: '',
    configured: false,
  })

  useEffect(() => {
    let active = true

    async function loadAuthState() {
      try {
        const statusResponse = await fetch('/api/auth-status')
        if (!statusResponse.ok) throw new Error('The sign-in service could not be reached.')

        const status = await statusResponse.json() as { configured: boolean; missing: string[] }
        if (!status.configured) {
          if (active) {
            setAuth({
              session: null,
              csrfToken: '',
              loading: false,
              configured: false,
              error: `Sign-in setup is incomplete. Set ${status.missing.join(', ')} in .env; AUTH_SECRET must be at least 32 characters.`,
            })
          }
          return
        }

        const [sessionResponse, csrfResponse] = await Promise.all([
          fetch('/api/session'),
          fetch('/auth/csrf'),
        ])
        if (!sessionResponse.ok || !csrfResponse.ok) {
          throw new Error('The secure connection could not be established.')
        }

        const [session, csrf] = await Promise.all([
          sessionResponse.json() as Promise<Session>,
          csrfResponse.json() as Promise<{ csrfToken: string }>,
        ])

        if (active) {
          setAuth({
            session,
            csrfToken: csrf.csrfToken,
            loading: false,
            error: '',
            configured: true,
          })
        }
      } catch {
        if (active) {
          setAuth((current) => ({
            ...current,
            loading: false,
            error: 'Could not establish a secure connection to the sign-in service. Please try again.',
          }))
        }
      }
    }

    void loadAuthState()
    return () => {
      active = false
    }
  }, [])

  return auth
}