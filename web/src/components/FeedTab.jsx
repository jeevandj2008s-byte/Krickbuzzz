import RunsChart from './RunsChart'

function ballChip(ball) {
  if (ball.wicket) return { label: 'W', cls: 'bg-[#f8e7ea] text-[#883b49] dark:bg-red-950/70 dark:text-red-200' }
  if (ball.runs_bat === 6) return { label: '6', cls: 'bg-[#007aff] text-white' }
  if (ball.runs_bat === 4) return { label: '4', cls: 'bg-[#007aff]/15 text-[#4da3ff] dark:bg-[#0d223d] dark:text-[#4da3ff]' }
  if (ball.extra_type === 'wide') return { label: 'Wd', cls: 'bg-[#15151a] text-[#aaaaaa] dark:bg-[#15151a] dark:text-[#aaaaaa]' }
  if (ball.extra_type === 'noball') return { label: 'Nb', cls: 'bg-[#faf2dd] text-[#745d29] dark:bg-amber-950/70 dark:text-amber-200' }
  if (ball.total_runs === 0) return { label: '0', cls: 'bg-[#15151a] text-[#aaaaaa] dark:bg-[#15151a] dark:text-[#aaaaaa]' }
  return { label: String(ball.total_runs), cls: 'bg-[#15151a] text-[#aaaaaa] dark:bg-[#15151a] dark:text-white' }
}

export default function FeedTab({
  balls,
  scoreboard,
  summaries,
  replayNotice,
  onDropConnection,
}) {
  const ordered = [...balls].sort((a, b) => b.seq - a.seq)
  const latest = ordered[0] || null

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_345px] gap-[20px] items-start">
      {/* Left main column: Ball-by-ball (exact Figma node 24:2151) */}
      <div className="space-y-4">
        <div className="rounded-[12px] border border-[#23232a] dark:border-[#23232a] bg-white dark:bg-[#0f0f13] overflow-hidden">
          <div className="px-[18px] py-[13px] border-b border-[#23232a] dark:border-[#23232a] flex items-center justify-between gap-2">
            <h3 className="text-[21px] font-bold leading-[28px] text-[#ffffff] dark:text-white">
              Ball-by-ball
            </h3>
            <span className="font-mono-label text-[10px] font-semibold uppercase leading-[13px] px-[9px] py-[4px] rounded-[24px] bg-[#0d223d] dark:bg-[#15151a] text-[#4da3ff] dark:text-[#4da3ff]">
              LATEST FIRST
            </span>
          </div>

          {ordered.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#aaaaaa] dark:text-[#aaaaaa]">
              Waiting for the first delivery...
            </div>
          ) : (
            <ul aria-live="polite" className="divide-y divide-[#23232a] dark:divide-[#23232a]">
              {ordered.map((ball, idx) => {
                const chip = ballChip(ball)
                return (
                  <li
                    key={ball.seq}
                    className={`px-[17px] py-[11px] flex items-center gap-[12px] ${
                      idx === 0 ? 'bg-[#0f0f13] dark:bg-[#0f0f13]' : ''
                    } ${idx < 6 ? 'animate-rise-in' : ''}`}
                    style={idx < 6 ? { animationDelay: `${idx * 30}ms` } : undefined}
                  >
                    <span className="w-[36px] font-mono-label text-[11px] font-semibold text-[#aaaaaa] dark:text-[#aaaaaa] tabular-nums shrink-0">
                      {ball.over}.{ball.ball_in_over}
                    </span>
                    <span
                      className={`size-[30px] rounded-[6px] flex items-center justify-center text-[12px] font-bold shrink-0 ${chip.cls}`}
                    >
                      {chip.label}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] leading-[18px] font-bold text-[#ffffff] dark:text-white truncate">
                          {ball.bowler} to {ball.batter}
                        </span>
                        {idx === 0 && latest?.commentarySource?.startsWith('ai') && (
                          <span className="font-mono-label text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#007aff]/15 text-[#4da3ff]">
                            AI
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] leading-[17px] text-[#aaaaaa] dark:text-[#aaaaaa] mt-[2px]">
                        {ball.commentary || 'Delivery completed.'}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          {/* Subtle footer strip for reconnect replay verification */}
          <div className="px-[17px] py-[10px] border-t border-[#23232a] dark:border-[#23232a] bg-[#15151a] dark:bg-[#030305] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#aaaaaa] dark:text-[#aaaaaa]">
              {replayNotice ? (
                <strong className="text-[#4da3ff] dark:text-[#4da3ff]">{replayNotice}</strong>
              ) : (
                'Gap-free WebSocket replay active'
              )}
            </span>
            <button
              type="button"
              onClick={onDropConnection}
              className="text-xs font-semibold px-2.5 py-1 rounded-[7px] bg-[#faf2dd] text-[#745d29] hover:opacity-90 transition cursor-pointer"
            >
              Drop my connection
            </button>
          </div>
        </div>
      </div>

      {/* Right sidebar (345px exact Figma width): Runs per over + Innings highlights */}
      <div className="space-y-4">
        <RunsChart
          oversBreakdown={scoreboard?.overs_breakdown || []}
          innings={scoreboard?.current_innings || 1}
        />

        {summaries && summaries.length > 0 && (
          <div className="rounded-2xl border border-[#23232a] dark:border-[#23232a] bg-white dark:bg-[#0f0f13] p-5 space-y-3">
            <h3 className="text-[17px] font-bold tracking-tight text-[#ffffff] dark:text-white">
              Innings highlights
            </h3>
            {summaries.map((sum) => (
              <div key={`${sum.game_no}-${sum.innings}`} className="space-y-2">
                <div className="font-mono-label text-[10px] font-semibold uppercase tracking-wider text-[#4da3ff] dark:text-[#4da3ff]">
                  INNINGS {sum.innings}
                </div>
                {sum.highlights.map((h, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#15151a] dark:bg-[#15151a] border border-[#23232a] dark:border-[#23232a] px-3 py-2 text-xs"
                  >
                    <span className="font-bold text-[#ffffff] dark:text-white">{h.title}: </span>
                    <span className="text-[#aaaaaa] dark:text-[#aaaaaa]">{h.detail}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
