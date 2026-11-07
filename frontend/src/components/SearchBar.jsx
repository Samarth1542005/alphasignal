import { useState } from 'react'
import { Search, ArrowRight, Command, X } from 'lucide-react'

export default function SearchBar({ onSearch }) {
  const [input, setInput] = useState('')

  const handleSearch = () => {
    if (input.trim()) {
      onSearch(input.trim().toUpperCase())
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleSearch()
  }

  return (
    <div className="flex gap-3 mb-10">
      <div className="search-shell command-bar flex-1 flex items-center px-4 md:px-5 gap-3">
        <Search className="text-zinc-400 w-4 h-4 flex-shrink-0" />
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search a ticker — AAPL, TCS.NS, NVDA..."
          className="flex-1 bg-transparent py-4 text-white placeholder-white/25 outline-none text-sm"
        />
        {input && (
          <button onClick={() => setInput('')} className="text-white/30 hover:text-white transition" aria-label="Clear search">
            <X size={15} />
          </button>
        )}
        <span className="hidden sm:flex items-center gap-1 text-[10px] text-white/25 mono border border-white/10 rounded px-2 py-1"><Command size={10} /> K</span>
      </div>
      <button
        onClick={handleSearch}
        className="teal-button px-5 md:px-8 py-4 font-bold rounded-xl transition-all duration-200 text-xs tracking-wide flex items-center gap-2"
      >
        Analyze <ArrowRight size={15} />
      </button>
    </div>
  )
}