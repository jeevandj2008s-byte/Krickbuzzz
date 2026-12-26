import { useEffect, useState } from 'react'
import { FAVORITE_TEAMS } from '../data/matchExtras'
import TeamBadge from './TeamBadge'

const DEFAULT_PREFS = {
  displayName: '',
  bio: '',
  avatarDataUrl: '',
  favoriteTeam: 'India',
  notifyWickets: true,
  notifyStarts: true,
  notifyNews: true,
}

export function loadProfilePrefs() {
  try {
    const raw = localStorage.getItem('krikbuzz_profile_prefs')
    if (!raw) return DEFAULT_PREFS
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) }
  } catch {
    return DEFAULT_PREFS
  }
}

export default function ProfileDrawer({
  open,
  onClose,
  user,
  prefs,
  onSavePrefs,
  onOpenLogin,
  onLogout,
}) {
  const [draft, setDraft] = useState(prefs || DEFAULT_PREFS)
  const [savedNotice, setSavedNotice] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [permState, setPermState] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported',
  )

  const isGuestAccount =
    user?.email === 'demo@krikbuzz.com' ||
    String(user?.name || '').trim().toLowerCase() === 'demo fan'

  useEffect(() => {
    if (open) {
      setDraft({
        ...DEFAULT_PREFS,
        ...(prefs || {}),
        displayName: prefs?.displayName || (isGuestAccount ? '' : user?.name || ''),
      })
      setSavedNotice(false)
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setPermState(Notification.permission)
      }
    }
  }, [open, prefs, user, isGuestAccount])

  useEffect(() => {
    if (!open) return
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  async function requestBrowserNotifications() {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    try {
      const result = await Notification.requestPermission()
      setPermState(result)
      if (result === 'granted') {
        new Notification('Krikbuzz Live alerts enabled', {
          body: 'You will get notified for wickets, match starts, and big updates.',
          icon: '/icon-192.png',
        })
      }
    } catch {
      // ignore
    }
  }

  function handleSave(e) {
    e.preventDefault()
    onSavePrefs(draft)
    setSavedNotice(true)
    window.setTimeout(() => setSavedNotice(false), 1800)
  }

  function handleAvatarUpload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    setUploadError('')
    if (!file) return
    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
    if (!allowedTypes.has(file.type)) {
      setUploadError('Please upload a JPG, PNG, or WebP image (SVG is blocked for safety).')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setUploadError('Image must be 2 MB or smaller.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const size = 160
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        const side = Math.min(img.width, img.height)
        const sx = (img.width - side) / 2
        const sy = (img.height - side) / 2
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
        setDraft((d) => ({ ...d, avatarDataUrl: dataUrl }))
      }
      img.onerror = () => setUploadError('Could not read that image file.')
      img.src = String(reader.result || '')
    }
    reader.readAsDataURL(file)
  }

  const avatarSrc = draft.avatarDataUrl || user?.avatar_url || ''
  const initials = (draft.displayName || (isGuestAccount ? '' : user?.name || ''))
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('')

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Profile and notification settings"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-surface animate-modal-pop w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl text-white"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={draft.displayName || 'Profile'}
                className="w-12 h-12 rounded-full object-cover ring-2 ring-[#007aff]/60 shrink-0"
              />
            ) : (
              <span className="w-12 h-12 rounded-full bg-white/10 text-white text-sm font-bold flex items-center justify-center ring-1 ring-white/20 shrink-0">
                {initials || (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <circle cx="12" cy="8.5" r="3.5" />
                    <path d="M5 19.5c0-3.5 3.1-6.5 7-6.5s7 3 7 6.5" />
                  </svg>
                )}
              </span>
            )}
            <div>
              <h2 className="text-lg font-bold leading-tight">
                {draft.displayName || (isGuestAccount ? 'Your Profile' : user?.name || 'Your Profile')}
              </h2>
              <div className="flex items-center gap-2 mt-1">
                <label className="text-[11px] font-semibold text-[#4da3ff] hover:underline cursor-pointer">
                  Upload photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAvatarUpload}
                    className="sr-only"
                  />
                </label>
                {draft.avatarDataUrl && (
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, avatarDataUrl: '' }))}
                    className="text-[11px] text-[#aaaaaa] hover:text-white cursor-pointer"
                  >
                    Remove
                  </button>
                )}
                {!isGuestAccount && user?.email && (
                  <span className="text-[11px] text-[#aaaaaa] truncate max-w-[160px]">
                    · {user.email}
                  </span>
                )}
              </div>
              {uploadError && (
                <p role="alert" className="text-[11px] text-[#f2a2b0] mt-1">
                  {uploadError}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Close profile panel"
            onClick={onClose}
            className="size-8 rounded-full bg-[#15151a] hover:bg-[#1f1f26] text-white flex items-center justify-center cursor-pointer"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-5">
          {/* Basic Details */}
          <div className="space-y-3">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-semibold text-[#ffffff] mb-1.5">
                Display name
              </label>
              <input
                id="profile-name"
                type="text"
                maxLength={60}
                value={draft.displayName}
                onChange={(e) => setDraft((d) => ({ ...d, displayName: e.target.value }))}
                placeholder="Enter your name"
                className="w-full rounded-xl border border-[#2f2f38] bg-[#15151a] px-3.5 py-2.5 text-sm text-white placeholder:text-[#aaaaaa]"
              />
            </div>

            <div>
              <label htmlFor="profile-bio" className="block text-xs font-semibold text-[#ffffff] mb-1.5">
                Short bio / fan note
              </label>
              <input
                id="profile-bio"
                type="text"
                maxLength={120}
                value={draft.bio}
                onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
                placeholder="e.g. Never missing a chase under lights"
                className="w-full rounded-xl border border-[#2f2f38] bg-[#15151a] px-3.5 py-2.5 text-sm text-white placeholder:text-[#aaaaaa]"
              />
            </div>
          </div>

          {/* Favorite Team picker with real flag icons */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#ffffff]">Favorite team</span>
              <span className="text-xs text-[#4da3ff] font-semibold inline-flex items-center gap-1.5">
                <TeamBadge team={draft.favoriteTeam} size={18} />
                {draft.favoriteTeam}
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
              {FAVORITE_TEAMS.map((team) => {
                const selected = draft.favoriteTeam === team
                return (
                  <button
                    key={team}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, favoriteTeam: team }))}
                    className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                      selected
                        ? 'bg-[#15151a] border-[#007aff] text-[#4da3ff]'
                        : 'bg-[#0f0f13] border-[#23232a] text-[#aaaaaa] hover:border-[#2f2f38]'
                    }`}
                  >
                    <TeamBadge team={team} size={16} />
                    <span className="truncate">{team}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Notification Settings */}
          <div className="rounded-xl border border-[#23232a] bg-[#0f0f13] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">Match alerts</h3>
                <p className="text-[11px] text-[#aaaaaa]">Choose what updates show in your bell feed.</p>
              </div>
              {permState === 'granted' ? (
                <span className="font-mono-label text-[9px] uppercase font-bold px-2 py-0.5 rounded-full bg-[#15151a] text-[#4da3ff]">
                  Browser ON
                </span>
              ) : permState === 'denied' ? (
                <span className="font-mono-label text-[9px] uppercase font-bold px-2 py-0.5 rounded-full bg-[#3f1d24] text-[#f2a2b0]">
                  Blocked
                </span>
              ) : permState !== 'unsupported' ? (
                <button
                  type="button"
                  onClick={requestBrowserNotifications}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#007aff] text-white cursor-pointer"
                >
                  Enable alerts
                </button>
              ) : null}
            </div>

            {[
              { key: 'notifyWickets', title: 'Wickets & boundaries', desc: 'Alert on wickets, fours, and sixes' },
              { key: 'notifyStarts', title: 'Match start reminders', desc: 'Notify before upcoming fixtures start' },
              { key: 'notifyNews', title: 'Breaking cricket news', desc: 'Surface top match stories in your feed' },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between gap-3 py-1 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-semibold text-white">{item.title}</div>
                  <div className="text-[11px] text-[#aaaaaa]">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(draft[item.key])}
                  onChange={(e) => setDraft((d) => ({ ...d, [item.key]: e.target.checked }))}
                  className="w-4 h-4 accent-[#007aff] cursor-pointer"
                />
              </label>
            ))}
          </div>

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onLogout()
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-[#f2a2b0] hover:bg-[#3f1d24] transition cursor-pointer"
              >
                Log out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onOpenLogin()
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-[#4da3ff] bg-[#15151a] border border-[#2f2f38] hover:bg-[#1f1f26] transition cursor-pointer"
              >
                Sign in / Sync account
              </button>
            )}

            <div className="flex items-center gap-2 ml-auto">
              {savedNotice && (
                <span className="text-xs font-semibold text-[#4da3ff]">Saved!</span>
              )}
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#007aff] hover:bg-[#0062cc] text-white text-xs font-bold transition cursor-pointer"
              >
                Save profile
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
