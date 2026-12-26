import { useEffect, useState } from 'react'
import { apiFetch } from '../api'
import DataPixelArc from './DataPixelArc'
import PasswordReveal from './PasswordReveal'
import TeamBadge from './TeamBadge'

export default function AuthScreen({ onAuthenticated, onBackToScores, oauthError, livePreview }) {
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(oauthError || '')
  const [authConfig, setAuthConfig] = useState({ google_oauth_enabled: false, supabase_url: '' })

  useEffect(() => {
    if (oauthError) setError(oauthError)
  }, [oauthError])

  useEffect(() => {
    apiFetch('/api/auth/config')
      .then((cfg) => setAuthConfig(cfg))
      .catch(() => {})
  }, [])

  const [fetchedPreview, setFetchedPreview] = useState(null)
  useEffect(() => {
    if (livePreview) return
    apiFetch('/api/matches')
      .then((res) => {
        const first = res?.matches?.[0]?.scoreboard
        if (first) setFetchedPreview(first)
      })
      .catch(() => {})
  }, [livePreview])
  const preview = livePreview || fetchedPreview

  async function handleDemoLogin() {
    setError('')
    setLoading(true)
    try {
      const data = await apiFetch('/api/auth/demo', { method: 'POST' })
      onAuthenticated(data.token, data.user)
    } catch (err) {
      setError(err.message || 'Demo login failed')
    } finally {
      setLoading(false)
    }
  }

  function handleGoogleLogin() {
    if (!authConfig.google_oauth_enabled || !authConfig.supabase_url) return
    const redirectTo = encodeURIComponent(window.location.origin)
    window.location.href = `${authConfig.supabase_url}/auth/v1/authorize?provider=google&redirect_to=${redirectTo}`
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login'
      const body = mode === 'signup' ? { email, password, name } : { email, password }
      const data = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      })
      onAuthenticated(data.token, data.user)
    } catch (err) {
      setError(err.message || 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative min-h-screen flex flex-col overflow-hidden app-fade-bg">
      {/* Data Pixel Arc WebGL Background — ONLY on the pre-login screen */}
      <div className="fixed inset-0 z-0" aria-hidden="true">
        <DataPixelArc
          background="#050507"
          baseColor="#003a7a"
          accentColor="#007aff"
          highlight="#ffffff"
          density={89}
          dotSize={69}
          speed={100}
          hover={46}
          style={{ minWidth: 0, minHeight: 0, width: '100%', height: '100%' }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#1d1e24]/55 via-[#0b0b0e]/40 to-[#030305]/70" />
      </div>

      {/* Glass Top Navbar */}
      <header className="glass-header relative z-10 h-14 px-4 sm:px-8 flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToScores || (() => {})}
          className="flex items-center gap-2 cursor-pointer"
          title="Back to Live Scores"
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
          <span className="font-mono-label text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#007aff] text-white">
            LIVE
          </span>
        </button>
        <div className="flex items-center gap-2">
          {onBackToScores && (
            <button
              type="button"
              onClick={onBackToScores}
              className="glass-bar text-xs font-semibold px-3 py-1.5 rounded-full text-white cursor-pointer"
            >
              &larr; Live Scores
            </button>
          )}
        </div>
      </header>

      {/* Split Hero + Auth Card — shifted upward for cleaner visual balance */}
      <main className="view-enter relative z-10 flex-1 flex items-start justify-center px-4 sm:px-8 pt-6 sm:pt-12 pb-10">
        <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-[1.08fr_1fr] lg:grid-cols-[1fr_440px] gap-5 items-stretch">
          {/* Left Glass Promo Card */}
          <div className="glass-surface rounded-[18px] text-white px-7 py-7 sm:px-8 sm:py-8 flex flex-col justify-between gap-6">
            <div>
              <div className="font-mono-label text-[10px] font-semibold uppercase tracking-[0.16em] text-[#4da3ff] mb-2.5">
                KRIKBUZZ LIVE
              </div>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.06] mb-3">
                Stay in the game.
              </h1>
              <p className="text-sm sm:text-[15px] text-[#aaaaaa] max-w-md leading-relaxed">
                Follow the live score, make your over predictions, ask grounded match stats, and talk cricket with other fans.
              </p>
            </div>

            {/* Compact feature highlights filling the middle cleanly */}
            <div className="grid gap-2.5">
              {[
                {
                  title: 'Live ball-by-ball commentary',
                  desc: 'Instant over trackers, run rate, and chase equation updated in real time.',
                  icon: (
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
                      <path d="M16.24 7.76a6 6 0 0 1 0 8.49" />
                      <path d="M7.76 16.24a6 6 0 0 1 0-8.49" />
                    </svg>
                  ),
                },
                {
                  title: 'Over predictions & leaderboard',
                  desc: 'Lock your run-range call before the next over and climb the live rankings.',
                  icon: (
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 17l6-6 4 4 8-8" />
                      <path d="M17 7h4v4" />
                    </svg>
                  ),
                },
                {
                  title: 'Match Q&A, news & fan alerts',
                  desc: 'Ask stats directly from the game, read match stories, and customize notifications.',
                  icon: (
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>
                  ),
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="glass-bar rounded-xl px-3.5 py-2.5 flex items-start gap-3"
                >
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-[#007aff]/15 text-[#4da3ff]">
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-white leading-snug">
                      {item.title}
                    </div>
                    <div className="text-[11.5px] text-[#aaaaaa] leading-snug mt-0.5">
                      {item.desc}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="glass-bar hidden sm:flex items-center justify-between gap-3 rounded-2xl px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex items-center -space-x-1.5 shrink-0">
                  <TeamBadge team={preview?.team_a || 'India'} size={24} />
                  <TeamBadge team={preview?.team_b || 'Australia'} size={24} />
                </div>
                <div className="min-w-0">
                  <div className="font-mono-label text-[9.5px] font-semibold uppercase tracking-wider text-[#4da3ff] truncate">
                    LIVE &nbsp;/&nbsp; {preview ? `${preview.team_a} VS ${preview.team_b}` : 'INDIA VS AUSTRALIA'}
                  </div>
                  <div className="text-xs font-bold text-white tabular-nums truncate">
                    {preview
                      ? `${preview.batting_team} ${preview.runs}/${preview.wickets} · ${preview.overs} ov`
                      : 'Match centre ready'}
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 font-mono-label text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#007aff] text-white shrink-0">
                <span className="size-1.5 rounded-full bg-white" />
                ON AIR
              </span>
            </div>
          </div>

          {/* Right Glass Auth Card */}
          <div className="glass-surface rounded-[18px] p-6 sm:p-7 flex flex-col justify-center">
            <img
              src="/logo.png"
              alt="Krikbuzz Live"
              width="40"
              height="40"
              className="w-10 h-10 rounded-[10px] object-cover ring-1 ring-black/10 dark:ring-white/10 mb-4"
            />
            <h2 className="text-2xl font-bold tracking-tight text-[#ffffff] dark:text-white">
              {mode === 'login' ? 'Welcome back' : 'Create account'}
            </h2>
            <p className="text-sm text-[#aaaaaa] dark:text-[#aaaaaa] mt-1 mb-6">
              {mode === 'login'
                ? 'Sign in to Krikbuzz Live.'
                : 'Join the live fan room in seconds.'}
            </p>

            {error && (
              <div
                key={error}
                role="alert"
                className="animate-error-shake mb-4 rounded-xl bg-[#f8e7ea] dark:bg-red-950/60 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs font-medium text-[#883b49] dark:text-red-300"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-semibold text-[#ffffff] dark:text-[#ffffff] mb-1.5">
                    Display name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-xl border border-[#23232a] dark:border-[#2f2f38] bg-[#15151a] dark:bg-[#15151a] px-3.5 py-2.5 text-sm text-[#ffffff] dark:text-white placeholder:text-[#aaaaaa]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold text-[#ffffff] dark:text-[#ffffff] mb-1.5">
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#23232a] dark:border-[#2f2f38] bg-[#15151a] dark:bg-[#15151a] px-3.5 py-2.5 text-sm text-[#ffffff] dark:text-white placeholder:text-[#aaaaaa]"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-semibold text-[#ffffff] dark:text-[#ffffff] mb-1.5">
                  Password
                </label>
                <PasswordReveal
                  id="auth-password"
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? '8 to 72 characters' : 'Enter your password'}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="submit"
                  disabled={loading}
                  className="glass-btn-primary w-full rounded-xl disabled:opacity-60 text-white font-semibold py-2.5 text-sm cursor-pointer"
                >
                  {loading ? 'Please wait...' : mode === 'signup' ? 'Create account' : 'Sign in'}
                </button>
                <button
                  type="button"
                  onClick={handleDemoLogin}
                  disabled={loading}
                  className="glass-bar w-full rounded-xl disabled:opacity-60 text-white font-semibold py-2.5 text-sm cursor-pointer"
                >
                  Guest account
                </button>
              </div>
              <p className="text-[11px] text-[#aaaaaa] dark:text-[#aaaaaa] leading-relaxed">
                No account yet? Use <strong className="text-[#ffffff] dark:text-white">Guest account</strong> to explore live scores, chat, and make over predictions instantly — no password needed.
              </p>
            </form>

            {authConfig.google_oauth_enabled && (
              <div className="mt-4">
                <div className="relative flex items-center justify-center mb-3">
                  <div className="w-full border-t border-[#23232a] dark:border-[#23232a]" />
                  <span className="bg-white dark:bg-[#0f0f13] px-2.5 text-xs text-[#aaaaaa] dark:text-[#aaaaaa] absolute">
                    or
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className="w-full flex items-center justify-center gap-2.5 rounded-xl border border-[#23232a] dark:border-[#2f2f38] bg-[#15151a] dark:bg-[#15151a] hover:bg-[#0d223d] dark:hover:bg-[#15151a] py-2.5 text-sm font-semibold text-[#ffffff] dark:text-white transition cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
                  </svg>
                  Continue with Google
                </button>
              </div>
            )}

            <div className="mt-6 pt-5 border-t border-[#23232a] dark:border-[#23232a] text-center text-xs text-[#aaaaaa] dark:text-[#aaaaaa]">
              {mode === 'login' ? (
                <>
                  New to Krikbuzz Live?{' '}
                  <button
                    type="button"
                    onClick={() => { setMode('signup'); setError('') }}
                    className="font-bold text-[#4da3ff] dark:text-[#4da3ff] hover:underline cursor-pointer"
                  >
                    Sign up
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => { setMode('login'); setError('') }}
                    className="font-bold text-[#4da3ff] dark:text-[#4da3ff] hover:underline cursor-pointer"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
