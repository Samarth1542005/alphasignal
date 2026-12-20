import { useEffect, useRef, useState } from 'react'
import { Search, ArrowRight, Command, X } from 'lucide-react'

export default function SearchBar({ onSearch }) {
  const [input, setInput] = useState('')
  const field = useRef(null)

  useEffect(() => {
    const focusSearch = event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        field.current?.focus()
        field.current?.select()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  const handleSearch = (event) => {
    event.preventDefault()
    const ticker = input.trim().toUpperCase()
    setInput(ticker)
    onSearch(ticker)
  }

  return (
    <form onSubmit={handleSearch} className="flex gap-3 mb-10">
      <div className="search-shell command-bar min-w-0 flex-1 flex items-center px-4 md:px-5 gap-3">
        <Search className="text-zinc-400 w-4 h-4 flex-shrink-0" />
        <input
          ref={field}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          aria-label="Stock ticker"
          required
          pattern="\s*[A-Za-z0-9][A-Za-z0-9.&\-]{0,19}\s*"
          title="Enter a ticker such as AAPL or TCS.NS, up to 20 characters."
          placeholder="Search a ticker — AAPL, TCS.NS, NVDA..."
          className="min-w-0 flex-1 bg-transparent py-4 text-white placeholder-white/25 outline-none text-sm"
        />
        {input && (
          <button type="button" onClick={() => { setInput(''); field.current?.focus() }} className="text-white/30 hover:text-white transition" aria-label="Clear search">
            <X size={15} />
          </button>
        )}
        <span className="hidden sm:flex items-center gap-1 text-[10px] text-white/25 mono border border-white/10 rounded px-2 py-1"><Command size={10} /> K</span>
      </div>
      <button
        type="submit"
        className="teal-button px-5 md:px-8 py-4 font-bold rounded-xl transition-all duration-200 text-xs tracking-wide flex items-center gap-2"
      >
        Analyze <ArrowRight size={15} />
      </button>
    </form>
  )
}