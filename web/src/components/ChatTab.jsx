import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '../api'

export default function ChatTab({ matchId, messages, scoreboard, user, onOpenLogin, onMessageSent }) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState(null)
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  async function handleSend(e) {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return
    setNotice(null)
    setSending(true)
    try {
      const res = await apiFetch(`/api/matches/${matchId}/chat`, {
        method: 'POST',
        body: JSON.stringify({ text: trimmed }),
      })
      setText('')
      if (onMessageSent && res.message) {
        onMessageSent(res.message)
      }
    } catch (err) {
      const label =
        err.status === 422
          ? `Blocked (422): ${err.message}`
          : err.status === 429
            ? `Rate limited (429): ${err.message}`
            : err.message
      setNotice(label)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_345px] gap-[20px] items-start">
      {/* Left main column: Fan room (Figma node 26:394) */}
      <div className="rounded-[12px] border border-[#23232a] dark:border-[#23232a] bg-white dark:bg-[#0f0f13] overflow-hidden flex flex-col h-[29rem]">
        <div className="px-5 py-4 border-b border-[#23232a] dark:border-[#23232a] flex items-center justify-between">
          <h3 className="text-lg font-bold text-[#ffffff] dark:text-white">Fan room</h3>
          <span className="font-mono-label text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#0d223d] dark:bg-[#15151a] text-[#4da3ff] dark:text-[#4da3ff]">
            LIVE CHAT
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {scoreboard && (
            <div className="rounded-[8px] px-[14px] py-[11px] bg-[#0d223d] dark:bg-[#15151a]">
              <div className="font-mono-label text-[10px] font-semibold uppercase tracking-wider text-[#4da3ff] dark:text-[#4da3ff] mb-1">
                MATCH UPDATE
              </div>
              <p className="text-[12px] leading-[17px] text-[#ffffff] dark:text-white">
                {scoreboard.result
                  ? scoreboard.result
                  : scoreboard.target != null && scoreboard.required_runs != null
                    ? `${scoreboard.batting_team} need ${scoreboard.required_runs} runs from ${scoreboard.balls_remaining} balls.`
                    : `${scoreboard.batting_team} are ${scoreboard.runs}/${scoreboard.wickets} after ${scoreboard.overs} overs.`}
              </p>
            </div>
          )}
          {messages.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-[#aaaaaa] dark:text-[#aaaaaa]">
              Be the first fan to talk through the match!
            </div>
          ) : (
            messages.map((m, idx) => (
              <div
                key={m.id}
                className={`rounded-lg px-4 py-2.5 ${
                  idx % 2 === 0
                    ? 'bg-[#0d223d] dark:bg-[#15151a]'
                    : 'bg-[#15151a] dark:bg-[#15151a] border border-[#23232a] dark:border-[#23232a]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs mb-0.5">
                  <span className="font-bold text-[#4da3ff] dark:text-[#4da3ff]">{m.user_name}</span>
                  {m.user_role === 'admin' && (
                    <span className="font-mono-label text-[9px] px-1.5 py-0.5 rounded bg-[#007aff] text-white font-semibold">
                      ADMIN
                    </span>
                  )}
                  <span className="ml-auto text-[10px] text-[#aaaaaa] dark:text-[#aaaaaa]">
                    {m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                  </span>
                </div>
                {/* Plain text rendering to prevent XSS */}
                <p className="text-sm text-[#ffffff] dark:text-white break-words whitespace-pre-wrap">
                  {m.text}
                </p>
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>

        {notice && (
          <div
            role="alert"
            className="mx-4 mb-2 rounded-xl bg-[#f8e7ea] border border-red-200 px-3.5 py-2 text-xs font-medium text-[#883b49]"
          >
            {notice}
          </div>
        )}

        {user ? (
          <form onSubmit={handleSend} className="p-3.5 border-t border-[#23232a] dark:border-[#23232a] flex gap-2.5">
            <label htmlFor="chat-input" className="sr-only">
              Chat message
            </label>
            <input
              id="chat-input"
              type="text"
              maxLength={300}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write a message..."
              className="flex-1 rounded-xl border border-[#23232a] dark:border-[#2f2f38] bg-[#15151a] dark:bg-[#15151a] px-3.5 py-2.5 text-sm text-[#ffffff] dark:text-white placeholder:text-[#aaaaaa]"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="px-5 py-2.5 rounded-xl bg-[#007aff] hover:bg-[#007aff] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              Send
            </button>
          </form>
        ) : (
          <div className="p-3.5 border-t border-[#23232a] dark:border-[#23232a] bg-[#15151a] dark:bg-[#030305] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#aaaaaa] dark:text-[#aaaaaa]">
              Sign in to join the conversation in the fan room.
            </span>
            <button
              type="button"
              onClick={onOpenLogin}
              className="px-4 py-1.5 rounded-[8px] bg-[#007aff] hover:bg-[#0062cc] text-white text-xs font-semibold cursor-pointer"
            >
              Sign in
            </button>
          </div>
        )}
      </div>

      {/* Right sidebar (345px exact Figma width): Room guidelines */}
      <div className="rounded-[12px] border border-[#23232a] dark:border-[#23232a] bg-white dark:bg-[#0f0f13] px-[18px] py-[17px] space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#ffffff] dark:text-white mb-2">Room guidelines</h3>
          <p className="text-sm text-[#aaaaaa] dark:text-[#aaaaaa] leading-relaxed">
            Keep it about the match and be respectful to other fans. Max 5 messages every 10 seconds. Messages are moderated before posting.
          </p>
        </div>

        <div className="pt-4 border-t border-[#23232a] dark:border-[#23232a]">
          <div className="font-mono-label text-[10px] font-semibold uppercase tracking-wider text-[#4da3ff] dark:text-[#4da3ff]">
            {scoreboard ? `${scoreboard.team_a} VS ${scoreboard.team_b}` : 'MATCH ROOM'}
          </div>
          <div className="text-sm font-semibold text-[#ffffff] dark:text-white mt-0.5">
            {scoreboard ? `Game ${String(scoreboard.game_no).padStart(2, '0')} · Innings ${scoreboard.current_innings}` : 'Live match'}
          </div>
        </div>
      </div>
    </div>
  )
}
