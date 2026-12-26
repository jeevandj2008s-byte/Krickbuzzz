import { useCallback, useEffect, useRef, useState } from 'react'
import {
  apiFetch,
  getStoredToken,
  loadOfflineScoreboard,
  saveOfflineScoreboard,
  setStoredToken,
} from './api'
import AuthScreen from './components/AuthScreen'
import ScoreboardHeader, { MobileBottomNav, TopNavbar } from './components/ScoreboardHeader'
import FeedTab from './components/FeedTab'
import ScorecardTab from './components/ScorecardTab'
import PredictTab from './components/PredictTab'
import LeaderboardTab from './components/LeaderboardTab'
import ChatTab from './components/ChatTab'
import AskTab from './components/AskTab'
import OversHeatmap from './components/OversHeatmap'
import LiveMatchesPanel from './components/LiveMatchesPanel'
import MetricsModal from './components/MetricsModal'
import TeamBadge from './components/TeamBadge'
import NewsSection from './components/NewsSection'
import SlidingFilterBar from './components/SlidingFilterBar'
import ProfileDrawer, { loadProfilePrefs } from './components/ProfileDrawer'
import DataPixelArc from './components/DataPixelArc'
import {
  NEWS_STORIES,
  SERIES_FILTERS,
  UPCOMING_FIXTURES,
  getMatchMeta,
} from './data/matchExtras'

const TABS = [
  { id: 'feed', label: 'Live feed', title: 'Live Scores', subtitle: 'Follow the score, the chase and every delivery.' },
  { id: 'scorecard', label: 'Scorecard', title: 'Match details', subtitle: "Innings totals, the chase and who's on the field." },
  { id: 'predict', label: 'Predict', title: 'Predictions', subtitle: "Pick an over's run range and track your result." },
  { id: 'leaderboard', label: 'Leaderboard', title: 'Leaderboard', subtitle: 'Ranked fans by prediction points for the current game.' },
  { id: 'chat', label: 'Chat', title: 'Match chat', subtitle: 'Talk through every ball with other fans.' },
  { id: 'ask', label: 'Ask', title: 'Ask the match', subtitle: 'Grounded answers computed directly from live match SQL.' },
]

