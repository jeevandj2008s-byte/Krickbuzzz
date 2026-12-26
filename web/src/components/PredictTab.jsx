import { useEffect, useState } from 'react'
import { apiFetch } from '../api'

// Exact backend contract buckets ("0-5" | "6-10" | "11+")
const BUCKETS = [
  { id: '0-5', label: '0–5 runs' },
  { id: '6-10', label: '6–10 runs' },
  { id: '11+', label: '11+ runs' },
]

export default function PredictTab({ matchId, gameNo, user, onOpenLogin, onPredicted }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [innings, setInnings] = useState(1)
  const [over, setOver] = useState(2)
  const [bucket, setBucket] = useState('6-10')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState(null)

  async function loadMyPredictions() {
    if (!user) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const res = await apiFetch(`/api/matches/${matchId}/predictions/me`)
      setData(res)
      if (res.next_open) {
        setInnings(res.next_open.innings)
        setOver(res.next_open.over)
      }
    } catch (err) {
      setMessage({ type: 'error', text: err.message })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadMyPredictions()
  }, [matchId, gameNo, user])

  async function handleSubmit(e) {
    e.preventDefault()
    setMessage(null)
    setSubmitting(true)
    try {
      await apiFetch(`/api/matches/${matchId}/predictions`, {
        method: 'POST',
        body: JSON.stringify({ innings: Number(innings), over: Number(over), bucket }),
      })
      setMessage({ type: 'success', text: `Locked in ${bucket} for Innings ${innings}, Over ${over}.` })
      await loadMyPredictions()
      if (onPredicted) onPredicted()
    } catch (err) {
      setMessage({ type: 'error', text: err.message })
    } finally {
      setSubmitting(false)
    }
  }

  if (!user) {
    return (
      <div className="rounded-[12px] border border-[#23232a] dark:border-[#23232a] bg-white dark:bg-[#0f0f13] p-8 text-center space-y-3">
        <h3 className="text-lg font-bold text-[#ffffff] dark:text-white">Sign in to make predictions</h3>
        <p className="text-sm text-[#aaaaaa] dark:text-[#aaaaaa] max-w-md mx-auto">
          You can watch the live score, scorecard, commentary, leaderboard, and ask questions without signing in. Sign in to lock in over predictions and climb the leaderboard.
        </p>
        <button
          type="button"
          onClick={onOpenLogin}
          className="px-5 py-2.5 rounded-[8px] bg-[#1250c4] hover:bg-[#0d3f9e] text-white text-sm font-semibold transition cursor-pointer"
        >
          Sign in to predict
        </button>
      </div>
    )
  }

  const isLocked = !data?.next_open

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_345px] gap-[20px] items-start">
      {/* Left main column: Make a prediction (Figma node 26:286) */}
      <div className="rounded-[12px] border border-[#23232a] dark:border-[#23232a] bg-white dark:bg-[#0f0f13] px-[18px] py-[17px]">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-[#ffffff] dark:text-white">Make a prediction</h3>
          <span
            className={`font-mono-label text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
              isLocked
                ? 'bg-[#faf2dd] text-[#745d29]'
                : 'bg-[#1250c4]/15 text-[#689df6]'
            }`}
          >
            {isLocked ? 'LOCKED' : 'OPEN'}
          </span>
        </div>

        <div className="rounded-xl bg-[#15151a] dark:bg-[#15151a] border border-[#23232a] dark:border-[#23232a] px-4 py-2.5 mb-4">
          <span className="font-mono-label text-[11px] font-semibold uppercase tracking-wider text-[#689df6] dark:text-[#689df6]">
            INNINGS {innings} OVER {over}
          </span>
        </div>

        <p className="text-sm font-semibold text-[#ffffff] dark:text-white mb-1">
          How many runs will be scored in over {over}?
        </p>
        <p className="text-xs text-[#aaaaaa] dark:text-[#aaaaaa] mb-4">
          10 pts exact · 3 pts adjacent · locks as soon as the first ball of the over is bowled.
        </p>

        {message && (
          <div
            role="status"
            className={`mb-4 rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
              message.type === 'success'
                ? 'bg-[#0b214d] border-emerald-200 text-[#689df6]'
                : 'bg-[#f8e7ea] border-red-200 text-[#883b49]'
            }`}
          >
            {message.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pred-innings" className="block text-xs font-semibold text-[#aaaaaa] dark:text-[#aaaaaa] mb-1">
                Innings
              </label>
              <select
                id="pred-innings"
                value={innings}
                onChange={(e) => setInnings(Number(e.target.value))}
                className="w-full rounded-xl border border-[#23232a] dark:border-[#2f2f38] bg-[#15151a] dark:bg-[#15151a] px-3 py-2 text-sm text-[#ffffff] dark:text-white"
              >
                <option value={1}>Innings 1</option>
                <option value={2}>Innings 2</option>
              </select>
            </div>
            <div>
              <label htmlFor="pred-over" className="block text-xs font-semibold text-[#aaaaaa] dark:text-[#aaaaaa] mb-1">
                Over #
              </label>
              <input
                id="pred-over"
                type="number"
                min={1}
                max={20}
                value={over}
                onChange={(e) => setOver(Number(e.target.value))}
                className="w-full rounded-xl border border-[#23232a] dark:border-[#2f2f38] bg-[#15151a] dark:bg-[#15151a] px-3 py-2 text-sm text-[#ffffff] dark:text-white tabular-nums"
              />
            </div>
          </div>

          {/* Figma vertical option rows */}
          <div role="radiogroup" aria-label="Run bucket" className="space-y-2.5">
            {BUCKETS.map((b) => {
              const selected = bucket === b.id
              return (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setBucket(b.id)}
                  className={`w-full rounded-lg border px-4 py-3 flex items-center justify-between text-sm transition cursor-pointer ${
                    selected
                      ? 'bg-[#0b214d] dark:bg-[#15151a] border-[#23232a] dark:border-[#2f2f38] text-[#689df6] dark:text-[#689df6] font-bold'
                      : 'bg-white dark:bg-[#0f0f13] border-[#23232a] dark:border-[#23232a] text-[#ffffff] dark:text-white hover:bg-[#15151a] dark:hover:bg-[#15151a] font-medium'
                  }`}
                >
                  <span>{b.label}</span>
                  {selected && (
                    <span className="font-mono-label text-[10px] font-semibold uppercase tracking-wider">
                      YOUR PICK
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <button
            type="submit"
            disabled={submitting || isLocked}
            className={`w-full rounded-xl py-2.5 text-sm font-semibold transition ${
              isLocked
                ? 'bg-[#15151a] dark:bg-[#15151a] text-[#aaaaaa] dark:text-[#aaaaaa] cursor-not-allowed'
                : 'bg-[#1250c4] hover:bg-[#1250c4] disabled:opacity-60 text-white cursor-pointer'
            }`}
          >
            {isLocked
              ? 'Entry closed'
              : submitting
                ? 'Submitting...'
                : `Lock in pick (${bucket})`}
          </button>

          {isLocked && (
            <p className="text-xs text-center text-[#aaaaaa] dark:text-[#aaaaaa]">
              All overs in this game have started or completed, so entries are locked.
            </p>
          )}
        </form>
      </div>

      {/* Right sidebar (345px exact Figma width): Your picks */}
      <div className="rounded-[12px] border border-[#23232a] dark:border-[#23232a] bg-white dark:bg-[#0f0f13] px-[18px] py-[17px]">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-bold text-[#ffffff] dark:text-white">Your picks</h3>
          <span className="font-mono-label text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#0b214d] dark:bg-[#15151a] text-[#689df6] dark:text-[#689df6]">
            GAME #{gameNo}
          </span>
        </div>

        {loading ? (
          <div className="text-xs text-[#aaaaaa]">Loading picks...</div>
        ) : !data?.predictions?.length ? (
          <p className="text-sm text-[#aaaaaa] dark:text-[#aaaaaa]">
            No predictions yet for this game.
          </p>
        ) : (
          <ul className="divide-y divide-[#23232a] dark:divide-[#23232a]">
            {data.predictions.map((p) => (
              <li key={p.id} className="py-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#ffffff] dark:text-white">
                    Over {p.over} · {p.bucket} runs
                  </div>
                  <div className="text-xs text-[#aaaaaa] dark:text-[#aaaaaa]">
                    {p.points == null
                      ? `Innings ${p.innings} · Result pending until over ends.`
                      : `Innings ${p.innings} · Scored`}
                  </div>
                </div>
                <span
                  className={`font-mono-label text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 ${
                    p.points == null
                      ? 'bg-[#faf2dd] text-[#745d29]'
                      : 'bg-[#1250c4]/15 text-[#689df6]'
                  }`}
                >
                  {p.points == null ? 'PENDING' : `${p.points} PTS`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
