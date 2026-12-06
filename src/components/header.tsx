import  Brand from './Brand'
import  {AuthState}  from '../auth/auth'
import ArrowIcon from './Arrow'

function Header({ auth }: { auth: AuthState }) {
  const user = auth.session?.user

  return (
    <header className="site-header">
      <Brand />
      <nav className="header-nav" aria-label="Main navigation">
        <a className="header-nav__link" href="#systems">The system</a>
        {user ? (
          <div className="header-user">
            {user.image && <img src={user.image} alt="" />}
            <span>{user.name || user.email}</span>
            <form action="/auth/signout" method="post">
              <input type="hidden" name="csrfToken" value={auth.csrfToken} />
              <input type="hidden" name="callbackUrl" value="/" />
              <button className="header-user__signout" type="submit">Sign out</button>
            </form>
          </div>
        ) : (
          <a className="header-login" href="/login">Sign in <ArrowIcon /></a>
        )}
      </nav>
    </header>
  )
}
export default Header;