export default function App() {
  const [user, setUser] = useState(null)
  const [authChecking, setAuthChecking] = useState(true)
  const [showLogin, setShowLogin] = useState(false)
  const [oauthError, setOauthError] = useState('')

  const [matches, setMatches] = useState([])
  const [selectedMatchId, setSelectedMatchId] = useState(null)
  const [loadingMatches, setLoadingMatches] = useState(false)
  const [matchesError, setMatchesError] = useState('')

  const [activeTab, setActiveTab] = useState('feed')
  const [balls, setBalls] = useState([])
  const [scoreboard, setScoreboard] = useState(null)
  const [simStatus, setSimStatus] = useState(null)
  const [leaderboard, setLeaderboard] = useState([])
  const [chatMessages, setChatMessages] = useState([])
  const [summaries, setSummaries] = useState([])

  const [connStatus, setConnStatus] = useState('reconnecting')
  const [offlineSavedAt, setOfflineSavedAt] = useState(null)
  const [replayNotice, setReplayNotice] = useState('')
  const [metricsOpen, setMetricsOpen] = useState(false)
  const [viewMode, setViewMode] = useState('scores') // 'scores' | 'news'
  const [seriesFilter, setSeriesFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [profileOpen, setProfileOpen] = useState(false)
  const [profilePrefs, setProfilePrefs] = useState(() => loadProfilePrefs())
  const [watchlist, setWatchlist] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('krikbuzz_watchlist') || '[]')
    } catch {
      return []
    }
  })
  const [notifications, setNotifications] = useState(() => [
    {
      id: 'init-news',
      kind: 'news',
      title: NEWS_STORIES[0].title,
      detail: `${NEWS_STORIES[0].tag} · ${NEWS_STORIES[0].timeAgo}`,
    },
    {
      id: 'init-delayed',
      kind: 'upcoming',
      title: 'India vs West Indies delayed',
      detail: 'Wet outfield — toss delayed 25 mins at Eden Gardens, Kolkata',
    },
  ])
  const [unreadCount, setUnreadCount] = useState(2)
  const profilePrefsRef = useRef(profilePrefs)
  profilePrefsRef.current = profilePrefs

  function handleSavePrefs(nextPrefs) {
    setProfilePrefs(nextPrefs)
    try {
      localStorage.setItem('krikbuzz_profile_prefs', JSON.stringify(nextPrefs))
    } catch {
      // ignore
    }
  }

  function toggleWatchlist(fixture) {
    setWatchlist((prev) => {
      const exists = prev.includes(fixture.id)
      const next = exists ? prev.filter((id) => id !== fixture.id) : [...prev, fixture.id]
      try {
        localStorage.setItem('krikbuzz_watchlist', JSON.stringify(next))
      } catch {
        // ignore
      }
      if (!exists && profilePrefsRef.current?.notifyStarts) {
        setNotifications((n) => [
          {
            id: `watch-${fixture.id}-${Date.now()}`,
            kind: 'upcoming',
            title: `Reminder set: ${fixture.team_a} vs ${fixture.team_b}`,
            detail: `${fixture.dateLabel} · ${fixture.timeLabel} · ${fixture.venue}`,
          },
          ...n,
        ])
        setUnreadCount((c) => c + 1)
      }
      return next
    })
  }

  const wsRef = useRef(null)
  const lastSeqRef = useRef(0)
  const gameNoRef = useRef(1)
  const reconnectTimerRef = useRef(null)
  const reconnectAttemptRef = useRef(0)
  const manualDropRef = useRef(false)

  // Check Supabase OAuth redirect hash OR existing JWT on load
  useEffect(() => {
    async function restoreAuth() {
      const hash = window.location.hash || ''
      if (hash.includes('access_token=')) {
        const params = new URLSearchParams(hash.replace(/^#/, ''))
        const accessToken = params.get('access_token')
        // Strip token from URL bar immediately
        window.history.replaceState(null, '', window.location.pathname + window.location.search)
        if (accessToken) {
          try {
            const res = await apiFetch('/api/auth/oauth', {
              method: 'POST',
              body: JSON.stringify({ access_token: accessToken }),
            })
            setStoredToken(res.token)
            setUser(res.user)
            setAuthChecking(false)
            return
          } catch (err) {
            setOauthError(err.message || 'Google sign-in failed')
            setShowLogin(true)
          }
        }
      }

      const token = getStoredToken()
      if (!token) {
        setAuthChecking(false)
        return
      }
      try {
        const res = await apiFetch('/api/auth/me')
        setUser(res.user)
      } catch {
        setStoredToken('')
        setUser(null)
      } finally {
        setAuthChecking(false)
      }
    }
    restoreAuth()
  }, [])

  const loadMatches = useCallback(async () => {
    setLoadingMatches(true)
    setMatchesError('')
    try {
      const res = await apiFetch('/api/matches')
      setMatches(res.matches || [])
      if (!navigator.onLine) {
        const cached = loadOfflineScoreboard()
        if (cached?.scoreboard) {
          setScoreboard(cached.scoreboard)
          setOfflineSavedAt(cached.savedAt)
        }
      } else {
        setOfflineSavedAt(null)
      }
    } catch (err) {
      setMatchesError(err.message || 'Unable to load matches')
      const cached = loadOfflineScoreboard()
      if (cached?.scoreboard) {
        setScoreboard(cached.scoreboard)
        setOfflineSavedAt(cached.savedAt)
        setConnStatus('offline')
      }
    } finally {
      setLoadingMatches(false)
    }
  }, [])

  useEffect(() => {
    loadMatches()
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        apiFetch('/api/matches')
          .then((res) => {
            if (res?.matches) setMatches(res.matches)
          })
          .catch(() => {})
      }
    }, 5000)
    return () => window.clearInterval(poll)
  }, [loadMatches])

  const loadMatchExtras = useCallback(async (matchId) => {
    try {
      const [ballsRes, lbRes, chatRes, sumRes] = await Promise.all([
        apiFetch(`/api/matches/${matchId}/balls?since=0`),
        apiFetch(`/api/matches/${matchId}/leaderboard`),
        apiFetch(`/api/matches/${matchId}/chat?limit=50`),
        apiFetch(`/api/matches/${matchId}/summaries`),
      ])
      if (ballsRes.scoreboard) {
        setScoreboard(ballsRes.scoreboard)
        saveOfflineScoreboard(ballsRes.scoreboard)
        setOfflineSavedAt(null)
        gameNoRef.current = ballsRes.game_no
      }
      const list = (ballsRes.balls || []).map((b) => ({
        ...b,
        commentarySource: 'template',
      }))
      setBalls(list)
      if (list.length > 0) {
        lastSeqRef.current = Math.max(...list.map((b) => b.seq))
      }
      setLeaderboard(lbRes.leaderboard || [])
      setChatMessages(chatRes.messages || [])
      setSummaries(sumRes.summaries || [])
    } catch {
      const cached = loadOfflineScoreboard()
      if (cached?.scoreboard) {
        setScoreboard(cached.scoreboard)
        setOfflineSavedAt(cached.savedAt)
      }
    }
  }, [])

  // WebSocket lifecycle with subscribe/replay, dedup by seq, backoff+jitter & ping heartbeat
  useEffect(() => {
    if (!selectedMatchId) return

    let disposed = false
    let heartbeat = null
    lastSeqRef.current = 0
    setReplayNotice('')
    setBalls([])
    setScoreboard(null)
    setLeaderboard([])
    setChatMessages([])
    setSummaries([])

    loadMatchExtras(selectedMatchId)

    const matchObj = matches.find((m) => m.id === selectedMatchId)
    if (matchObj?.simulator) setSimStatus(matchObj.simulator)

    function connect() {
      if (disposed) return
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const wsUrl = `${protocol}//${window.location.host}/ws?matchId=${encodeURIComponent(
        selectedMatchId,
      )}&since=${lastSeqRef.current}`

      setConnStatus('reconnecting')
      const ws = new WebSocket(wsUrl)
      wsRef.current = ws

      ws.onopen = () => {
        if (disposed) return
        reconnectAttemptRef.current = 0
        setConnStatus('connected')
        setOfflineSavedAt(null)
        heartbeat = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send('ping')
          }
        }, 25000)
      }

      ws.onmessage = (event) => {
        let msg
        try {
          msg = JSON.parse(event.data)
        } catch {
          return
        }

        if (msg.type === 'pong') return

        if (msg.type === 'ball' && msg.ball) {
          const seq = Number(msg.seq || msg.ball.seq)
          if (seq > lastSeqRef.current) lastSeqRef.current = seq

          if (msg.game_no && msg.game_no !== gameNoRef.current) {
            gameNoRef.current = msg.game_no
            setBalls([{ ...msg.ball, commentarySource: 'template' }])
            setSummaries([])
            setLeaderboard([])
          } else {
            setBalls((prev) => {
              if (prev.some((b) => b.seq === msg.ball.seq)) return prev
              return [...prev, { ...msg.ball, commentarySource: 'template' }]
            })
          }
          if (msg.scoreboard) {
            setScoreboard(msg.scoreboard)
            saveOfflineScoreboard(msg.scoreboard)
          }
          // Push live wicket / six notifications into bell feed (and browser toast if permitted)
          if (
            profilePrefsRef.current?.notifyWickets &&
            (msg.ball.wicket || msg.ball.runs_bat === 6)
          ) {
            const title = msg.ball.wicket
              ? `WICKET! ${msg.ball.batter} out`
              : `SIX! ${msg.ball.batter} clears the rope`
            const detail = `Over ${msg.ball.over}.${msg.ball.ball_in_over} · ${msg.ball.bowler} to ${msg.ball.batter}`
            setNotifications((prev) => [
              { id: `b-${msg.ball.seq}-${Date.now()}`, kind: msg.ball.wicket ? 'wicket' : 'news', title, detail },
              ...prev.slice(0, 14),
            ])
            setUnreadCount((c) => Math.min(c + 1, 9))
            if (
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted' &&
              document.hidden
            ) {
              try {
                new Notification(title, { body: detail, icon: '/icon-192.png' })
              } catch {
                // ignore
              }
            }
          }
        } else if (msg.type === 'replay_done') {
          if (msg.scoreboard) {
            setScoreboard(msg.scoreboard)
            saveOfflineScoreboard(msg.scoreboard)
          }
          // Push live wicket / six notifications into bell feed (and browser toast if permitted)
          if (
            profilePrefsRef.current?.notifyWickets &&
            (msg.ball.wicket || msg.ball.runs_bat === 6)
          ) {
            const title = msg.ball.wicket
              ? `WICKET! ${msg.ball.batter} out`
              : `SIX! ${msg.ball.batter} clears the rope`
            const detail = `Over ${msg.ball.over}.${msg.ball.ball_in_over} · ${msg.ball.bowler} to ${msg.ball.batter}`
            setNotifications((prev) => [
              { id: `b-${msg.ball.seq}-${Date.now()}`, kind: msg.ball.wicket ? 'wicket' : 'news', title, detail },
              ...prev.slice(0, 14),
            ])
            setUnreadCount((c) => Math.min(c + 1, 9))
            if (
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted' &&
              document.hidden
            ) {
              try {
                new Notification(title, { body: detail, icon: '/icon-192.png' })
              } catch {
                // ignore
              }
            }
          }
          if (msg.replayed > 0 || manualDropRef.current) {
            setReplayNotice(
              `Reconnected! ${msg.replayed} missed ball${msg.replayed === 1 ? '' : 's'} replayed cleanly.`,
            )
            manualDropRef.current = false
          }
          // Refetch latest balls after reconnect so updated AI commentary is synced.
          apiFetch(`/api/matches/${selectedMatchId}/balls?since=0`)
            .then((r) => {
              if (r?.balls) {
                setBalls((prev) => {
                  const bySeq = new Map(prev.map((b) => [b.seq, b]))
                  for (const b of r.balls) {
                    const existing = bySeq.get(b.seq)
                    bySeq.set(b.seq, {
                      ...b,
                      commentarySource: existing?.commentarySource || 'template',
                    })
                  }
                  return Array.from(bySeq.values()).sort((a, b) => a.seq - b.seq)
                })
              }
            })
            .catch(() => {})
        } else if (msg.type === 'commentary') {
          setBalls((prev) =>
            prev.map((b) =>
              b.seq === msg.seq
                ? { ...b, commentary: msg.commentary, commentarySource: msg.source || 'ai' }
                : b,
            ),
          )
        } else if (msg.type === 'leaderboard') {
          setLeaderboard(msg.leaderboard || [])
        } else if (msg.type === 'summary') {
          setSummaries((prev) => {
            const exists = prev.some((s) => s.innings === msg.innings && s.game_no === msg.game_no)
            if (exists) return prev
            return [...prev, { innings: msg.innings, game_no: msg.game_no, highlights: msg.highlights }]
          })
        } else if (msg.type === 'chat' && msg.message) {
          setChatMessages((prev) => {
            if (prev.some((m) => m.id === msg.message.id)) return prev
            return [...prev, msg.message].slice(-50)
          })
        } else if (msg.type === 'new_game') {
          gameNoRef.current = msg.game_no
          setBalls([])
          setSummaries([])
          setLeaderboard([])
          if (msg.scoreboard) {
            setScoreboard(msg.scoreboard)
            saveOfflineScoreboard(msg.scoreboard)
          }
          // Push live wicket / six notifications into bell feed (and browser toast if permitted)
          if (
            profilePrefsRef.current?.notifyWickets &&
            (msg.ball.wicket || msg.ball.runs_bat === 6)
          ) {
            const title = msg.ball.wicket
              ? `WICKET! ${msg.ball.batter} out`
              : `SIX! ${msg.ball.batter} clears the rope`
            const detail = `Over ${msg.ball.over}.${msg.ball.ball_in_over} · ${msg.ball.bowler} to ${msg.ball.batter}`
            setNotifications((prev) => [
              { id: `b-${msg.ball.seq}-${Date.now()}`, kind: msg.ball.wicket ? 'wicket' : 'news', title, detail },
              ...prev.slice(0, 14),
            ])
            setUnreadCount((c) => Math.min(c + 1, 9))
            if (
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted' &&
              document.hidden
            ) {
              try {
                new Notification(title, { body: detail, icon: '/icon-192.png' })
              } catch {
                // ignore
              }
            }
          }
        }
      }

      ws.onclose = () => {
        if (heartbeat) clearInterval(heartbeat)
        if (disposed) return
        setConnStatus(navigator.onLine ? 'reconnecting' : 'offline')
        const attempt = Math.min(reconnectAttemptRef.current++, 5)
        const baseDelay = manualDropRef.current ? 400 : Math.min(1000 * 2 ** attempt, 12000)
        const jitter = Math.floor(Math.random() * 300)
        reconnectTimerRef.current = setTimeout(connect, baseDelay + jitter)
      }

      ws.onerror = () => {
        try {
          ws.close()
        } catch {
          // ignore
        }
      }
    }

    connect()

    const handleOffline = () => setConnStatus('offline')
    const handleOnline = () => connect()
    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)

    return () => {
      disposed = true
      if (heartbeat) clearInterval(heartbeat)
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
      try {
        wsRef.current?.close()
      } catch {
        // ignore
      }
    }
  }, [selectedMatchId, loadMatchExtras])

  function handleAuthenticated(token, authedUser) {
    setStoredToken(token)
    setUser(authedUser)
    setShowLogin(false)
    setOauthError('')
  }

  function handleLogout() {
    setStoredToken('')
    setUser(null)
    setShowLogin(false)
  }

  function handleDropConnection() {
    manualDropRef.current = true
    setReplayNotice('Connection dropped — reconnecting and replaying missed balls...')
    try {
      wsRef.current?.close()
    } catch {
      // ignore
    }
  }

  async function handleSimAction(action, interval_seconds) {
    if (!selectedMatchId) return
    try {
      const body = interval_seconds !== undefined ? { action, interval_seconds } : { action }
      const res = await apiFetch(`/api/matches/${selectedMatchId}/simulate`, {
        method: 'POST',
        body: JSON.stringify(body),
      })
      if (res.simulator) setSimStatus(res.simulator)
    } catch (err) {
      setReplayNotice(`Admin error: ${err.message}`)
    }
  }

  function handleTabKeyDown(e, idx) {
    if (e.key === 'ArrowRight') {
      const next = TABS[(idx + 1) % TABS.length]
      setActiveTab(next.id)
    } else if (e.key === 'ArrowLeft') {
      const prev = TABS[(idx - 1 + TABS.length) % TABS.length]
      setActiveTab(prev.id)
    }
  }

  const globalBg = (
    <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
      <DataPixelArc
        background="#060608"
        baseColor="#2b2d34"
        accentColor="#7e8494"
        highlight="#e6e8ef"
        density={89}
        dotSize={68}
        speed={92}
        hover={48}
        style={{ minWidth: 0, minHeight: 0, width: '100%', height: '100%' }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#14151a]/45 via-[#08080b]/40 to-black/75" />
    </div>
  )

  if (authChecking) {
    return (
      <div className="relative min-h-screen app-fade-bg flex items-center justify-center text-sm text-[#aaaaaa]">
        {globalBg}
        <span className="relative z-10">Loading Krikbuzz Live...</span>
      </div>
    )
  }

  // Optional Login Screen (only shown when user clicks "Sign in" or on OAuth error)
  if (showLogin) {
    return (
      <>
        {globalBg}
        <AuthScreen
          onAuthenticated={handleAuthenticated}
          onBackToScores={() => {
            setShowLogin(false)
            setOauthError('')
          }}
          oauthError={oauthError}
          livePreview={scoreboard}
        />
      </>
    )
  }

  // Dedicated News tab view
  if (viewMode === 'news') {
    return (
      <div className="relative min-h-screen app-fade-bg pb-20 sm:pb-16">
        {globalBg}
        <div className="relative z-10">
        <TopNavbar
          connStatus={connStatus}
          activeView="news"
          onHome={() => {
            setViewMode('scores')
            setSelectedMatchId(null)
          }}
          onLive={() => {
            setViewMode('scores')
            setSelectedMatchId((prev) => prev || matches[0]?.id || 'demo')
          }}
          onOpenNews={() => setViewMode('news')}
          onOpenLogin={() => setShowLogin(true)}
          onOpenProfile={() => setProfileOpen(true)}
          onLogout={handleLogout}
          user={user}
          customName={profilePrefs.displayName}
          customAvatar={profilePrefs.avatarDataUrl}
          favoriteTeam={profilePrefs.favoriteTeam}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkNotificationsRead={() => setUnreadCount(0)}
        />
        <main className="view-enter max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-mono-label text-[10px] font-semibold uppercase tracking-[0.12em] text-[#4da3ff]">
                CRICKET DESK &nbsp;/&nbsp; COVERAGE
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight text-white mt-0.5">
                News &amp; Match Stories
              </h1>
            </div>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search stories..."
              aria-label="Search cricket news"
              className="w-full sm:w-64 h-10 rounded-full border border-[#23232a] bg-[#0f0f13] px-4 text-sm text-white placeholder:text-[#aaaaaa]"
            />
          </div>
          <NewsSection searchQuery={searchQuery} />
        </main>
        <MobileBottomNav
          activeView="news"
          onHome={() => {
            setViewMode('scores')
            setSelectedMatchId(null)
          }}
          onLive={() => {
            setViewMode('scores')
            setSelectedMatchId((prev) => prev || matches[0]?.id || 'demo')
          }}
          onOpenNews={() => setViewMode('news')}
          onOpenProfile={() => setProfileOpen(true)}
          onOpenLogin={() => setShowLogin(true)}
          user={user}
        />
        <MetricsModal open={metricsOpen} onClose={() => setMetricsOpen(false)} />
        <ProfileDrawer
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          user={user}
          prefs={profilePrefs}
          onSavePrefs={handleSavePrefs}
          onOpenLogin={() => setShowLogin(true)}
          onLogout={handleLogout}
        />
        </div>
      </div>
    )
  }

  // Match list / Home screen inspired by clean flag cards, series filters & news feed
  if (!selectedMatchId) {
    const q = searchQuery.trim().toLowerCase()
    const visibleLive = matches.filter((m) => {
      const meta = getMatchMeta(m)
      if (seriesFilter !== 'all' && meta.seriesId !== seriesFilter) return false
      if (q) {
        const hay = `${m.team_a} ${m.team_b} ${meta.series} ${meta.venue}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    const visibleUpcoming = UPCOMING_FIXTURES.filter((f) => {
      if (seriesFilter !== 'all' && f.seriesId !== seriesFilter) return false
      if (q) {
        const hay = `${f.team_a} ${f.team_b} ${f.series} ${f.venue}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    return (
      <div className="relative min-h-screen app-fade-bg pb-20 sm:pb-16">
        {globalBg}
        <div className="relative z-10">
        <TopNavbar
          connStatus={connStatus}
          activeView="home"
          onHome={() => {
            setViewMode('scores')
            setSelectedMatchId(null)
          }}
          onLive={() => {
            setViewMode('scores')
            setSelectedMatchId(matches[0]?.id || 'demo')
          }}
          onOpenNews={() => setViewMode('news')}
          onOpenLogin={() => setShowLogin(true)}
          onOpenProfile={() => setProfileOpen(true)}
          onLogout={handleLogout}
          user={user}
          customName={profilePrefs.displayName}
          customAvatar={profilePrefs.avatarDataUrl}
          favoriteTeam={profilePrefs.favoriteTeam}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkNotificationsRead={() => setUnreadCount(0)}
        />

        <main className="view-enter max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* Editorial Hero Banner with real stadium photograph */}
          <section className="relative rounded-2xl overflow-hidden border border-[#23232a] min-h-[190px] sm:min-h-[215px] flex items-end">
            <img
              src="/news/hero-stadium.jpg"
              alt="Packed cricket stadium under lights"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#000000]/95 via-[#050507]/80 to-[#050507]/35" />
            <div className="relative z-10 p-6 sm:p-8 flex flex-wrap items-end justify-between gap-4 w-full">
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-2 font-mono-label text-[10px] font-semibold uppercase tracking-[0.12em] text-[#4da3ff] mb-2">
                  <span className="size-1.5 rounded-full bg-[#007aff]" />
                  MATCH CENTRE &nbsp;·&nbsp; LIVE SIMULATED FEED
                </div>
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
                  Every ball, every flag, every story.
                </h1>
                <p className="text-xs sm:text-sm text-[#ffffff] mt-1.5">
                  Pick a match for live scores, over-by-over trackers, predictions, and news — or customize alerts in your profile.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {matches[0] && (
                  <button
                    type="button"
                    onClick={() => setSelectedMatchId(matches[0].id)}
                    className="glass-btn-primary px-4 py-2.5 rounded-full text-white text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    Watch live match &rarr;
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  className="glass-bar px-4 py-2.5 rounded-full text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  My Profile
                </button>
              </div>
            </div>
          </section>

          {/* Search Bar + Series Filter Pills (inspired by screenshots 1 & 2) */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative sm:w-64 shrink-0">
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#aaaaaa] pointer-events-none"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search team, venue, news..."
                aria-label="Search matches and news"
                className="w-full h-10 rounded-full border border-[#23232a] bg-[#0f0f13] pl-9 pr-4 text-sm text-white placeholder:text-[#aaaaaa]"
              />
            </div>

            <div className="flex items-center gap-3 flex-1 min-w-0 justify-between">
              <SlidingFilterBar
                items={SERIES_FILTERS}
                value={seriesFilter}
                onChange={setSeriesFilter}
                ariaLabel="Filter matches by series"
              />
              <button
                type="button"
                data-no-ripple="true"
                onClick={loadMatches}
                className="text-xs font-semibold text-[#4da3ff] hover:text-white whitespace-nowrap cursor-pointer shrink-0 transition-colors"
              >
                Refresh
              </button>
            </div>
          </div>

          {offlineSavedAt && scoreboard && (
            <div className="rounded-2xl border border-amber-200 bg-[#faf2dd] p-4 text-sm text-[#745d29]">
              <div className="font-mono-label text-[10px] font-semibold uppercase mb-1">
                Offline, last updated {new Date(offlineSavedAt).toLocaleString()}
              </div>
              <div className="font-bold">
                {scoreboard.batting_team} {scoreboard.runs}/{scoreboard.wickets} ({scoreboard.overs} ov)
              </div>
            </div>
          )}

          {/* Live Matches Grid with Flags & Clean Scoreboard */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white tracking-tight">
                Live Matches
              </h2>
              <span className="font-mono-label text-[10px] uppercase tracking-wider text-[#aaaaaa]">
                {visibleLive.length} active
              </span>
            </div>

            {loadingMatches ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {[0, 1].map((i) => (
                  <div key={i} className="rounded-2xl border border-[#23232a] bg-[#0f0f13] p-6 space-y-3 min-h-[156px]">
                    <div className="h-5 w-20 rounded-full skeleton-shimmer" />
                    <div className="h-6 w-48 rounded skeleton-shimmer" />
                    <div className="h-4 w-36 rounded skeleton-shimmer" />
                  </div>
                ))}
              </div>
            ) : matchesError ? (
              <div className="rounded-2xl border border-red-200 bg-[#f8e7ea] p-4 text-sm text-[#883b49] flex items-center justify-between">
                <span>{matchesError}</span>
                <button type="button" onClick={loadMatches} className="font-bold underline cursor-pointer">
                  Retry
                </button>
              </div>
            ) : visibleLive.length === 0 ? (
              <div className="rounded-2xl border border-[#23232a] bg-[#0f0f13] p-7 text-center text-sm text-[#aaaaaa]">
                No live matches match this filter. Try selecting <strong>All Matches</strong>.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {visibleLive.map((m) => {
                  const meta = getMatchMeta(m)
                  const sb = m.scoreboard
                  const battingIsA = sb ? sb.batting_team === m.team_a : true
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setViewMode('scores')
                        setSelectedMatchId(m.id)
                      }}
                      className="text-left rounded-2xl border border-[#23232a] bg-[#0b0b0e] text-white p-5 hover:border-[#007aff] transition cursor-pointer flex flex-col gap-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono-label text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#15151a] text-[#4da3ff] border border-[#2f2f38]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#007aff]" />
                          {sb?.status === 'completed' ? 'FINAL' : 'LIVE'}
                        </span>
                        <span className="font-mono-label text-[10px] uppercase text-[#aaaaaa] truncate">
                          {meta.series}
                        </span>
                      </div>

                      {/* Clean centered flag vs flag scoreboard row */}
                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                        <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
                          <TeamBadge team={m.team_a} size={46} />
                          <div className="text-sm font-bold text-white truncate w-full">{m.team_a}</div>
                          {sb && (
                            <div className={`text-xs tabular-nums ${battingIsA ? 'font-extrabold text-[#4da3ff]' : 'text-[#aaaaaa]'}`}>
                              {battingIsA
                                ? `${sb.runs}/${sb.wickets} (${sb.overs} ov)`
                                : sb.current_innings === 2
                                  ? `${sb.innings_1.runs}/${sb.innings_1.wickets}`
                                  : 'Yet to bat'}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col items-center gap-1">
                          <span className="font-mono-label text-[10px] font-bold text-[#aaaaaa]">VS</span>
                          <span className="font-mono-label text-[9px] px-1.5 py-0.5 rounded bg-[#15151a] text-[#aaaaaa]">
                            {m.overs_per_innings} OV
                          </span>
                        </div>

                        <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
                          <TeamBadge team={m.team_b} size={46} />
                          <div className="text-sm font-bold text-white truncate w-full">{m.team_b}</div>
                          {sb && (
                            <div className={`text-xs tabular-nums ${!battingIsA ? 'font-extrabold text-[#4da3ff]' : 'text-[#aaaaaa]'}`}>
                              {!battingIsA
                                ? `${sb.runs}/${sb.wickets} (${sb.overs} ov)`
                                : sb.current_innings === 2
                                  ? `${sb.innings_1.runs}/${sb.innings_1.wickets}`
                                  : 'Yet to bat'}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[#23232a] flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#aaaaaa] truncate">{meta.venue}</span>
                        <span className="font-bold text-[#4da3ff] shrink-0">Open &rarr;</span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          {/* Next & Delayed Matches (inspired by Cricinfo / mobile app schedule) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white tracking-tight">
                Next Matches &amp; Updates
              </h2>
              <span className="text-xs text-[#aaaaaa]">
                Tap bell to get start alerts
              </span>
            </div>

            {visibleUpcoming.length === 0 ? (
              <div className="rounded-2xl border border-[#23232a] bg-[#0f0f13] p-6 text-center text-sm text-[#aaaaaa]">
                No upcoming fixtures match this filter.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {visibleUpcoming.map((f) => {
                  const watching = watchlist.includes(f.id)
                  const delayed = f.status === 'DELAYED'
                  return (
                    <div
                      key={f.id}
                      className="rounded-2xl border border-[#23232a] bg-[#0f0f13] p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono-label text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                            delayed
                              ? 'bg-[#faf2dd] text-[#745d29]'
                              : 'bg-[#15151a] text-[#4da3ff]'
                          }`}
                        >
                          {f.status}
                        </span>
                        <span className="text-[11px] text-[#aaaaaa] truncate">{f.series}</span>
                        <button
                          type="button"
                          onClick={() => toggleWatchlist(f)}
                          aria-pressed={watching}
                          aria-label={watching ? `Remove alert for ${f.team_a} vs ${f.team_b}` : `Notify me for ${f.team_a} vs ${f.team_b}`}
                          title={watching ? 'Alert enabled' : 'Notify me'}
                          className={`ml-auto grid size-8 shrink-0 place-items-center rounded-full border transition cursor-pointer ${
                            watching
                              ? 'bg-[#007aff] text-white border-[#007aff]'
                              : 'bg-[#15151a] text-[#aaaaaa] border-[#23232a] hover:border-[#007aff]/60'
                          }`}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill={watching ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                            <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                          </svg>
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <TeamBadge team={f.team_a} size={28} />
                          <span className="text-sm font-bold text-white truncate">{f.team_a}</span>
                        </div>
                        <div className="text-center shrink-0 px-2">
                          <div className="text-sm font-extrabold text-white tabular-nums">{f.timeLabel}</div>
                          <div className="font-mono-label text-[9px] uppercase text-[#4da3ff]">{f.dateLabel}</div>
                        </div>
                        <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                          <span className="text-sm font-bold text-white truncate">{f.team_b}</span>
                          <TeamBadge team={f.team_b} size={28} />
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#23232a] flex flex-wrap items-center justify-between gap-1 text-[11px]">
                        <span className={delayed ? 'text-[#f3d184] font-medium' : 'text-[#4da3ff]'}>
                          {f.countdown}
                        </span>
                        <span className="text-[#aaaaaa] truncate">{f.venue}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* Latest Cricket News with real photographs */}
          <NewsSection searchQuery={searchQuery} />
        </main>

        <MobileBottomNav
          activeView="home"
          onHome={() => {
            setViewMode('scores')
            setSelectedMatchId(null)
          }}
          onLive={() => {
            setViewMode('scores')
            setSelectedMatchId(matches[0]?.id || 'demo')
          }}
          onOpenNews={() => setViewMode('news')}
          onOpenProfile={() => setProfileOpen(true)}
          onOpenLogin={() => setShowLogin(true)}
          user={user}
        />
        <MetricsModal open={metricsOpen} onClose={() => setMetricsOpen(false)} />
        <ProfileDrawer
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          user={user}
          prefs={profilePrefs}
          onSavePrefs={handleSavePrefs}
          onOpenLogin={() => setShowLogin(true)}
          onLogout={handleLogout}
        />
        </div>
      </div>
    )
  }

  const latestBall = balls.length > 0 ? [...balls].sort((a, b) => b.seq - a.seq)[0] : null
  const currentTabMeta = TABS.find((t) => t.id === activeTab) || TABS[0]

  // Match centre screen (Figma Frames 1–8 exact order: Navbar -> Title -> Dark Score Banner -> Tabs -> 2-col Content)
  return (
    <div className="relative min-h-screen app-fade-bg pb-20 sm:pb-12">
      {globalBg}
      <div className="relative z-10">
      <TopNavbar
        connStatus={connStatus}
        activeView="live"
        onHome={() => {
          setViewMode('scores')
          setSelectedMatchId(null)
        }}
        onLive={() => {
          setViewMode('scores')
        }}
        onOpenNews={() => setViewMode('news')}
        onOpenLogin={() => setShowLogin(true)}
        onOpenProfile={() => setProfileOpen(true)}
        onLogout={handleLogout}
        user={user}
        customName={profilePrefs.displayName}
        customAvatar={profilePrefs.avatarDataUrl}
        favoriteTeam={profilePrefs.favoriteTeam}
        notifications={notifications}
        unreadCount={unreadCount}
        onMarkNotificationsRead={() => setUnreadCount(0)}
      />

      {offlineSavedAt && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-3">
          <div className="rounded-xl bg-[#faf2dd] border border-amber-200 px-3.5 py-2 text-xs font-medium text-[#745d29]">
            Offline — showing last saved scoreboard ({new Date(offlineSavedAt).toLocaleTimeString()})
          </div>
        </div>
      )}

      <main key={selectedMatchId} className="view-enter max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-4 sm:space-y-5">
        {/* Live Matches Switcher Panel — click any match to inspect only that match */}
        <LiveMatchesPanel
          matches={matches}
          selectedMatchId={selectedMatchId}
          onSelectMatch={(id) => {
            if (id !== selectedMatchId) {
              setSelectedMatchId(id)
              setActiveTab('feed')
            }
          }}
          onViewAll={() => setSelectedMatchId(null)}
        />

        {/* Figma Eyebrow + Page Title ABOVE the dark scoreboard banner */}
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="font-mono-label text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4da3ff] dark:text-[#4da3ff]">
              MATCH CENTRE &nbsp;/&nbsp; {activeTab === 'feed' ? 'CRICKET' : `GAME ${String(scoreboard?.game_no || 1).padStart(2, '0')}`}
            </div>
            <h1 className="text-[28px] sm:text-[36px] font-extrabold tracking-tight leading-[1.1] text-[#ffffff] dark:text-white mt-1">
              {currentTabMeta.title}
            </h1>
            <p className="text-xs sm:text-sm text-[#aaaaaa] dark:text-[#aaaaaa] mt-1">
              {currentTabMeta.subtitle}
            </p>
          </div>
          {scoreboard && activeTab === 'feed' && (
            <span className="hidden sm:inline-flex items-center gap-1.5 font-mono-label text-[10px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-[#0d223d] dark:bg-[#15151a] text-[#4da3ff] dark:text-[#4da3ff]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#007aff] dark:bg-[#007aff]" />
              {scoreboard.status === 'completed' ? 'MATCH COMPLETE' : 'MATCH IN PROGRESS'}
            </span>
          )}
        </div>

        {/* Hero / Compact Dark Forest Scoreboard Banner */}
        <ScoreboardHeader
          scoreboard={scoreboard}
          isAdmin={user?.role === 'admin'}
          simStatus={simStatus}
          onSimAction={handleSimAction}
          compact={activeTab !== 'feed'}
        />

        {/* Horizontal Sub-Navigation Tabs (#26 scroll-snap, #20 Fitts min-h-[44px] on mobile) */}
        <nav
          role="tablist"
          aria-label="Match centre sections"
          className="flex gap-2 overflow-x-auto pb-0.5 snap-x snap-proximity"
        >
          {TABS.map((t, idx) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => setActiveTab(t.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`snap-start min-h-[44px] sm:min-h-[40px] px-4 py-2 text-[13px] font-semibold rounded-lg whitespace-nowrap border transition cursor-pointer ${
                activeTab === t.id
                  ? 'bg-[#0d223d] dark:bg-[#15151a] border-transparent text-[#4da3ff] dark:text-[#4da3ff]'
                  : 'bg-white dark:bg-[#0f0f13] border-[#23232a] dark:border-[#23232a] text-[#aaaaaa] dark:text-[#aaaaaa] hover:text-[#ffffff] dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <section key={activeTab} role="tabpanel" className="animate-rise-in">
          {activeTab === 'feed' && (
            <FeedTab
              balls={balls}
              scoreboard={scoreboard}
              summaries={summaries}
              replayNotice={replayNotice}
              onDropConnection={handleDropConnection}
            />
          )}
          {activeTab === 'scorecard' && (
            <ScorecardTab scoreboard={scoreboard} latestBall={latestBall} balls={balls} />
          )}
          {activeTab === 'predict' && (
            <PredictTab
              matchId={selectedMatchId}
              gameNo={scoreboard?.game_no || 1}
              user={user}
              onOpenLogin={() => setShowLogin(true)}
              onPredicted={() => {
                apiFetch(`/api/matches/${selectedMatchId}/leaderboard`)
                  .then((r) => setLeaderboard(r.leaderboard || []))
                  .catch(() => {})
              }}
            />
          )}
          {activeTab === 'leaderboard' && (
            <LeaderboardTab
              leaderboard={leaderboard}
              currentUserId={user?.id}
              gameNo={scoreboard?.game_no || 1}
            />
          )}
          {activeTab === 'chat' && (
            <ChatTab
              matchId={selectedMatchId}
              messages={chatMessages}
              scoreboard={scoreboard}
              user={user}
              onOpenLogin={() => setShowLogin(true)}
              onMessageSent={(msg) =>
                setChatMessages((prev) =>
                  prev.some((m) => m.id === msg.id) ? prev : [...prev, msg].slice(-50),
                )
              }
            />
          )}
          {activeTab === 'ask' && <AskTab matchId={selectedMatchId} />}
        </section>

        {/* Bottom Over-by-Over Scoreboard */}
        <OversHeatmap balls={balls} scoreboard={scoreboard} />

        {/* Stories related to the match being watched */}
        <NewsSection matchId={selectedMatchId} compact />
      </main>

      <MobileBottomNav
        activeView="live"
        onHome={() => {
          setViewMode('scores')
          setSelectedMatchId(null)
        }}
        onLive={() => setViewMode('scores')}
        onOpenNews={() => setViewMode('news')}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenLogin={() => setShowLogin(true)}
        user={user}
      />

      <MetricsModal open={metricsOpen} onClose={() => setMetricsOpen(false)} />
      <ProfileDrawer
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        user={user}
        prefs={profilePrefs}
        onSavePrefs={handleSavePrefs}
        onOpenLogin={() => setShowLogin(true)}
        onLogout={handleLogout}
      />
      </div>
    </div>
  )
}
