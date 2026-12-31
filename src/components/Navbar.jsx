import { Link, useLocation } from 'react-router-dom'

const Navbar = () => {
  // Keep the editor mounted while the user reads a legal page.
  const editing = useLocation().pathname === '/editor'
  const legal = editing ? { target: '_blank', rel: 'noopener noreferrer', title: 'Opens in a new tab' } : {}

  return (
    <nav aria-label="Main" className="bg-gray-900 px-3 sm:px-4 text-white">
      <div className="container mx-auto flex min-h-[60px] flex-wrap justify-between items-center gap-x-2">
        <Link to="/" className="inline-flex items-center gap-2 text-lg sm:text-xl font-bold">
          <img width="34" height="34" className="rounded-lg bg-white p-1" src="/assets/images/logo-192x192.png" alt="" />
          <span>PrintCSS<span className="hidden sm:inline"> Playground</span></span>
        </Link>
        <div className="flex items-center gap-3 sm:gap-5 text-sm sm:text-base [&_a]:py-2 hover:[&_a]:underline">
          <Link to="/" className="hidden sm:inline">Home</Link>
          <Link to="/editor">Editor</Link>
          <a href="/privacy" {...legal}>Privacy<span className="hidden sm:inline"> Policy</span></a>
          <a href="/imprint" {...legal}>Imprint</a>
        </div>
      </div>
    </nav>
  )
}

export default Navbar
