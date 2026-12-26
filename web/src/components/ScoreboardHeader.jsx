import { useEffect, useRef, useState } from 'react'
import ProfileMenu from './ProfileMenu'
import OdometerScore from './OdometerScore'
import TeamBadge from './TeamBadge'
import NotificationsMenu from './NotificationsMenu'

function GuestProfileButton({ onOpenLogin, onOpenProfile }) {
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

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open account menu"
        title="Sign in or edit profile"
        className="glass-bar grid size-8 place-items-center rounded-full text-[#d4d4d8] hover:text-white cursor-pointer"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5 19.5c0-3.5 3.1-6.5 7-6.5s7 3 7 6.5" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="glass-surface animate-goo-pop absolute right-0 mt-2.5 w-60 rounded-2xl p-3 z-50"
        >
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-[#23232a]">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#15151a] text-[#4da3ff]">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="8.5" r="3.5" />
                <path d="M5 19.5c0-3.5 3.1-6.5 7-6.5s7 3 7 6.5" />
              </svg>
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white leading-tight">Not signed in</div>
              <div className="text-[11px] text-[#aaaaaa]">Sign in or use Guest account</div>
            </div>
          </div>

          <div className="pt-2 space-y-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                onOpenLogin?.()
              }}
              className="w-full text-left px-3 py-2 rounded-lg text-sm font-bold bg-[#007aff] hover:bg-[#0062cc] text-white transition cursor-pointer"
            >
              Sign in / Guest account
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                onOpenProfile?.()
              }}
              className="w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-[#ffffff] hover:bg-[#15151a] hover:text-white transition cursor-pointer"
            >
              Profile &amp; alerts
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export function TopNavbar({
  connStatus,
  activeView = 'home',
  onHome,
  onLive,
  onOpenNews,
  onOpenLogin,
  onOpenProfile,
  onLogout,
  user,
  customName,
  customAvatar,
  favoriteTeam,
  notifications = [],
  unreadCount = 0,
  onMarkNotificationsRead,
}) {
  const connPill =
    connStatus === 'connected'
      ? { label: 'MATCH LIVE', dot: 'bg-[#007aff]', cls: 'bg-[#007aff]/15 text-[#4da3ff]' }
      : connStatus === 'offline'
        ? { label: 'OFFLINE', dot: 'bg-[#883b49]', cls: 'bg-[#f8e7ea] text-[#883b49]' }
        : { label: 'SYNCING', dot: 'bg-[#745d29]', cls: 'bg-[#faf2dd] text-[#745d29]' }

  return (
    <header className="glass-header sticky top-0 z-30 h-14">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onHome}
          className="flex items-center gap-2 cursor-pointer shrink-0"
          title="Krikbuzz Live Home"
        >
          <img
            src="/logo.png"
            alt="Krikbuzz Live logo"
            width="30"
            height="30"
            className="w-[30px] h-[30px] rounded-[8px] object-cover ring-1 ring-white/15 shrink-0"
          />
          <span className="text-[17px] font-extrabold tracking-tight text-white">
            Krikbuzz
          </span>
          <span className="font-mono-label text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#007aff] text-white">
            LIVE
          </span>
        </button>

        {/* Mobile live status pill */}
        <span className={`sm:hidden inline-flex items-center gap-1.5 font-mono-label text-[9px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full ${connPill.cls}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${connPill.dot}`} />
          {connPill.label}
        </span>

        {/* Compact Glass Pill Navigation */}
        <nav className="hidden sm:flex items-center gap-1.5" aria-label="Main navigation">
          <div className="glass-bar rounded-full p-1 flex items-center gap-0.5">
            <button
              type="button"
              data-no-ripple="true"
              onClick={onHome}
              className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full cursor-pointer ${
                activeView === 'home'
                  ? 'glass-bar-active text-white'
                  : 'text-[#aaaaaa] hover:text-white'
              }`}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m3 10 9-7 9 7" />
                <path d="M5 10v10a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V10" />
              </svg>
              Home
            </button>

            <button
              type="button"
              data-no-ripple="true"
              onClick={onLive}
              className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full cursor-pointer ${
                activeView === 'live'
                  ? 'glass-bar-active text-white'
                  : 'text-[#aaaaaa] hover:text-white'
              }`}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
                <path d="M16.24 7.76a6 6 0 0 1 0 8.49" />
                <path d="M7.76 16.24a6 6 0 0 1 0-8.49" />
              </svg>
              Live
            </button>

            <button
              type="button"
              data-no-ripple="true"
              onClick={onOpenNews}
              className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1 rounded-full cursor-pointer ${
                activeView === 'news'
                  ? 'glass-bar-active text-white'
                  : 'text-[#aaaaaa] hover:text-white'
              }`}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
                <path d="M10 6h8" />
                <path d="M10 10h8" />
              </svg>
              News
            </button>
          </div>

          <div className="ml-1 flex items-center gap-1.5">
            <NotificationsMenu
              items={notifications}
              unreadCount={unreadCount}
              onMarkRead={onMarkNotificationsRead}
              onOpenSettings={onOpenProfile}
            />

            {user ? (
              <ProfileMenu
                user={user}
                customName={customName}
                customAvatar={customAvatar}
                favoriteTeam={favoriteTeam}
                onOpenProfile={onOpenProfile}
                onLogout={onLogout}
              />
            ) : (
              <GuestProfileButton
                onOpenLogin={onOpenLogin}
                onOpenProfile={onOpenProfile}
              />
            )}
          </div>
        </nav>

        {/* Mobile Actions right slot: Bell + Profile icon */}
        <div className="sm:hidden flex items-center gap-1.5 shrink-0">
          <NotificationsMenu
            items={notifications}
            unreadCount={unreadCount}
            onMarkRead={onMarkNotificationsRead}
            onOpenSettings={onOpenProfile}
          />
          {user ? (
            <ProfileMenu
              user={user}
              customName={customName}
              customAvatar={customAvatar}
              favoriteTeam={favoriteTeam}
              onOpenProfile={onOpenProfile}
              onLogout={onLogout}
            />
          ) : (
            <GuestProfileButton
              onOpenLogin={onOpenLogin}
              onOpenProfile={onOpenProfile}
            />
          )}
        </div>
      </div>
    </header>
  )
}

export function MobileBottomNav({ activeView, onHome, onLive, onOpenNews, onOpenProfile, onOpenLogin, user }) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="glass-header sm:hidden fixed bottom-0 inset-x-0 z-30 h-15 border-t border-white/10 border-b-0 px-3 flex items-center justify-around gap-1"
    >
      <button
        type="button"
        onClick={onHome}
        className={`flex-1 py-1.5 rounded-lg flex flex-col items-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
          activeView === 'home' ? 'text-[#4da3ff]' : 'text-[#aaaaaa]'
        }`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m3 10 9-7 9 7" />
          <path d="M5 10v10a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V10" />
        </svg>
        Home
      </button>

      <button
        type="button"
        onClick={onLive}
        className={`flex-1 py-1.5 rounded-lg flex flex-col items-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
          activeView === 'live' ? 'text-[#4da3ff]' : 'text-[#aaaaaa]'
        }`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
          <path d="M16.24 7.76a6 6 0 0 1 0 8.49" />
          <path d="M7.76 16.24a6 6 0 0 1 0-8.49" />
        </svg>
        Live
      </button>

      <button
        type="button"
        onClick={onOpenNews}
        className={`flex-1 py-1.5 rounded-lg flex flex-col items-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
          activeView === 'news' ? 'text-[#4da3ff]' : 'text-[#aaaaaa]'
        }`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
          <path d="M10 6h8" />
          <path d="M10 10h8" />
        </svg>
        News
      </button>

      <button
        type="button"
        onClick={() => (user ? onOpenProfile?.() : onOpenLogin?.())}
        className="flex-1 py-1.5 rounded-lg flex flex-col items-center gap-0.5 text-[10px] font-semibold text-[#aaaaaa] cursor-pointer"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5 19.5c0-3.5 3.1-6.5 7-6.5s7 3 7 6.5" />
        </svg>
        {user ? 'Profile' : 'Sign in'}
      </button>
    </nav>
  )
}

export default function ScoreboardHeader({
  scoreboard,
  isAdmin,
  simStatus,
  onSimAction,
  compact = false,
}) {
  const sb = scoreboard
  if (!sb) {
    // #30 Skeleton matching exact scoreboard banner dimensions (CLS-safe)
    return (
      <div className="rounded-2xl bg-[#0b0b0e] p-5 sm:p-7 min-h-[172px] flex flex-col justify-between gap-4">
        <div className="flex justify-between">
          <div className="h-5 w-16 rounded-full bg-white/15 skeleton-shimmer" />
          <div className="h-4 w-32 rounded bg-white/10 skeleton-shimmer" />
        </div>
        <div className="flex justify-between items-baseline">
          <div className="h-8 w-36 rounded bg-white/15 skeleton-shimmer" />
          <div className="h-12 w-28 rounded bg-white/15 skeleton-shimmer" />
        </div>
        <div className="h-4 w-48 rounded bg-white/10 skeleton-shimmer" />
      </div>
    )
  }

  if (compact) {
    return (
      <div
        aria-live="polite"
        className="rounded-2xl bg-[#0b0b0e] text-white px-5 py-3.5 sm:px-6 sm:py-4 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex items-center -space-x-1.5">
            <TeamBadge team={sb.team_a} size={26} />
            <TeamBadge team={sb.team_b} size={26} />
          </div>
          <div>
            <div className="text-[15px] sm:text-base font-bold tracking-tight">
              {sb.team_a} vs {sb.team_b}
            </div>
            <div className="font-mono-label text-[10px] sm:text-[11px] text-[#4da3ff] uppercase tracking-wider mt-0.5">
              GAME {String(sb.game_no).padStart(2, '0')} /{' '}
              {sb.result
                ? sb.result
                : sb.target != null && sb.required_runs != null
                  ? `${sb.batting_team} NEED ${sb.required_runs} OFF ${sb.balls_remaining} BALLS`
                  : `INNINGS ${sb.current_innings} IN PROGRESS`}
            </div>
          </div>
        </div>
        <div className="flex items-baseline gap-2 tabular-nums">
          <OdometerScore runs={sb.runs} wickets={sb.wickets} className="text-2xl sm:text-[28px] font-extrabold leading-none" />
          <span className="text-xs sm:text-sm text-[#aaaaaa]">{sb.overs} ov</span>
        </div>
      </div>
    )
  }

  return (
    <div
      aria-live="polite"
      className="rounded-2xl bg-[#0b0b0e] text-white p-5 sm:p-7"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-center">
        {/* Left: Team Scores (Figma Frame 1 & 2) */}
        <div className="lg:col-span-8">
          <div className="flex items-center justify-between mb-4">
            <span className="inline-flex items-center gap-1.5 font-mono-label text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#007aff] text-white">
              <span className="w-1.5 h-1.5 rounded-full bg-white" />
              {sb.status === 'completed' ? 'FINAL' : 'LIVE'}
            </span>
            <span className="font-mono-label text-[11px] uppercase tracking-wider text-[#aaaaaa]">
              GAME {String(sb.game_no).padStart(2, '0')} &nbsp;/&nbsp; {sb.overs_per_innings} OVERS
            </span>
          </div>

          {/* Active batting team row */}
          <div className="flex items-center justify-between gap-4 pb-3.5 border-b border-[#2f2f38]">
            <div className="flex items-center gap-3 min-w-0">
              <TeamBadge team={sb.batting_team} size={38} />
              <div className="min-w-0">
                <div className="text-xl sm:text-2xl font-bold tracking-tight truncate">{sb.batting_team}</div>
                <div className="font-mono-label text-[10px] uppercase tracking-wider text-[#aaaaaa] mt-0.5">
                  BATTING · INNINGS {sb.current_innings}
                </div>
              </div>
            </div>
            <div className="text-right tabular-nums flex items-baseline gap-2.5 shrink-0">
              <OdometerScore runs={sb.runs} wickets={sb.wickets} className="text-4xl sm:text-[46px] font-extrabold tracking-tight leading-none" />
              <span className="text-xs sm:text-sm text-[#aaaaaa]">{sb.overs} ov</span>
            </div>
          </div>

          {/* Second row: other innings */}
          <div className="flex items-center justify-between gap-4 pt-3.5 text-[#ffffff]">
            <div className="flex items-center gap-3 min-w-0">
              <TeamBadge team={sb.bowling_team} size={32} />
              <div className="text-base sm:text-lg font-semibold text-white/90 truncate">{sb.bowling_team}</div>
            </div>
            <div className="tabular-nums flex items-baseline gap-2">
              {sb.current_innings === 2 ? (
                <>
                  <span className="text-lg sm:text-xl font-bold text-white">
                    {sb.innings_1.runs}/{sb.innings_1.wickets}
                  </span>
                  <span className="text-xs text-[#aaaaaa]">{sb.innings_1.overs} ov</span>
                </>
              ) : (
                <span className="text-xs text-[#aaaaaa]">Yet to bat</span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Chase Equation Inset Card */}
        <div className="lg:col-span-4 rounded-xl bg-[#15151a] border border-[#2f2f38] p-4 sm:p-5">
          <div className="font-mono-label text-[10px] font-semibold uppercase tracking-[0.12em] text-[#4da3ff] mb-1.5">
            {sb.status === 'completed' ? 'MATCH RESULT' : sb.target != null ? 'CHASE EQUATION' : 'RUN PROJECTION'}
          </div>
          <div className="text-lg sm:text-[21px] font-bold leading-snug tracking-tight mb-4">
            {sb.result
              ? sb.result
              : sb.target != null && sb.required_runs != null
                ? `${sb.required_runs} needed off ${sb.balls_remaining} balls`
                : sb.projected_score != null
                  ? `Projected score ${sb.projected_score}`
                  : 'Waiting for first ball'}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#2f2f38] tabular-nums">
            <div>
              <div className="font-mono-label text-[9px] uppercase text-[#aaaaaa]">CRR</div>
              <div className="text-sm font-bold text-white mt-0.5">{Number(sb.run_rate).toFixed(2)}</div>
            </div>
            <div>
              <div className="font-mono-label text-[9px] uppercase text-[#aaaaaa]">
                {sb.target != null ? 'RRR' : 'OVERS'}
              </div>
              <div className="text-sm font-bold text-white mt-0.5">
                {sb.target != null ? Number(sb.required_rate || 0).toFixed(2) : sb.overs}
              </div>
            </div>
            <div>
              <div className="font-mono-label text-[9px] uppercase text-[#aaaaaa]">
                {sb.target != null ? 'TARGET' : 'PROJ'}
              </div>
              <div className="text-sm font-bold text-white mt-0.5">
                {sb.target != null ? sb.target : (sb.projected_score ?? '—')}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Admin Simulator Bar */}
      {isAdmin && (
        <div className="mt-5 pt-4 border-t border-[#2f2f38] flex flex-wrap items-center gap-2 text-xs">
          <span className="font-mono-label text-[10px] uppercase tracking-wider text-[#4da3ff] font-semibold">
            ADMIN
          </span>
          <button
            type="button"
            onClick={() => onSimAction(simStatus?.running ? 'stop' : 'start')}
            className="px-3 py-1.5 rounded-lg bg-[#007aff] text-white font-bold hover:bg-[#007aff] cursor-pointer"
          >
            {simStatus?.running ? 'Pause Sim' : 'Start Sim'}
          </button>
          <button
            type="button"
            onClick={() => onSimAction('step')}
            className="px-2.5 py-1.5 rounded-lg bg-[#15151a] border border-[#2f2f38] hover:bg-[#1f1f26] text-white cursor-pointer"
          >
            +1 Ball
          </button>
          <button
            type="button"
            onClick={() => onSimAction('reset')}
            className="px-2.5 py-1.5 rounded-lg bg-[#15151a] border border-[#2f2f38] hover:bg-[#1f1f26] text-white cursor-pointer"
          >
            New Game
          </button>
          <label className="flex items-center gap-1.5 ml-auto text-[#aaaaaa]">
            <span>Speed</span>
            <input
              type="range"
              min="0.5"
              max="3.0"
              step="0.5"
              value={simStatus?.interval_seconds || 3}
              onChange={(e) => onSimAction('speed', Number(e.target.value))}
              className="w-20 accent-[#007aff]"
            />
            <span className="tabular-nums w-7 text-white">{simStatus?.interval_seconds || 3}s</span>
          </label>
        </div>
      )}
    </div>
  )
}
