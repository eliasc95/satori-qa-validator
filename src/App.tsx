import { BrowserRouter, HashRouter, Routes, Route } from 'react-router-dom'
import './App.css'
import QAValidation from './pages/qa-validation'

const isElectron = navigator.userAgent.includes('Electron')
const Router = isElectron ? HashRouter : BrowserRouter

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<QAValidation />} />
      </Routes>
    </Router>
  )
}

export default App
