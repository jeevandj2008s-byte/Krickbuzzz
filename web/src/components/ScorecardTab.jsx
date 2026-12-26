import { useMemo, useState } from 'react'
import TeamBadge from './TeamBadge'
import SlidingFilterBar from './SlidingFilterBar'

function formatOvers(legalBalls) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`
}

function buildInningsStats(balls, inningsNo) {
  const innBalls = (balls || [])
    .filter((b) => b.innings === inningsNo)
    .sort((a, b) => a.seq - b.seq)

  const batters = new Map()
  const bowlers = new Map()
  const bowlerOvers = new Map() // `${bowler}-${over}` -> { legal, runs }

  let extrasTotal = 0
  let wides = 0
  let noballs = 0
  let totalRuns = 0
  let totalWickets = 0
  let totalLegal = 0

  for (const b of innBalls) {
    const batName = b.batter || 'Batter'
    const bowlName = b.bowler || 'Bowler'
    const runsBat = Number(b.runs_bat || 0)
    const ext = Number(b.extras || 0)
    const ballRuns = runsBat + ext
    const isWide = b.extra_type === 'wide'
    const isNoBall = b.extra_type === 'noball'
    const isLegal = b.is_legal !== undefined ? Boolean(b.is_legal) : !isWide && !isNoBall

    totalRuns += ballRuns
    extrasTotal += ext
    if (isWide) wides += ext || 1
    if (isNoBall) noballs += ext || 1
    if (isLegal) totalLegal += 1
    if (b.wicket) totalWickets += 1

    // Batting row
    if (!batters.has(batName)) {
      batters.set(batName, {
        name: batName,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        dismissal: 'not out',
      })
    }
    const bat = batters.get(batName)
    bat.runs += runsBat
    if (!isWide) bat.balls += 1
    if (runsBat === 4) bat.fours += 1
    if (runsBat === 6) bat.sixes += 1
    if (b.wicket) {
      bat.out = true
      const kind = b.wicket_type ? String(b.wicket_type).toLowerCase() : 'out'
      bat.dismissal = kind === 'bowled' ? `b ${bowlName}` : kind === 'lbw' ? `lbw b ${bowlName}` : `${kind} b ${bowlName}`
    }

    // Bowling row
    if (!bowlers.has(bowlName)) {
      bowlers.set(bowlName, {
        name: bowlName,
        legalBalls: 0,
        maidens: 0,
        runs: 0,
        wickets: 0,
      })
    }
    const bowl = bowlers.get(bowlName)
    bowl.runs += ballRuns
    if (isLegal) bowl.legalBalls += 1
    if (b.wicket) bowl.wickets += 1

    const ovKey = `${bowlName}::${b.over}`
    if (!bowlerOvers.has(ovKey)) bowlerOvers.set(ovKey, { name: bowlName, legal: 0, runs: 0 })
    const ov = bowlerOvers.get(ovKey)
    if (isLegal) ov.legal += 1
    ov.runs += ballRuns
  }

  for (const ov of bowlerOvers.values()) {
    if (ov.legal >= 6 && ov.runs === 0 && bowlers.has(ov.name)) {
      bowlers.get(ov.name).maidens += 1
    }
  }

  return {
    batters: Array.from(batters.values()),
    bowlers: Array.from(bowlers.values()),
    extrasTotal,
    wides,
    noballs,
    totalRuns,
    totalWickets,
    totalLegal,
    runRate: totalLegal > 0 ? (totalRuns / (totalLegal / 6)).toFixed(2) : '0.00',
    hasBalls: innBalls.length > 0,
  }
}

export default function ScorecardTab({ scoreboard, latestBall, balls = [] }) {
  const sb = scoreboard
  const activeInn = sb?.current_innings || 1
  const [selectedInn, setSelectedInn] = useState(null)
  const viewingInn = selectedInn ?? activeInn

  const inn1Stats = useMemo(() => buildInningsStats(balls, 1), [balls])
  const inn2Stats = useMemo(() => buildInningsStats(balls, 2), [balls])
  const currentStats = viewingInn === 2 ? inn2Stats : inn1Stats

  if (!sb) {
    return (
      <div className="glass-surface rounded-2xl p-6 text-sm text-[#aaaaaa]">
        Loading scorecard...
      </div>
    )
  }

  const outcomeLabel = (ball) => {
    if (!ball) return ''
    if (ball.wicket) return 'WICKET'
    if (ball.runs_bat === 6) return 'SIX'
    if (ball.runs_bat === 4) return 'FOUR'
    if (ball.extra_type === 'wide') return 'WIDE'
    if (ball.extra_type === 'noball') return 'NO BALL'
    if (ball.total_runs === 0) return 'DOT'
    return `${ball.total_runs} RUN${ball.total_runs === 1 ? '' : 'S'}`
  }

  const inn1 = sb.innings_1
  const inn2 = sb.innings_2
  const hasInn2 = inn2?.legal_balls > 0 || sb.current_innings === 2 || inn2Stats.hasBalls
  const viewingTeam = viewingInn === 2 ? sb.team_b : sb.team_a
  const bowlingTeam = viewingInn === 2 ? sb.team_a : sb.team_b

  const innTabs = hasInn2
    ? [
        { id: '1', label: `${sb.team_a} (Inn 1)` },
        { id: '2', label: `${sb.team_b} (Inn 2)` },
      ]
    : [{ id: '1', label: `${sb.team_a} (Inn 1)` }]

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
      {/* Left main column: Proper tabular scorecards */}
      <div className="space-y-4 min-w-0">
        {/* Match Summary Table */}
        <div className="glass-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono-label text-[10px] font-semibold uppercase tracking-[0.12em] text-[#689df6]">
                MATCH SUMMARY
              </div>
              <h3 className="text-base font-bold text-white mt-0.5">Innings Totals</h3>
            </div>
            <span className="font-mono-label text-[10px] uppercase text-[#aaaaaa]">
              {sb.overs_per_innings} overs per side
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-white/[0.04] border-b border-white/10 text-[10px] font-mono-label font-semibold uppercase tracking-wider text-[#aaaaaa]">
                  <th className="py-2.5 pl-5 pr-3 text-left">Team</th>
                  <th className="py-2.5 px-3 text-left hidden sm:table-cell">Status</th>
                  <th className="py-2.5 px-3 text-right">Score</th>
                  <th className="py-2.5 px-3 text-right">Overs</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Run Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                <tr className="hover:bg-white/[0.03] transition-colors">
                  <td className="py-3.5 pl-5 pr-3">
                    <div className="flex items-center gap-2.5">
                      <TeamBadge team={sb.team_a} size={24} />
                      <span className="font-bold text-white">{sb.team_a}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-xs text-[#aaaaaa] hidden sm:table-cell">
                    {inn1.is_complete ? 'Innings complete' : sb.current_innings === 1 ? 'Batting now' : 'Completed'}
                  </td>
                  <td className="py-3.5 px-3 text-right font-extrabold text-white tabular-nums">
                    {inn1.runs}/{inn1.wickets}
                  </td>
                  <td className="py-3.5 px-3 text-right text-[#aaaaaa] tabular-nums">{inn1.overs}</td>
                  <td className="py-3.5 pl-3 pr-5 text-right text-[#689df6] font-semibold tabular-nums">
                    {inn1.legal_balls > 0 ? (inn1.runs / (inn1.legal_balls / 6)).toFixed(2) : '0.00'}
                  </td>
                </tr>

                <tr className="hover:bg-white/[0.03] transition-colors">
                  <td className="py-3.5 pl-5 pr-3">
                    <div className="flex items-center gap-2.5">
                      <TeamBadge team={sb.team_b} size={24} />
                      <span className="font-bold text-white">{sb.team_b}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-xs text-[#aaaaaa] hidden sm:table-cell">
                    {sb.current_innings === 2 && sb.status !== 'completed'
                      ? 'Batting now'
                      : inn2.is_complete
                        ? 'Innings complete'
                        : 'Yet to bat'}
                  </td>
                  <td className="py-3.5 px-3 text-right font-extrabold text-white tabular-nums">
                    {inn2.legal_balls > 0 || sb.current_innings === 2 ? `${inn2.runs}/${inn2.wickets}` : '—'}
                  </td>
                  <td className="py-3.5 px-3 text-right text-[#aaaaaa] tabular-nums">
                    {inn2.legal_balls > 0 || sb.current_innings === 2 ? inn2.overs : '—'}
                  </td>
                  <td className="py-3.5 pl-3 pr-5 text-right text-[#689df6] font-semibold tabular-nums">
                    {inn2.legal_balls > 0 ? (inn2.runs / (inn2.legal_balls / 6)).toFixed(2) : '—'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Innings selector bar */}
        {hasInn2 && (
          <div className="flex items-center justify-between gap-2">
            <SlidingFilterBar
              items={innTabs}
              value={String(viewingInn)}
              onChange={(val) => setSelectedInn(Number(val))}
              ariaLabel="Select innings scorecard"
            />
          </div>
        )}

        {/* Full Batting Table */}
        <div className="glass-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <TeamBadge team={viewingTeam} size={22} />
              <div>
                <h3 className="text-base font-bold text-white leading-tight">
                  {viewingTeam} Batting
                </h3>
                <p className="text-[11px] text-[#aaaaaa]">Innings {viewingInn} player breakdown</p>
              </div>
            </div>
            <span className="font-mono-label text-xs font-bold text-white tabular-nums">
              {currentStats.totalRuns}/{currentStats.totalWickets}{' '}
              <span className="text-[#aaaaaa] font-normal">({formatOvers(currentStats.totalLegal)} ov)</span>
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[440px]">
              <thead>
                <tr className="bg-white/[0.04] border-b border-white/10 text-[10px] font-mono-label font-semibold uppercase tracking-wider text-[#aaaaaa]">
                  <th className="py-2.5 pl-5 pr-3 text-left">Batter</th>
                  <th className="py-2.5 px-2.5 text-left">Dismissal</th>
                  <th className="py-2.5 px-2.5 text-right text-white">R</th>
                  <th className="py-2.5 px-2.5 text-right">B</th>
                  <th className="py-2.5 px-2.5 text-right">4s</th>
                  <th className="py-2.5 px-2.5 text-right">6s</th>
                  <th className="py-2.5 pl-2.5 pr-5 text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {currentStats.batters.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 px-5 text-center text-xs text-[#aaaaaa]">
                      No batting stats yet for Innings {viewingInn}.
                    </td>
                  </tr>
                ) : (
                  currentStats.batters.map((bat) => {
                    const isActive =
                      viewingInn === sb.current_innings &&
                      sb.status !== 'completed' &&
                      (bat.name === sb.striker || bat.name === sb.non_striker) &&
                      !bat.out
                    const sr = bat.balls > 0 ? ((bat.runs / bat.balls) * 100).toFixed(1) : '0.0'
                    return (
                      <tr key={bat.name} className="hover:bg-white/[0.03] transition-colors">
                        <td className="py-3 pl-5 pr-3 font-semibold text-white whitespace-nowrap">
                          {bat.name}
                          {isActive && bat.name === sb.striker && (
                            <span className="ml-1 text-[#689df6]" title="On strike">*</span>
                          )}
                        </td>
                        <td className="py-3 px-2.5 text-xs text-[#aaaaaa] whitespace-nowrap">
                          {bat.out ? bat.dismissal : isActive ? 'batting' : 'not out'}
                        </td>
                        <td className="py-3 px-2.5 text-right font-extrabold text-white tabular-nums">
                          {bat.runs}
                        </td>
                        <td className="py-3 px-2.5 text-right text-[#aaaaaa] tabular-nums">
                          {bat.balls}
                        </td>
                        <td className="py-3 px-2.5 text-right text-[#aaaaaa] tabular-nums">
                          {bat.fours}
                        </td>
                        <td className="py-3 px-2.5 text-right text-[#aaaaaa] tabular-nums">
                          {bat.sixes}
                        </td>
                        <td className="py-3 pl-2.5 pr-5 text-right text-[#aaaaaa] tabular-nums">
                          {sr}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
              <tfoot className="bg-white/[0.03] border-t border-white/10 text-xs tabular-nums">
                <tr>
                  <td colSpan={2} className="py-2.5 pl-5 pr-3 text-[#aaaaaa]">
                    Extras{' '}
                    <span className="text-[11px] text-[#777780]">
                      (w {currentStats.wides}, nb {currentStats.noballs})
                    </span>
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-bold text-white">
                    {currentStats.extrasTotal}
                  </td>
                  <td colSpan={4} />
                </tr>
                <tr className="border-t border-white/[0.06] text-sm">
                  <td colSpan={2} className="py-3 pl-5 pr-3 font-bold text-white">
                    Total
                  </td>
                  <td colSpan={5} className="py-3 pl-2.5 pr-5 text-right font-extrabold text-white">
                    {currentStats.totalRuns}/{currentStats.totalWickets}{' '}
                    <span className="text-xs font-normal text-[#aaaaaa]">
                      ({formatOvers(currentStats.totalLegal)} ov, RR {currentStats.runRate})
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Full Bowling Table */}
        <div className="glass-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <TeamBadge team={bowlingTeam} size={22} />
              <div>
                <h3 className="text-base font-bold text-white leading-tight">
                  {bowlingTeam} Bowling
                </h3>
                <p className="text-[11px] text-[#aaaaaa]">Overs, maidens, runs, wickets &amp; economy</p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[380px]">
              <thead>
                <tr className="bg-white/[0.04] border-b border-white/10 text-[10px] font-mono-label font-semibold uppercase tracking-wider text-[#aaaaaa]">
                  <th className="py-2.5 pl-5 pr-3 text-left">Bowler</th>
                  <th className="py-2.5 px-2.5 text-right">O</th>
                  <th className="py-2.5 px-2.5 text-right">M</th>
                  <th className="py-2.5 px-2.5 text-right">R</th>
                  <th className="py-2.5 px-2.5 text-right text-white">W</th>
                  <th className="py-2.5 pl-2.5 pr-5 text-right">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {currentStats.bowlers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 px-5 text-center text-xs text-[#aaaaaa]">
                      No bowling stats yet for Innings {viewingInn}.
                    </td>
                  </tr>
                ) : (
                  currentStats.bowlers.map((bw) => {
                    const isCurrent =
                      viewingInn === sb.current_innings &&
                      sb.status !== 'completed' &&
                      bw.name === sb.bowler
                    const econ = bw.legalBalls > 0 ? (bw.runs / (bw.legalBalls / 6)).toFixed(2) : '0.00'
                    return (
                      <tr key={bw.name} className="hover:bg-white/[0.03] transition-colors">
                        <td className="py-3 pl-5 pr-3 font-semibold text-white whitespace-nowrap">
                          <span className="inline-flex items-center gap-2">
                            {bw.name}
                            {isCurrent && (
                              <span className="size-1.5 rounded-full bg-[#1250c4]" title="Current bowler" />
                            )}
                          </span>
                        </td>
                        <td className="py-3 px-2.5 text-right text-[#aaaaaa] tabular-nums">
                          {formatOvers(bw.legalBalls)}
                        </td>
                        <td className="py-3 px-2.5 text-right text-[#aaaaaa] tabular-nums">
                          {bw.maidens}
                        </td>
                        <td className="py-3 px-2.5 text-right text-[#aaaaaa] tabular-nums">
                          {bw.runs}
                        </td>
                        <td className={`py-3 px-2.5 text-right font-extrabold tabular-nums ${bw.wickets > 0 ? 'text-[#f2a2b0]' : 'text-white'}`}>
                          {bw.wickets}
                        </td>
                        <td className="py-3 pl-2.5 pr-5 text-right text-[#689df6] font-semibold tabular-nums">
                          {econ}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right sidebar: Latest delivery + On the field + Chase at a glance */}
      <div className="space-y-4">
        <div className="glass-surface rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-base font-bold text-white">Latest delivery</h3>
            {latestBall && (
              <span className="font-mono-label text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#0b214d] text-[#689df6] tabular-nums">
                {latestBall.over}.{latestBall.ball_in_over} · {outcomeLabel(latestBall)}
              </span>
            )}
          </div>
          {latestBall ? (
            <>
              <div className="text-sm font-bold text-white">
                {latestBall.bowler} to {latestBall.batter}
              </div>
              <p className="text-xs text-[#aaaaaa] mt-1 leading-relaxed">
                {latestBall.commentary || 'Delivery completed.'}
              </p>
            </>
          ) : (
            <p className="text-xs text-[#aaaaaa]">Waiting for the first ball...</p>
          )}
        </div>

        <div className="glass-surface rounded-2xl p-5">
          <h3 className="text-base font-bold text-white mb-3">On the field</h3>
          <dl className="divide-y divide-white/[0.06] text-sm">
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-[#aaaaaa]">Striker</dt>
              <dd className="font-semibold text-white">{sb.striker || '—'}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-[#aaaaaa]">Non-striker</dt>
              <dd className="font-semibold text-white">{sb.non_striker || '—'}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-[#aaaaaa]">Bowler</dt>
              <dd className="font-semibold text-white">{sb.bowler || '—'}</dd>
            </div>
          </dl>
        </div>

        <div className="glass-surface rounded-2xl p-5">
          <h3 className="text-base font-bold text-white mb-3">Chase at a glance</h3>
          <dl className="divide-y divide-white/[0.06] text-sm tabular-nums">
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-[#aaaaaa]">Target</dt>
              <dd className="font-bold text-white">{sb.target ?? 'TBD'}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-[#aaaaaa]">Current rate</dt>
              <dd className="font-bold text-[#689df6]">{Number(sb.run_rate).toFixed(2)}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-[#aaaaaa]">Required rate</dt>
              <dd className="font-bold text-white">
                {sb.required_rate != null ? Number(sb.required_rate).toFixed(2) : '—'}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  )
}
