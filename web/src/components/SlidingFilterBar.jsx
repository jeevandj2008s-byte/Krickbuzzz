import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/**
 * Smooth GPU-composited sliding royal-blue glass capsule bar.
 * Moves a single active capsule via translate3d() + width across any
 * filter pills, nav tabs, or match sections.
 */
export default function SlidingFilterBar({
  items,
  value,
  onChange,
  ariaLabel = 'Filter options',
  compact = false,
}) {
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
        {/* Single dragging royal-blue glass capsule */}
        <span
          aria-hidden="true"
          className="pill-sliding-thumb"
          style={{
            opacity: thumb.ready ? 1 : 0,
            width: `${thumb.width}px`,
            transform: `translate3d(${thumb.left}px, 0, 0)`,
            transition: thumb.animate
              ? 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1), width 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease'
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
              className={`relative z-10 inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap cursor-pointer transition-colors duration-200 ${
                compact ? 'px-2.5 py-1 text-[11.5px]' : 'px-3.5 py-1.5 text-xs'
              } ${active ? 'text-white' : 'text-[#aaaaaa] hover:text-white'}`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
