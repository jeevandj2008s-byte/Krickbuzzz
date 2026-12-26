import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Smooth cursor-tracking ambient highlight (zero React re-renders, 0% idle CPU)
function attachCursorFade() {
  if (typeof window === 'undefined') return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduce) return

  const root = document.documentElement
  let tx = window.innerWidth * 0.5
  let ty = window.innerHeight * 0.14
  let x = tx
  let y = ty
  let raf = 0

  const step = () => {
    const dx = tx - x
    const dy = ty - y
    x += dx * 0.08
    y += dy * 0.08
    root.style.setProperty('--mx', `${x.toFixed(1)}px`)
    root.style.setProperty('--my', `${y.toFixed(1)}px`)
    if (Math.abs(dx) > 0.35 || Math.abs(dy) > 0.35) {
      raf = window.requestAnimationFrame(step)
    } else {
      raf = 0
    }
  }

  const schedule = () => {
    if (!raf) raf = window.requestAnimationFrame(step)
  }

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return
      tx = e.clientX
      ty = e.clientY
      schedule()
    },
    { passive: true },
  )

  window.addEventListener('pointerleave', () => {
    tx = window.innerWidth * 0.5
    ty = window.innerHeight * 0.14
    schedule()
  })
}

attachCursorFade()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
