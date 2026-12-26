import TeamBadge from './TeamBadge'
import { getMatchMeta } from '../data/matchExtras'

export default function LiveMatchesPanel({
  matches,
  selectedMatchId,
  onSelectMatch,
  onViewAll,
}) {
  if (!matches || matches.length === 0) return null

  return (
    <section
      aria-label="Live matches switcher"
      className="space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono-label text-[10px] font-semibold uppercase tracking-[0.12em] text-[#4da3ff]">
            LIVE MATCHES ({matches.length})
          </span>
          <span className="font-mono-label text-[9px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#faf2dd] text-[#745d29]">
            SIMULATED FEED
          </span>
        </div>
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-semibold text-[#4da3ff] hover:underline cursor-pointer"
          >
            All matches &amp; news &rarr;
          </button>
        )}
      </div>

      {/* Horizontal scroll-snap cards with circular flags */}
      <div className="flex gap-2.5 overflow-x-auto pb-1 snap-x snap-proximity">
        {matches.map((m) => {
          const active = m.id === selectedMatchId
          const sb = m.scoreboard
          const meta = getMatchMeta(m)
          const battingIsA = sb ? sb.batting_team === m.team_a : true
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMatch(m.id)}
              aria-pressed={active}
              className={`snap-start text-left shrink-0 w-[264px] sm:w-[278px] rounded-[14px] border p-3.5 transition cursor-pointer ${
                active
                  ? 'bg-[#0b0b0e] border-[#007aff]/70 text-white shadow-md'
                  : 'bg-[#0f0f13] border-[#23232a] text-white hover:border-[#007aff]/45'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span
                  className={`inline-flex items-center gap-1 font-mono-label text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                    sb?.status === 'completed'
                      ? 'bg-[#15151a] text-[#aaaaaa]'
                      : active
                        ? 'bg-[#007aff] text-white'
                        : 'bg-[#15151a] text-[#4da3ff]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      sb?.status === 'completed'
                        ? 'bg-[#aaaaaa]'
                        : active
                          ? 'bg-[#0b0b0e]'
                          : 'bg-[#007aff]'
                    }`}
                  />
                  {sb?.status === 'completed' ? 'FINAL' : 'LIVE'}
                </span>
                <span className="font-mono-label text-[9px] text-[#aaaaaa] truncate">
                  {meta.series}
                </span>
              </div>

              {/* Team rows with circular flag/crest */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <TeamBadge team={m.team_a} size={22} />
                    <span className="text-[13px] font-bold truncate">{m.team_a}</span>
                  </div>
                  {sb && (
                    <span className={`text-xs tabular-nums font-bold shrink-0 ${battingIsA ? 'text-white' : 'text-[#aaaaaa]'}`}>
                      {battingIsA
                        ? `${sb.runs}/${sb.wickets} (${sb.overs})`
                        : sb.current_innings === 2
                          ? `${sb.innings_1.runs}/${sb.innings_1.wickets}`
                          : 'Yet to bat'}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <TeamBadge team={m.team_b} size={22} />
                    <span className="text-[13px] font-bold truncate">{m.team_b}</span>
                  </div>
                  {sb && (
                    <span className={`text-xs tabular-nums font-bold shrink-0 ${!battingIsA ? 'text-white' : 'text-[#aaaaaa]'}`}>
                      {!battingIsA
                        ? `${sb.runs}/${sb.wickets} (${sb.overs})`
                        : sb.current_innings === 2
                          ? `${sb.innings_1.runs}/${sb.innings_1.wickets}`
                          : 'Yet to bat'}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-2 pt-2 border-t border-[#23232a] text-[10px] text-[#aaaaaa] truncate">
                {meta.venue}
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
