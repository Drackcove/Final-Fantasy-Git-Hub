import { useEffect, useState, type FormEvent } from 'react'

function LoginPage() {
  const [csrfToken, setCsrfToken] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function loadCsrfToken() {
      try {
        const response = await fetch('/auth/csrf')
        const result = await response.json() as { csrfToken?: string }
        if (!response.ok || !result.csrfToken) {
          throw new Error('The secure sign-in token could not be loaded.')
        }
        if (active) setCsrfToken(result.csrfToken)
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load the sign-in form.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadCsrfToken()
    return () => {
      active = false
    }
  }, [])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    setSubmitting(true)
    setError('')
    try {
      const response = await fetch('/auth/callback/credentials', {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          'X-Auth-Return-Redirect': '1',
        },
        body: new URLSearchParams({
          csrfToken,
          callbackUrl: window.location.href,
          email: String(formData.get('email') ?? ''),
          password: String(formData.get('password') ?? ''),
        }),
      })
      const result = await response.json() as { url?: string }
      if (!response.ok || !result.url) {
        throw new Error('The sign-in service returned an invalid response.')
      }

      const redirect = new URL(result.url, window.location.origin)
      if (redirect.searchParams.has('error')) {
        setError('Email or password is incorrect, or this account is not authorized.')
        return
      }
      window.location.reload()
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : 'Could not sign in.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="access-screen">
      <section className="access-card">
        <p className="eyebrow">CYBERDECK / ADMINISTRATUM</p>
        <h1>Catalog control</h1>
        <p>Sign in with an account authorized for Administratum.</p>
        {error && <p className="notice notice--error" role="alert">{error}</p>}
        <form className="form-stack" onSubmit={(event) => void signIn(event)}>
          <label>
            Email
            <input autoComplete="email" name="email" required type="email" />
          </label>
          <label>
            Password
            <input autoComplete="current-password" maxLength={128} name="password" required type="password" />
          </label>
          <button className="button button--primary" disabled={loading || !csrfToken || submitting} type="submit">
            {submitting ? 'Signing in…' : loading ? 'Loading secure sign-in…' : 'Sign in'}
          </button>
        </form>
        <p className="access-card__footnote">
          Access is limited to addresses configured in the API's <code>ADMIN_EMAILS</code> setting.
        </p>
      </section>
    </main>
  )
}

export default LoginPage
