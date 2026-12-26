import { useEffect, useRef, useState } from 'react'

export default function NotificationsMenu({ items, unreadCount, onMarkRead, onOpenSettings }) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!open) return
    function onOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false)
    }
    function onKey(e) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function handleToggle() {
    const next = !open
    setOpen(next)
    if (next && unreadCount > 0) onMarkRead?.()
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Open notifications"
        aria-expanded={open}
        className="glass-bar relative grid size-8 place-items-center rounded-full text-[#d4d4d8] hover:text-white cursor-pointer"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 size-1.5 rounded-full bg-[#1250c4] ring-2 ring-[#050507]" />
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="glass-surface animate-goo-pop absolute right-0 mt-2.5 w-80 max-w-[calc(100vw-2rem)] rounded-2xl p-3 z-50"
        >
          <div className="flex items-center justify-between px-1 pb-2 border-b border-[#23232a]">
            <span className="text-sm font-bold text-white">Live Alerts</span>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onOpenSettings?.()
              }}
              className="text-[11px] font-semibold text-[#689df6] hover:underline cursor-pointer"
            >
              Alert settings
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-[#23232a] mt-1">
            {items.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#aaaaaa]">
                No alerts yet. Tap the bell on any upcoming match to follow it.
              </div>
            ) : (
              items.slice(0, 8).map((n) => (
                <div key={n.id} className="py-2.5 px-1 flex gap-2.5 items-start">
                  <span
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${
                      n.kind === 'wicket'
                        ? 'bg-[#e86a82]'
                        : n.kind === 'upcoming'
                          ? 'bg-[#f4c542]'
                          : 'bg-[#1250c4]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white leading-snug">
                      {n.title}
                    </div>
                    <div className="text-[11px] text-[#aaaaaa] leading-snug mt-0.5">
                      {n.detail}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
