import { AuthState } from '../auth/auth'
import Brand from './Brand'

function CharacterHeader({ auth }: { auth: AuthState }) {
    const user = auth.session?.user
  
    return (
      <header className="site-header character-header">
        <Brand />
        <div className="header-user">
          <span>{user?.name || user?.email}</span>
          <form action="/auth/signout" method="post">
            <input type="hidden" name="csrfToken" value={auth.csrfToken} />
            <input type="hidden" name="callbackUrl" value="/" />
            <button className="header-user__signout" type="submit">Sign out</button>
          </form>
        </div>
      </header>
    )
  }
export default CharacterHeader