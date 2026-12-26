import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/**
 * Smooth GPU-composited sliding glass filter bar.
 * Moves a single #007AFF active capsule via translate3d() + width instead of
 * snapping background/border styles across buttons on click.
 */
export default function SlidingFilterBar({ items, value, onChange, ariaLabel = 'Filter options' }) {
  const trackRef = useRef(null)
  const btnRefs = useRef({})
  const hasMountedRef = useRef(false)
  const [thumb, setThumb] = useState({ left: 0, width: 0, ready: false, animate: false })

  const measure = useCallback(
    (animate) => {
      const btn = btnRefs.current[value]
      if (!btn) return
      setThumb({
        left: btn.offsetLeft,
        width: btn.offsetWidth,
        ready: true,
        animate,
      })
    },
    [value],
  )

  useLayoutEffect(() => {
    measure(hasMountedRef.current)
    hasMountedRef.current = true
  }, [measure, items])

  useEffect(() => {
    const onResize = () => measure(false)
    window.addEventListener('resize', onResize)
    // Also re-measure once webfonts settle so width is pixel-exact
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => measure(false)).catch(() => {})
    }
    return () => window.removeEventListener('resize', onResize)
  }, [measure])

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="relative overflow-x-auto max-w-full no-scrollbar"
    >
      <div
        ref={trackRef}
        className="glass-bar relative inline-flex items-center gap-0.5 rounded-full p-1 min-w-max"
      >
        {/* Single sliding #007AFF glass capsule */}
        <span
          aria-hidden="true"
          className="pill-sliding-thumb"
          style={{
            opacity: thumb.ready ? 1 : 0,
            width: `${thumb.width}px`,
            transform: `translate3d(${thumb.left}px, 0, 0)`,
            transition: thumb.animate
              ? 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1), width 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease'
              : 'none',
          }}
        />

        {items.map((item) => {
          const active = value === item.id
          return (
            <button
              key={item.id}
              ref={(el) => {
                btnRefs.current[item.id] = el
              }}
              type="button"
              role="tab"
              aria-selected={active}
              data-no-ripple="true"
              onClick={() => onChange(item.id)}
              className={`relative z-10 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors duration-200 ${
                active ? 'text-white' : 'text-[#aaaaaa] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
