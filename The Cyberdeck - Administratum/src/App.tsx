import { useEffect, useState } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import ItemFormPage from './pages/ItemFormPage'
import ItemsPage from './pages/ItemsPage'
import LoginPage from './pages/LoginPage'

type AccessState =
  | { status: 'loading' }
  | { status: 'anonymous' }
  | { status: 'administrator'; email: string; csrfToken: string }
  | { status: 'blocked'; message: string; csrfToken: string }

function App() {
  const [access, setAccess] = useState<AccessState>({ status: 'loading' })

  useEffect(() => {
    let active = true

    async function checkAccess() {
      try {
        const [accessResponse, csrfResponse] = await Promise.all([
          fetch('/api/admin/session'),
          fetch('/auth/csrf'),
        ])
        const csrf = csrfResponse.ok
          ? await csrfResponse.json() as { csrfToken?: string }
          : {}

        if (accessResponse.status === 401) {
          if (active) setAccess({ status: 'anonymous' })
          return
        }

        const result = await accessResponse.json() as {
          user?: { email?: string }
          error?: string
        }
        if (!accessResponse.ok || !result.user?.email) {
          if (active) {
            setAccess({
              status: 'blocked',
              message: result.error || 'Administratum access could not be verified.',
              csrfToken: csrf.csrfToken ?? '',
            })
          }
          return
        }

        if (active) {
          setAccess({
            status: 'administrator',
            email: result.user.email,
            csrfToken: csrf.csrfToken ?? '',
          })
        }
      } catch {
        if (active) {
          setAccess({
            status: 'blocked',
            message: 'Could not connect to the Cyberdeck API.',
            csrfToken: '',
          })
        }
      }
    }

    void checkAccess()
    return () => {
      active = false
    }
  }, [])

  if (access.status === 'loading') {
    return <main className="access-screen"><p>Connecting to the API…</p></main>
  }
  if (access.status === 'anonymous') {
    return <LoginPage />
  }
  if (access.status === 'blocked') {
    return (
      <main className="access-screen">
        <div className="access-card">
          <p className="eyebrow">ADMINISTRATUM / ACCESS CONTROL</p>
          <h1>Access unavailable</h1>
          <p role="alert">{access.message}</p>
          {access.csrfToken && (
            <form action="/auth/signout" method="post">
              <input name="csrfToken" type="hidden" value={access.csrfToken} />
              <input name="callbackUrl" type="hidden" value="/" />
              <button className="button button--quiet" type="submit">Sign out</button>
            </form>
          )}
          <button className="button button--quiet" onClick={() => window.location.reload()} type="button">
            Retry
          </button>
        </div>
      </main>
    )
  }

  return (
    <BrowserRouter>
      <div className="admin-app">
        <header className="topbar">
          <Link className="brand" to="/">
            <span className="brand__mark">A</span>
            <span><strong>ADMINISTRATUM</strong><small>CYBERDECK CATALOG CONTROL</small></span>
          </Link>
          <nav aria-label="Administratum navigation" className="topbar__nav">
            <Link to="/">Items</Link>
            <Link className="button button--primary" to="/items/new">New item <span aria-hidden="true">+</span></Link>
          </nav>
          <div className="account">
            <span>{access.email}</span>
            <form action="/auth/signout" method="post">
              <input name="csrfToken" type="hidden" value={access.csrfToken} />
              <input name="callbackUrl" type="hidden" value="/" />
              <button type="submit">Sign out</button>
            </form>
          </div>
        </header>
        <main className="workspace">
          <Routes>
            <Route path="/" element={<ItemsPage />} />
            <Route path="/items/new" element={<ItemFormPage mode="create" />} />
            <Route path="/items/:id" element={<ItemFormPage mode="edit" />} />
            <Route path="*" element={<section className="panel"><h1>Page not found</h1><Link to="/">Return to items</Link></section>} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}

export default App
