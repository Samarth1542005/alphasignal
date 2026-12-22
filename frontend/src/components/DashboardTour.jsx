import { useRef, useState } from 'react'
import {
  Activity, ChartNoAxesCombined, ChevronLeft, ChevronRight, Crosshair,
  Maximize2, Newspaper, SlidersHorizontal, X, ZoomIn, ZoomOut,
} from 'lucide-react'
import chart from '../assets/tour/chart.webp'
import indicators from '../assets/tour/indicators.webp'
import forecast from '../assets/tour/forecast.webp'
import news from '../assets/tour/news.webp'
import backtest from '../assets/tour/backtest.webp'
import './DashboardTour.css'

const panels = [
  {
    title: 'Price history', icon: Activity, image: chart,
    caption: 'See what drove the technical signal.',
    alt: 'One year of Reliance prices alongside a HOLD signal, high risk rating and four technical observations.',
  },
  {
    title: 'Indicators', icon: SlidersHorizontal, image: indicators,
    caption: 'Check RSI, MACD and moving averages.',
    alt: 'Six indicator cards showing an oversold RSI, bearish MACD and price below both moving averages.',
  },
  {
    title: 'Forecast', icon: ChartNoAxesCombined, image: forecast,
    caption: 'Review estimates for seven sessions.',
    alt: 'Seven price estimates plotted from the December 21 close, with percentage changes and average historical errors.',
  },
  {
    title: 'News sentiment', icon: Newspaper, image: news,
    caption: 'See how FinBERT scored each headline.',
    alt: 'Coverage of Reliance across 15 headlines, with 20% positive, 73% neutral and 7% negative sentiment.',
  },
  {
    title: 'Backtest', icon: Crosshair, image: backtest,
    caption: 'Compare forecasts with actual prices.',
    alt: 'A backtest of 90 one-session forecasts showing actual prices, forecasts and the previous closing prices.',
  },
]

export default function DashboardTour() {
  const [index, setIndex] = useState(0)
  const [zoomed, setZoomed] = useState(false)
  const viewer = useRef(null)
  const panel = panels[index]

  function step(direction) {
    setZoomed(false)
    setIndex(current => (current + direction + panels.length) % panels.length)
  }

  return (
    <section className="section tour" id="tour" aria-labelledby="tour-title">
      <div className="tour-intro">
        <span className="pill-badge">Dashboard tour</span>
        <h2 id="tour-title">AlphaSignal in action</h2>
      </div>
      <div className="tour-options" role="group" aria-label="Dashboard screenshots">
        {panels.map((item, i) => (
          <button key={item.title} aria-pressed={i === index} onClick={() => setIndex(i)}>
            <item.icon size={19} aria-hidden="true" />
            <span>{item.title}<small>{item.caption}</small></span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        ))}
      </div>
      <button className="tour-preview" onClick={() => viewer.current.showModal()}
        aria-haspopup="dialog" aria-label={`Enlarge ${panel.title} screenshot for Reliance Industries`}>
        <span className="tour-bar">
          <span><strong>RELIANCE.NS</strong> · 22 Dec 2026</span>
          <span className="tour-expand"><Maximize2 size={15} /> Expand</span>
        </span>
        <img src={panel.image} alt={panel.alt} loading="lazy" />
      </button>
      <dialog ref={viewer} className="tour-viewer" aria-labelledby="viewer-title"
        onClose={() => setZoomed(false)}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft') step(-1)
          if (event.key === 'ArrowRight') step(1)
        }}>
        <div className="tour-bar">
          <button onClick={() => step(-1)} aria-label="Previous screenshot"><ChevronLeft /></button>
          <strong id="viewer-title" aria-live="polite">{panel.title}</strong>
          <button onClick={() => step(1)} aria-label="Next screenshot"><ChevronRight /></button>
          <button onClick={() => setZoomed(!zoomed)} aria-label={zoomed ? 'Zoom out' : 'Zoom in'}>
            {zoomed ? <ZoomOut /> : <ZoomIn />}
          </button>
          <button onClick={() => viewer.current.close()} aria-label="Close screenshot"><X /></button>
        </div>
        <div key={panel.title} className="tour-scroll">
          <button className={zoomed ? 'zoomed' : ''} onClick={() => setZoomed(!zoomed)}
            aria-label={panel.alt} aria-pressed={zoomed}>
            <img src={panel.image} alt={panel.alt} loading="lazy" />
          </button>
        </div>
      </dialog>
    </section>
  )
}
