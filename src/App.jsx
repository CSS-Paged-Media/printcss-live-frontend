import { lazy, Suspense } from 'react'
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom'
import Navbar, { Notice } from './components/Navbar'
import Home from './components/Home'

// Lazy-loaded so the bundled Monaco editor is only downloaded on /editor
const CodeEditor = lazy(() => import('./components/CodeEditor'))

function App() {
  return (
    <Router>
      <div className="flex flex-col">
        <Navbar />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/privacy" element={<Notice name="privacy" fullPage />} />
          <Route path="/imprint" element={<Notice name="imprint" fullPage />} />
          <Route path="/editor" element={<Suspense fallback={null}><CodeEditor /></Suspense>} />
        </Routes>
      </div>
    </Router>
  )
}

export default App
