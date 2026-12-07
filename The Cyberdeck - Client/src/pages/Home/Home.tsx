import Header from '../../components/header'
import Brand from '../../components/Brand'
import ArrowIcon from '../../components/Arrow'
import {AuthState} from '../../auth/auth'
import ChooseCharacterPage from '../character/character_menu';

function HomePage({ auth }: { auth: AuthState }) {
    if (auth.session?.user) {
        return <ChooseCharacterPage auth={auth} />
    }
  return (
    <main className="home-page">
      <Header auth={auth} />
      <section className="hero">
        <div className="hero__copy">
          <div className="hero__actions">
            {auth.session?.user ? (
              <a className="button button--primary" href="#systems">Enter your cyberdeck <ArrowIcon /></a>
            ) : (
              <a className="button button--primary" href="/login">Get connected <ArrowIcon /></a>
            )}
          </div>
          {auth.error && (
            <div className="auth-notice" role="status">
              <span>{auth.configured ? 'CONNECTION NOTICE' : 'SETUP REQUIRED'}</span>
              <p>{auth.error}</p>
            </div>
          )}
        </div>
      </section>
      <footer className="site-footer">
        <Brand />
        <span>© 2026 DRACKCOVE’S CYBERDECK</span>
      </footer>
    </main>
  )
}

export default HomePage;