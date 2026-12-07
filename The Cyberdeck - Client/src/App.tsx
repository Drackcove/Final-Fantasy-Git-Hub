
import './App.css'
import {BrowserRouter as Router, Routes, Route} from 'react-router-dom'
import CharacterPage from './pages/character/character.tsx'
import CharacterBuilderPage from './pages/builder/builder.tsx'
import ChooseCharacterPage from './pages/character/character_menu.tsx'
import HomePage from './pages/Home/Home.tsx'
import LoginPage from './pages/login/login.tsx'
import { useAuthState } from './auth/auth.tsx'

function App() {
  const auth = useAuthState()
  const pathname = window.location.pathname
  const characterId = pathname.startsWith('/characters/') ? pathname.split('/')[2] ?? '' : ''
  
  return (<main className="main-content">
    <Router>
      <Routes>
        <Route path="/characters/:characterId/builder" element={<CharacterBuilderPage auth={auth} characterId={characterId} />} />
        <Route path="/characters/:characterId" element={<CharacterPage auth={auth} characterId={characterId} />} />
        <Route path="/characters" element={<ChooseCharacterPage auth={auth} />} />
        <Route path="/" element={<HomePage auth={auth} />} />
        <Route path="/login" element={<LoginPage auth={auth} />} />
      </Routes>
    </Router>
  </main>);
}
  
export default App
