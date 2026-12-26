import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Global delegated pointerdown ripple for every enabled button (beui.dev Button press feedback)
function attachGlobalButtonRipple() {
  if (typeof window === 'undefined') return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduce) return

  document.addEventListener(
    'pointerdown',
    (event) => {
      const btn = event.target?.closest?.('button')
      if (!btn || btn.disabled || btn.getAttribute('aria-disabled') === 'true') return
      // Skip sliding filter tabs and buttons opted out so transitions never hitch
      if (btn.dataset.noRipple === 'true' || btn.getAttribute('role') === 'tab') return
      const cs = window.getComputedStyle(btn)
      const isStatic = cs.position === 'static'
      const hadOverflowHidden = cs.overflow === 'hidden'
      // Never toggle layout/overflow on buttons that don't opt into clipping when inside tracks
      if (btn.closest('[role="tablist"]')) return
      if (isStatic) btn.style.position = 'relative'
      if (!hadOverflowHidden) btn.style.overflow = 'hidden'

      const rect = btn.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const size = Math.max(rect.width, rect.height) * 2
      const wave = document.createElement('span')
      wave.className = 'btn-ripple-wave'
      wave.style.left = `${event.clientX - rect.left}px`
      wave.style.top = `${event.clientY - rect.top}px`
      wave.style.width = `${size}px`
      wave.style.height = `${size}px`
      btn.appendChild(wave)

      window.setTimeout(() => {
        wave.remove()
        if (!hadOverflowHidden && !btn.querySelector('.btn-ripple-wave')) {
          btn.style.overflow = ''
        }
      }, 600)
    },
    { passive: true },
  )
}

attachGlobalButtonRipple()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
