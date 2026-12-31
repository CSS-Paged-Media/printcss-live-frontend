import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import legalCss from '../../public/legal.css?raw'

// Standalone hosting rewrites direct legal URLs to the SPA. Use the same
// operator-supplied build variables as the original site on that host only.
const standalone = import.meta.env.MODE !== 'cloudflare' && import.meta.env.MODE !== 'staging'
const legacy = standalone ? {
  privacy: import.meta.env.VITE_PRIVACY_HTML, imprint: import.meta.env.VITE_IMPRINT_HTML
} : {}
const titles = { privacy: 'Privacy Policy', imprint: 'Imprint' }

export function Notice({ name, fullPage = false }) {
  const html = legacy[name]
  if (!html && fullPage) return <p role="alert">This page could not load. Please refresh to try again.</p>
  const source = html
    ? {srcDoc: '<!doctype html><meta charset="utf-8"><style>' + legalCss +
        'body{background:white} main{padding-block:1rem}</style><main>' + html + '</main>'}
    : {src: '/' + name + '?dialog=1'}
  return <iframe title={titles[name]} {...source} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
    className={fullPage ? 'w-full h-[calc(100dvh-60px)]' : 'w-full h-80 max-h-[65dvh]'} />
}

export default function Navbar() {
  const [notice, setNotice] = useState(null)
  const modal = useRef(null)
  useEffect(() => {
    if (notice && !modal.current.open) modal.current.showModal()
  }, [notice])
  const open = name => event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return
    event.preventDefault()
    setNotice(name)
  }
  return (
    <>
      <nav aria-label="Main" className="bg-gray-900 px-3 sm:px-4 text-white">
        <div className="container mx-auto flex min-h-[60px] justify-between items-center gap-x-2">
          <Link to="/" className="inline-flex items-center gap-2 text-lg sm:text-xl font-bold">
            <img width="34" height="34" className="rounded-lg bg-white p-1" src="/assets/images/logo-192x192.png" alt="" />
            <span>PrintCSS<span className="hidden sm:inline"> Playground</span></span>
          </Link>
          <div className="flex items-center gap-3 sm:gap-4 text-sm sm:text-base [&_a]:py-2">
            <Link to="/" className="hidden sm:inline">Home</Link>
            <Link to="/editor">Editor</Link>
            <a href="/privacy" onClick={open('privacy')}>Privacy<span className="hidden sm:inline"> Policy</span></a>
            <a href="/imprint" onClick={open('imprint')}>Imprint</a>
          </div>
        </div>
      </nav>
      <dialog ref={modal} aria-label={titles[notice]} onClose={() => setNotice(null)}
        className="m-auto bg-white p-4 rounded shadow-md w-[94vw] sm:w-[32rem] lg:w-1/3 lg:min-w-[26rem] backdrop:bg-black/50">
        {notice && <Notice name={notice} />}
        <div className="mt-4 flex justify-end">
          <button onClick={() => modal.current.close()} className="px-4 py-2 bg-blue-500 hover:bg-blue-700 text-white font-bold rounded">Close</button>
        </div>
      </dialog>
    </>
  )
}
