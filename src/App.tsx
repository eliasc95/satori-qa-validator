import { BrowserRouter, HashRouter, Routes, Route } from 'react-router-dom'
import './App.css'
import QAValidation from './pages/qa-validation'

const isElectron = navigator.userAgent.includes('Electron')
const Router = isElectron ? HashRouter : BrowserRouter

// Vite injects this from vite.config.ts's `base` setting at build time:
//   - Production GH Pages build: "/satori-qa-validator/"
//   - Local `npm run dev`:        "/"
//   - Electron production:        "/"  (file:// origin)
// React Router v6 normalizes trailing slashes internally, so passing the
// raw BASE_URL is safe in every mode. HashRouter ignores basename because
// hash routing lives in the URL fragment, but passing it is harmless.
const basename = import.meta.env.BASE_URL

function App() {
  return (
    <Router basename={basename}>
      <Routes>
        <Route path="/" element={<QAValidation />} />
      </Routes>
    </Router>
  )
}

export default App
