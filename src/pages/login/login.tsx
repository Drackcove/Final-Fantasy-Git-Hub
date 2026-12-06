import { useState, useEffect, FormEvent } from 'react'
import { AuthState } from '../../auth/auth.tsx'
import Brand from '../../components/Brand.tsx'
import ArrowIcon from '../../components/Arrow.tsx'

function LoginPage({ auth }: { auth: AuthState }) {
  const errorParam = new URLSearchParams(window.location.search).get('error')
  const [registering, setRegistering] = useState(false)
  const [registrationError, setRegistrationError] = useState('')
  const [registrationSuccess, setRegistrationSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [signInError, setSignInError] = useState(() => (
    errorParam === 'CredentialsSignin'
      ? 'Email or password is incorrect.'
      : errorParam
        ? 'Sign-in could not be completed. Please try again.'
        : ''
  ))

  async function signInAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    setSubmitting(true)
    setSignInError('')

    try {
      const response = await fetch('/auth/callback/credentials', {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          'X-Auth-Return-Redirect': '1',
        },
        body: new URLSearchParams({
          csrfToken: auth.csrfToken,
          callbackUrl: '/characters',
          email: String(formData.get('email') ?? ''),
          password: String(formData.get('password') ?? ''),
        }),
      })
      const result = await response.json() as { url?: string }
      if (!response.ok || !result.url) {
        throw new Error('The sign-in service returned an invalid response.')
      }

      const redirectUrl = new URL(result.url, window.location.origin)
      const error = redirectUrl.searchParams.get('error')
      if (error === 'CredentialsSignin') {
        setSignInError('Email or password is incorrect.')
      } else if (error) {
        setSignInError('The sign-in service could not complete your request. Please try again.')
      } else {
        window.location.assign('/characters')
      }
    } catch {
      setSignInError('Could not reach the sign-in service. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function registerAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const password = String(formData.get('password') ?? '')

    if (password !== formData.get('confirmPassword')) {
      setRegistrationError('Your passwords do not match.')
      return
    }

    setSubmitting(true)
    setRegistrationError('')
    setRegistrationSuccess('')

    try {
      const response = await fetch('/api/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: formData.get('name'),
          email: formData.get('email'),
          password,
        }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Account creation failed. Please try again.')

      form.reset()
      setRegistering(false)
      setRegistrationSuccess('Account created. Sign in with your new email and password.')
    } catch (error) {
      setRegistrationError(
        error instanceof Error ? error.message : 'Account creation failed. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  useEffect(() => {
    if (auth.session?.user) window.location.replace('/characters')
  }, [auth.session])

  return (
    <main className="login-page">
      <section className="login-aside">
        <Brand light />
        <div className="login-aside__content">
          <span className="eyebrow">ACCESS POINT / 001</span>
          <h1>Good to have<br />you <span>back.</span></h1>
          <p>Your cyberdeck is right where you left it.</p>
          <div className="login-aside__coordinates"><span>DRACKCOVE_OS</span><span>EST. 2026&nbsp; · &nbsp;PRIVATE NETWORK</span></div>
        </div>
        <div className="login-art" aria-hidden="true"><div /><div /><div /><span>DC</span></div>
        <span className="login-aside__serial">SIGNAL / 34.05.19</span>
      </section>
      <section className="login-main">
        <a className="login-back" href="/">← <span>Back to home</span></a>
        <div className="login-form-wrap">
          <div className="login-heading">
            <span className="eyebrow">{registering ? 'NEW ACCOUNT' : 'SECURE ACCESS'}</span>
            <h2>{registering ? <>Create your<br />cyberdeck account.</> : <>Sign in to your<br />cyberdeck.</>}</h2>
            <p>{registering ? 'A few details and your corner of the web is ready.' : 'Your own corner of the internet is waiting.'}</p>
          </div>
          {signInError && <div className="login-error" role="alert">{signInError}</div>}
          {auth.error && <div className="login-error" role="alert">{auth.error}</div>}
          {registrationError && <div className="login-error" role="alert">{registrationError}</div>}
          {registrationSuccess && <div className="login-success" role="status">{registrationSuccess}</div>}
          {registering ? (
            <form className="signin-form credential-form" onSubmit={registerAccount}>
              <label className="auth-field">Name<input name="name" autoComplete="name" maxLength={80} required /></label>
              <label className="auth-field">Email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
              <label className="auth-field">Password<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
              <label className="auth-field">Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
              <button className="login-submit" type="submit" disabled={auth.loading || !auth.configured || submitting}>
                <span>{submitting ? 'Creating account…' : 'Create account'}</span><ArrowIcon />
              </button>
            </form>
          ) : (
            <form action="/auth/callback/credentials" method="post" onSubmit={signInAccount} className="signin-form credential-form">
              <input type="hidden" name="csrfToken" value={auth.csrfToken} />
              <input type="hidden" name="callbackUrl" value="/characters" />
              <label className="auth-field">Email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
              <label className="auth-field">Password<input name="password" type="password" autoComplete="current-password" maxLength={128} required /></label>
              <button className="login-submit" type="submit" disabled={auth.loading || !auth.csrfToken || submitting}>
                <span>{submitting ? 'Signing in securely…' : auth.loading ? 'Connecting securely…' : 'Sign in'}</span><ArrowIcon />
              </button>
            </form>
          )}
          <div className="login-divider"><span /> <small>{registering ? 'ALREADY HAVE AN ACCOUNT?' : 'NEW TO THE CYBERDECK?'}</small> <span /></div>
          <button
            className="login-switch"
            type="button"
            onClick={() => {
              setRegistering((current) => !current)
              setRegistrationError('')
              setRegistrationSuccess('')
            }}
          >
            {registering ? 'Return to sign in' : 'Create an account'}
          </button>
          <p className="login-privacy">Passwords are stored as salted, one-way hashes. We never save them in plain text.</p>
          <div className="login-secure"><span className="login-secure__icon">✳</span><span><strong>Secure by default</strong><small>MongoDB account records and signed, HTTP-only sessions.</small></span><i /></div>
        </div>
        <footer className="login-footer"><span>© 2026 DRACKCOVE’S CYBERDECK</span><span>CONNECTION ENCRYPTED <i /></span></footer>
      </section>
    </main>
  )
}
export default LoginPage
