import { useState } from 'react'
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  ChevronRight,
  Globe2,
  LineChart,
  Newspaper,
  Plus,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react'

const features = [
  {
    icon: Target,
    title: 'A clear recommendation',
    copy: 'RSI, MACD, moving averages, and Bollinger Bands are weighed into BUY, SELL, or HOLD, with an indicator score and the reasons written out.',
  },
  {
    icon: Globe2,
    title: 'NSE and NYSE coverage',
    copy: 'Search TCS.NS, RELIANCE.NS, AAPL, or NVDA the same way. One workspace for the symbols you already follow.',
  },
  {
    icon: BrainCircuit,
    title: 'A 7-session price forecast',
    copy: 'Each of the next seven sessions gets its own estimate based on price moves, volume and volatility.',
  },
  {
    icon: BarChart3,
    title: 'A stock screener you can read',
    copy: 'News is scored with FinBERT. Volatility is labeled low, medium, or high. A backtest shows how historical forecasts lined up with later prices.',
  },
]

const steps = [
  { n: '01', title: 'Search a stock', copy: 'Type any NSE or NYSE symbol. The workspace does not ask you to configure a model.' },
  { n: '02', title: 'The models run', copy: 'Price history feeds the forecast. Headlines feed sentiment. Technicals feed the recommendation.' },
  { n: '03', title: 'Read the result', copy: 'One decision, a seven-session forecast, sentiment, and the indicators used to get there.' },
  { n: '04', title: 'Check forecasts', copy: 'A backtest compares historical price forecasts with what the price actually did on that name.' },
]

const faqs = [
  {
    q: 'What is AlphaSignal?',
    a: 'A research workspace for listed stocks. Search a ticker and you get a BUY, SELL, or HOLD call, a 7-session price forecast, news sentiment, technical indicators, and a backtest of price forecasts.',
  },
  {
    q: 'Is this financial advice?',
    a: 'No. AlphaSignal is a research tool. It is not a broker, it does not place trades, and nothing on the page is a recommendation to buy or sell a security.',
  },
  {
    q: 'Which markets can I search?',
    a: 'NSE and NYSE symbols. Indian names use the .NS suffix, such as TCS.NS or RELIANCE.NS. US names such as AAPL, NVDA, and TSLA work as written.',
  },
  {
    q: 'How does the 7-session forecast work?',
    a: 'The model estimates each session relative to the latest close. The backtest shows how often the forecast got the direction right and how its price error compares with using the last close.',
  },
  {
    q: 'Where does the news sentiment come from?',
    a: 'FinBERT classifies company headlines as positive, negative or neutral. A label identifies when the app falls back to keywords. Sentiment is separate from price forecasts and technical signals.',
  },
]

const plans = [
  {
    name: 'Free',
    price: '$0',
    cadence: 'to start',
    blurb: 'Search a ticker and read the research card.',
    items: ['BUY, SELL, or HOLD with reasons', 'Technical indicators', 'News sentiment', 'One research workspace'],
    cta: 'Start free',
    featured: false,
  },
  {
    name: 'Research',
    price: '$0',
    cadence: 'included',
    blurb: 'The full workspace, open while AlphaSignal is in beta.',
    items: ['7-session forecast', 'FinBERT headline scoring', 'Forecast backtest', 'NSE and NYSE symbols', 'Risk labeled in plain language'],
    cta: 'Open workspace',
    featured: true,
    badge: 'Included',
  },
  {
    name: 'Desk',
    price: 'Custom',
    cadence: 'for a team',
    blurb: 'The same read, walked through for a shared watchlist.',
    items: ['Everything in Research', 'A walkthrough of the models', 'Help choosing the first tickers'],
    cta: 'Request a walkthrough',
    featured: false,
  },
]

const marks = [
  { name: 'Signals', mark: 'S' },
  { name: 'Forecast', mark: 'F' },
  { name: 'Sentiment', mark: 'N' },
  { name: 'Backtest', mark: 'B' },
  { name: 'Coverage', mark: 'C' },
  { name: 'Risk', mark: 'R' },
]

const heat = [
  [0.35, 0.72, 0.88, 0.5, 0.94, 0.66, 0.42, 0.8],
  [0.58, 0.9, 0.44, 0.76, 0.62, 0.95, 0.38, 0.7],
  [0.82, 0.48, 0.91, 0.33, 0.77, 0.55, 0.86, 0.6],
  [0.46, 0.84, 0.63, 0.92, 0.4, 0.73, 0.57, 0.88],
]

