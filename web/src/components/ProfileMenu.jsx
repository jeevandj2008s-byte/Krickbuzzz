import { useEffect, useRef, useState } from 'react'
import TeamBadge from './TeamBadge'

function getInitials(name) {
  if (!name) return ''
  const parts = String(name).trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function ProfileMenu({
  user,
  customName,
  customAvatar,
  favoriteTeam,
  onOpenProfile,
  onLogout,
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!open) return
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    function handleKey(e) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  // Never surface internal "Demo Fan" / demo email copy anywhere in the UI.
  const isGuestAccount =
    user?.email === 'demo@krikbuzz.com' ||
    String(user?.name || '').trim().toLowerCase() === 'demo fan'

  const avatarSrc = customAvatar || user?.avatar_url || ''
  const resolvedName = customName?.trim() || (isGuestAccount ? '' : user?.name || '')
  const resolvedEmail = isGuestAccount ? '' : user?.email || ''
  const initials = getInitials(resolvedName)

  const renderAvatar = (sizeCls, iconSize) => {
    if (avatarSrc) {
      return (
        <img
          src={avatarSrc}
          alt={resolvedName || 'Profile picture'}
          className={`${sizeCls} rounded-full object-cover ring-1 ring-white/20 shrink-0`}
        />
      )
    }
    if (initials) {
      return (
        <span className={`${sizeCls} rounded-full bg-[#1250c4] text-white text-[11px] font-bold flex items-center justify-center shrink-0`}>
          {initials}
        </span>
      )
    }
    return (
      <span className={`${sizeCls} rounded-full bg-white/10 text-white flex items-center justify-center shrink-0`}>
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5 19.5c0-3.5 3.1-6.5 7-6.5s7 3 7 6.5" />
        </svg>
      </span>
    )
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open profile menu"
        title={resolvedName || 'Profile'}
        className="glass-bar flex items-center gap-1.5 rounded-full p-0.5 cursor-pointer"
      >
        {renderAvatar('w-7 h-7', 14)}
      </button>

      {open && (
        <div
          role="menu"
          className="glass-surface animate-goo-pop absolute right-0 mt-2.5 w-60 rounded-2xl p-3 z-50"
        >
          <div className="flex items-center gap-3 pb-3">
            {renderAvatar('w-10 h-10', 18)}
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">
                {resolvedName || 'Profile'}
              </div>
              {resolvedEmail && (
                <div className="text-xs text-[#aaaaaa] truncate">{resolvedEmail}</div>
              )}
              {favoriteTeam && (
                <div className="inline-flex items-center gap-1.5 mt-1 text-[10px] font-semibold text-[#689df6]">
                  <TeamBadge team={favoriteTeam} size={13} />
                  <span>{favoriteTeam}</span>
                </div>
              )}
              {user?.role === 'admin' && (
                <span className="inline-block ml-1.5 mt-1 font-mono-label text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#1250c4]/15 text-[#689df6]">
                  ADMIN
                </span>
              )}
            </div>
          </div>

          <div className="border-t border-white/10 pt-2 space-y-1">
            {onOpenProfile && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  onOpenProfile()
                }}
                className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-white hover:bg-white/10 transition cursor-pointer"
              >
                Edit profile &amp; photo
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                onLogout()
              }}
              className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-[#f2a2b0] hover:bg-red-950/50 transition cursor-pointer"
            >
              Log out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