function EnergyOrb() {
  return (
    <div className="orb" aria-hidden="true">
      <div className="orb-stars" />
      <div className="orb-haze" />
      <svg viewBox="0 0 520 520" className="orb-svg">
        <defs>
          <radialGradient id="orbCore" cx="50%" cy="46%" r="52%">
            <stop offset="0%" stopColor="#fff7ff" />
            <stop offset="18%" stopColor="#f3e8ff" />
            <stop offset="42%" stopColor="#c084fc" />
            <stop offset="68%" stopColor="#6d28d9" />
            <stop offset="100%" stopColor="#1a0533" />
          </radialGradient>
          <linearGradient id="ribbonA" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="35%" stopColor="#e9d5ff" />
            <stop offset="100%" stopColor="#7c3aed" />
          </linearGradient>
          <linearGradient id="ribbonB" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fae8ff" />
            <stop offset="50%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#4c1d95" />
          </linearGradient>
          <filter id="orbGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle cx="260" cy="260" r="132" fill="url(#orbCore)" />
        <g className="orb-spin spin-a">
          <ellipse cx="260" cy="260" rx="198" ry="72" fill="none" stroke="url(#ribbonA)" strokeWidth="14" filter="url(#orbGlow)" transform="rotate(-32 260 260)" />
        </g>
        <g className="orb-spin spin-b">
          <ellipse cx="260" cy="260" rx="176" ry="58" fill="none" stroke="#f5f3ff" strokeWidth="3.5" opacity="0.85" transform="rotate(18 260 260)" />
        </g>
        <g className="orb-spin spin-c">
          <ellipse cx="260" cy="260" rx="154" ry="118" fill="none" stroke="url(#ribbonB)" strokeWidth="8" opacity="0.9" transform="rotate(64 260 260)" filter="url(#orbGlow)" />
        </g>
        <ellipse cx="260" cy="260" rx="118" ry="168" fill="none" stroke="#ddd6fe" strokeWidth="2" opacity="0.55" transform="rotate(-72 260 260)" />
        <circle cx="214" cy="214" r="46" fill="#ffffff" opacity="0.18" />
      </svg>
    </div>
  )
}

function PreviewCard() {
  return (
    <div className="preview-card">
      <div className="preview-top">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-violet-200/70">Illustrative · AAPL</p>
          <p className="mt-1 text-sm font-semibold text-white">Recommendation trend</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="preview-chip">Signal BUY</span>
          <span className="preview-chip quiet">Score +5 of 7</span>
        </div>
      </div>
      <div className="preview-tabs">
        {['Overview', 'Technicals', 'Forecast', 'Sentiment', 'Backtest'].map((tab, i) => (
          <span key={tab} className={i === 0 ? 'preview-tab active' : 'preview-tab'}>{tab}</span>
        ))}
      </div>
      <div className="heat-grid" aria-hidden="true">
        {heat.flat().map((value, i) => (
          <span key={i} style={{ background: `rgba(52, 211, 153, ${0.18 + value * 0.72})` }} />
        ))}
      </div>
      <div className="preview-foot">
        <span>Price path</span>
        <span>Sentiment</span>
        <span>Risk</span>
        <span className="text-emerald-300">Medium</span>
      </div>
    </div>
  )
}

export default function LandingPage({ onLogin, onRegister }) {
  const [openFaq, setOpenFaq] = useState(0)
  const start = onRegister || onLogin

  return (
    <div className="violet-page">
      <div className="site-canvas">
        <nav className="site-nav">
          <a href="#top" className="flex items-center gap-2.5">
            <span className="brand-mark"><Sparkles size={14} /></span>
            <span className="font-semibold tracking-tight">AlphaSignal</span>
          </a>
          <div className="nav-links">
            <a href="#top">Home</a>
            <a href="#platform">Platform</a>
            <a href="#screener">Screener</a>
            <a href="#pricing">Pricing</a>
            <a href="#contact">Contact</a>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onLogin || start} className="ghost-button nav-auth">Login</button>
            <button onClick={start} className="purple-button nav-auth">Register</button>
          </div>
        </nav>

        <section id="top" className="hero">
          <div className="hero-copy">
            <span className="pill-badge"><Sparkles size={12} /> Stock research, made readable</span>
            <h1>Find a clearer read on any listed stock.</h1>
            <p>
              AlphaSignal brings a recommendation, a 7-session forecast, and headline sentiment into one workspace, so you can see the model and the reasons behind it.
            </p>
            <div className="hero-actions">
              <button onClick={start} className="white-button">
                Try the screener <ArrowRight size={16} />
              </button>
              <a href="#platform" className="ghost-button hero-secondary">How the models work</a>
            </div>
          </div>
          <EnergyOrb />
        </section>

        <section className="trust-row">
          <p>One read across the signal, the forecast, the news, and the risk</p>
          <div className="trust-logos">
            {marks.map((item) => (
              <span key={item.name} className="trust-logo">
                <i>{item.mark}</i>
                {item.name}
              </span>
            ))}
          </div>
        </section>

        <section id="platform" className="section">
          <div className="section-head">
            <span className="pill-badge">Features</span>
            <h2>Powerful tools for a smarter read on a stock</h2>
            <p>From a first ticker to a name you already follow, AlphaSignal lays out the decision, the forecast, the news, and the risk in one place.</p>
          </div>
          <div className="feature-grid">
            {features.map(feature => (
              <article key={feature.title} className="feature-card">
                <span className="feature-icon"><feature.icon size={18} strokeWidth={1.75} /></span>
                <h3>{feature.title}</h3>
                <p>{feature.copy}</p>
                <a href="#screener" className="learn-more">Learn more <ChevronRight size={14} /></a>
              </article>
            ))}
          </div>
        </section>

        <section id="screener" className="platform-band">
          <div className="platform-copy">
            <span className="pill-badge">Platform</span>
            <h2>A research workspace for modern investors</h2>
            <p>
              <ShieldCheck size={16} />
              Public prices, technicals, and headlines, scored and written in plain language. Research only — not a broker, and not financial advice.
            </p>
            <button onClick={start} className="white-button mt-6">
              Open a workspace <ArrowRight size={16} />
            </button>
          </div>
          <PreviewCard />
        </section>

        <section id="how" className="section">
          <div className="section-head">
            <span className="pill-badge">How it works</span>
            <h2>Four steps from a ticker to a decision</h2>
            <p>You search a symbol. AlphaSignal fetches the market data, runs the analysis, and lays the result out so you can read it.</p>
          </div>
          <div className="step-grid">
            {steps.map((step) => (
              <article key={step.n} className="step-card">
                <span className="step-icon"><LineChart size={16} /></span>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
                <span className="step-num">{step.n}</span>
              </article>
            ))}
          </div>
        </section>

        <section id="faq" className="section faq-section">
          <div className="section-head">
            <span className="pill-badge">FAQ</span>
            <h2>Frequently asked questions</h2>
            <p>What the models do, which markets they cover, and what this product is not.</p>
          </div>
          <div className="faq-list">
            {faqs.map((item, index) => {
              const open = openFaq === index
              return (
                <button
                  key={item.q}
                  className={`faq-item ${open ? 'open' : ''}`}
                  onClick={() => setOpenFaq(open ? -1 : index)}
                  aria-expanded={open}
                >
                  <span className="faq-q">
                    {item.q}
                    <Plus size={16} className="faq-plus" />
                  </span>
                  {open && <span className="faq-a">{item.a}</span>}
                </button>
              )
            })}
          </div>
        </section>

        <section id="pricing" className="section">
          <div className="section-head">
            <span className="pill-badge">Pricing</span>
            <h2>Choose your plan</h2>
            <p>The research workspace is free while AlphaSignal is open. No card required to search a stock.</p>
          </div>
          <div className="plan-grid">
            {plans.map((plan) => (
              <article key={plan.name} className={`plan-card ${plan.featured ? 'featured' : ''}`}>
                {plan.badge && <span className="plan-badge">{plan.badge}</span>}
                <p className="plan-name">{plan.name}</p>
                <p className="plan-price">{plan.price} <span>{plan.cadence}</span></p>
                <p className="plan-blurb">{plan.blurb}</p>
                {plan.name === 'Desk' ? (
                  <a href="#contact" className="ghost-button plan-cta">{plan.cta}</a>
                ) : (
                  <button onClick={start} className={plan.featured ? 'white-button plan-cta' : 'ghost-button plan-cta'}>{plan.cta}</button>
                )}
                <ul>
                  {plan.items.map((item) => (
                    <li key={item}><Newspaper size={13} /> {item}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <footer id="contact" className="site-footer">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="brand-mark"><Sparkles size={14} /></span>
              <span className="font-semibold">AlphaSignal</span>
            </div>
            <p className="footer-trust">Trusted by investors who want the model in the open.</p>
          </div>
          <div className="footer-links">
            <a href="#platform">Platform</a>
            <a href="#screener">Screener</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
          </div>
          <p className="footer-note">AlphaSignal · 2026 · For research. Not a broker, and not financial advice.</p>
        </footer>
      </div>
    </div>
  )
}
