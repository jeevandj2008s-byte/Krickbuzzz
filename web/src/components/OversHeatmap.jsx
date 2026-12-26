import { useMemo, useState } from 'react'

const TOTAL_COL = 6 // virtual 7th column for the over total (mirrors YEAR=12 in ReturnsCalendar)

function getCellStyle(slot) {
  if (!slot || slot.balls.length === 0) {
    return 'bg-[#15151a] dark:bg-[#15151a] text-[#aaaaaa] border border-dashed border-[#23232a] dark:border-[#23232a]'
  }
  if (slot.hasWicket) {
    return 'bg-[#f8e7ea] dark:bg-red-950/70 text-[#883b49] dark:text-red-200 border border-[#f0cbd2] dark:border-red-800'
  }
  if (slot.runs >= 6) {
    return 'bg-[#1250c4] text-white border border-[#1250c4]'
  }
  if (slot.runs >= 4) {
    return 'bg-[#1250c4] text-white border border-[#0d3f9e]'
  }
  if (slot.runs >= 2) {
    return 'bg-[#153a7a] dark:bg-[#0b214d] text-[#689df6] dark:text-[#689df6] border border-[#1250c4] dark:border-[#1250c4]'
  }
  if (slot.runs === 1) {
    return 'bg-[#0b214d] dark:bg-[#15151a] text-[#689df6] dark:text-[#689df6] border border-[#23232a] dark:border-[#2f2f38]'
  }
  return 'bg-[#15151a] dark:bg-[#15151a] text-[#aaaaaa] dark:text-[#aaaaaa] border border-[#23232a] dark:border-[#23232a]'
}

function slotLabel(slot) {
  if (!slot || slot.balls.length === 0) return '·'
  if (slot.hasWicket) return slot.runs > 0 ? `${slot.runs}W` : 'W'
  return String(slot.runs)
}

export default function OversHeatmap({ balls, scoreboard }) {
  const activeInnDefault = scoreboard?.current_innings || 1
  const [selectedInn, setSelectedInn] = useState(null)
  const innings = selectedInn ?? activeInnDefault

  const [hover, setHover] = useState(null) // { r: overIdx, c: 0..5 | TOTAL_COL }
  const [selection, setSelection] = useState(null) // { start: {r,c}, end?: {r,c} }

  const { rows, maxOvers, hasInn2 } = useMemo(() => {
    const oversLimit = scoreboard?.overs_per_innings || 5
    const inn2Exists = (balls || []).some((b) => b.innings === 2) || scoreboard?.current_innings === 2
    const innBalls = (balls || [])
      .filter((b) => b.innings === innings)
      .sort((a, b) => a.seq - b.seq)

    const highestOver = innBalls.reduce((m, b) => Math.max(m, b.over), 0)
    const count = Math.max(oversLimit, highestOver)

    let runningRuns = 0
    let runningWickets = 0
    const built = []

    for (let overNo = 1; overNo <= count; overNo++) {
      const oBalls = innBalls.filter((b) => b.over === overNo)
      // Group balls into 6 visual slots (1..6); extras attach to the slot where they were bowled
      const slots = Array.from({ length: 6 }, (_, idx) => ({
        slotNo: idx + 1,
        balls: [],
        runs: 0,
        extras: 0,
        wickets: 0,
        hasWicket: false,
      }))

      for (const b of oBalls) {
        const sIdx = Math.max(0, Math.min(5, (b.ball_in_over || 1) - 1))
        const slot = slots[sIdx]
        slot.balls.push(b)
        slot.runs += b.runs_bat + b.extras
        slot.extras += b.extras
        if (b.wicket) {
          slot.wickets += 1
          slot.hasWicket = true
        }
      }

      const overRuns = oBalls.reduce((sum, b) => sum + b.runs_bat + b.extras, 0)
      const overWickets = oBalls.reduce((sum, b) => sum + (b.wicket ? 1 : 0), 0)
      const overExtras = oBalls.reduce((sum, b) => sum + b.extras, 0)
      const started = oBalls.length > 0
      if (started) {
        runningRuns += overRuns
        runningWickets += overWickets
      }

      built.push({
        overNo,
        slots,
        runs: overRuns,
        wickets: overWickets,
        extras: overExtras,
        started,
        runningRuns: started ? runningRuns : null,
        runningWickets: started ? runningWickets : null,
      })
    }

    return { rows: built, maxOvers: count, hasInn2: inn2Exists }
  }, [balls, scoreboard, innings])

  const pinned = selection?.start ?? null
  const spanEnd = selection?.end ?? null
  const hot = hover ?? spanEnd ?? pinned
  const tip = spanEnd ?? hover ?? pinned

  const ci = (cell) => cell.r * 6 + cell.c
  const same = (a, r, c) => a?.r === r && a?.c === c

  const anchored = pinned !== null && pinned.c !== TOTAL_COL
  const spanTo = spanEnd ?? (anchored && hover && hover.c !== TOTAL_COL ? hover : null)
  const ballSpan =
    anchored && pinned
      ? spanTo
        ? { lo: Math.min(ci(pinned), ci(spanTo)), hi: Math.max(ci(pinned), ci(spanTo)) }
        : { lo: ci(pinned), hi: ci(pinned) }
      : null

  const overAnchored = pinned !== null && pinned.c === TOTAL_COL
  const overTo = spanEnd ?? (overAnchored && hover && hover.c === TOTAL_COL ? hover : null)
  const overSpan =
    overAnchored && pinned
      ? { lo: Math.min(pinned.r, (overTo ?? pinned).r), hi: Math.max(pinned.r, (overTo ?? pinned).r) }
      : null

  const sweepRow = !overAnchored && hot?.c === TOTAL_COL ? hot.r : null

  function handleCellClick(r, c) {
    if (spanEnd || same(pinned, r, c)) {
      setSelection(null)
    } else if (pinned && (pinned.c === TOTAL_COL) === (c === TOTAL_COL)) {
      setSelection({ start: pinned, end: { r, c } })
    } else {
      setSelection({ start: { r, c } })
    }
  }

  // Compute live readout for the hovered/pinned cell or selected range
  const readout = useMemo(() => {
    if (overSpan && overSpan.lo !== overSpan.hi) {
      const slice = rows.slice(overSpan.lo, overSpan.hi + 1)
      const rSum = slice.reduce((s, o) => s + o.runs, 0)
      const wSum = slice.reduce((s, o) => s + o.wickets, 0)
      return {
        tag: `OVERS ${overSpan.lo + 1} TO ${overSpan.hi + 1}`,
        headline: `${rSum} run${rSum === 1 ? '' : 's'} · ${wSum} wicket${wSum === 1 ? '' : 's'}`,
        detail: `Added across ${slice.length} over${slice.length === 1 ? '' : 's'} in Innings ${innings}. Click anywhere to clear.`,
        isWicket: wSum > 0,
      }
    }

    if (ballSpan && ballSpan.lo !== ballSpan.hi) {
      let rSum = 0
      let wSum = 0
      let bCount = 0
      for (let idx = ballSpan.lo; idx <= ballSpan.hi; idx++) {
        const r = Math.floor(idx / 6)
        const c = idx % 6
        const slot = rows[r]?.slots[c]
        if (slot && slot.balls.length > 0) {
          rSum += slot.runs
          wSum += slot.wickets
          bCount += slot.balls.length
        }
      }
      const startOv = `${Math.floor(ballSpan.lo / 6) + 1}.${(ballSpan.lo % 6) + 1}`
      const endOv = `${Math.floor(ballSpan.hi / 6) + 1}.${(ballSpan.hi % 6) + 1}`
      return {
        tag: `BALLS ${startOv} TO ${endOv}`,
        headline: `${rSum} run${rSum === 1 ? '' : 's'} · ${wSum} wicket${wSum === 1 ? '' : 's'}`,
        detail: `${bCount} ball${bCount === 1 ? '' : 's'} added together. Click again to clear.`,
        isWicket: wSum > 0,
      }
    }

    if (!tip) return null
    const row = rows[tip.r]
    if (!row) return null

    if (tip.c === TOTAL_COL) {
      if (!row.started) {
        return {
          tag: `OVER ${row.overNo}`,
          headline: 'Not played yet',
          detail: 'This over has not started yet.',
          isWicket: false,
        }
      }
      return {
        tag: `OVER ${row.overNo} TOTAL`,
        headline: `${row.runs} run${row.runs === 1 ? '' : 's'} · ${row.wickets} wicket${row.wickets === 1 ? '' : 's'}${row.extras ? ` · ${row.extras} extra${row.extras === 1 ? '' : 's'}` : ''}`,
        detail: `Team score after Over ${row.overNo}: ${row.runningRuns} for ${row.runningWickets}.`,
        isWicket: row.wickets > 0,
      }
    }

    const slot = row.slots[tip.c]
    if (!slot || slot.balls.length === 0) {
      return {
        tag: `OVER ${row.overNo}, BALL ${tip.c + 1}`,
        headline: 'Coming up next',
        detail: 'This ball has not been bowled yet.',
        isWicket: false,
      }
    }
    const last = slot.balls[slot.balls.length - 1]
    const extraNote = slot.balls.length > 1 ? ` (includes ${slot.balls.length - 1} re-bowled ball${slot.balls.length > 2 ? 's' : ''})` : ''
    return {
      tag: `OVER ${row.overNo}, BALL ${tip.c + 1}${extraNote}`,
      headline: `${last.bowler} to ${last.batter} · ${slot.runs === 0 && !slot.hasWicket ? 'No run (dot ball)' : `${slot.runs} run${slot.runs === 1 ? '' : 's'}`}${slot.hasWicket ? ' · OUT (Wicket)' : ''}`,
      detail: last.commentary || 'Ball completed.',
      isWicket: slot.hasWicket,
    }
  }, [tip, ballSpan, overSpan, rows, innings])

  if (!scoreboard) return null

  return (
    <section
      aria-label="Over-by-over heatmap scoreboard"
      className="rounded-[12px] border border-[#23232a] dark:border-[#23232a] bg-white dark:bg-[#0f0f13] p-5 space-y-4"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setSelection(null)
      }}
    >
      {/* Header row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-mono-label text-[10px] font-semibold uppercase tracking-[0.12em] text-[#689df6] dark:text-[#689df6]">
            BALL-BY-BALL SCOREBOARD &nbsp;·&nbsp; INNINGS {innings}
          </div>
          <h2 className="text-[19px] font-bold leading-[25px] text-[#ffffff] dark:text-white mt-0.5">
            Every Ball, Over by Over
          </h2>
          <p className="text-xs text-[#aaaaaa] dark:text-[#aaaaaa] mt-0.5">
            Each row is one over (6 balls). Each box shows the runs scored on that ball, and <strong>W</strong> means a player got out.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasInn2 && (
            <div className="inline-flex rounded-[8px] border border-[#23232a] dark:border-[#2f2f38] bg-[#15151a] dark:bg-[#15151a] p-0.5">
              {[1, 2].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setSelectedInn(n)
                    setSelection(null)
                    setHover(null)
                  }}
                  className={`px-3 py-1 text-xs font-semibold rounded-[6px] transition cursor-pointer ${
                    innings === n
                      ? 'bg-[#0b214d] dark:bg-[#15151a] text-[#689df6] dark:text-[#689df6]'
                      : 'text-[#aaaaaa] dark:text-[#aaaaaa]'
                  }`}
                >
                  Innings {n}
                </button>
              ))}
            </div>
          )}

          {selection && (
            <button
              type="button"
              onClick={() => setSelection(null)}
              className="text-xs font-semibold px-2.5 py-1 rounded-[7px] bg-[#faf2dd] text-[#745d29] cursor-pointer"
            >
              Clear selection
            </button>
          )}
        </div>
      </div>

      {/* Live readout strip */}
      <div
        aria-live="polite"
        className={`rounded-[8px] border px-3.5 py-2.5 transition-colors ${
          readout?.isWicket
            ? 'bg-[#f8e7ea]/70 border-[#f0cbd2] dark:bg-red-950/30 dark:border-red-900'
            : 'bg-[#15151a] border-[#23232a] dark:bg-[#15151a] dark:border-[#23232a]'
        }`}
      >
        {readout ? (
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span className="font-mono-label text-[10px] font-semibold uppercase tracking-wider text-[#689df6] dark:text-[#689df6]">
              {readout.tag}
            </span>
            <span className={`text-sm font-bold ${readout.isWicket ? 'text-[#883b49] dark:text-red-300' : 'text-[#ffffff] dark:text-white'}`}>
              {readout.headline}
            </span>
            <span className="text-xs text-[#aaaaaa] dark:text-[#aaaaaa] truncate max-w-full">
              {readout.detail}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#aaaaaa] dark:text-[#aaaaaa]">
              Current match score:{' '}
              <strong className="text-[#ffffff] dark:text-white tabular-nums">
                {scoreboard.batting_team} {scoreboard.runs} for {scoreboard.wickets} ({scoreboard.overs} overs)
              </strong>
            </span>
            <span className="text-[#aaaaaa] dark:text-[#aaaaaa]">
              Hover or tap any box to see who bowled and what happened.
            </span>
          </div>
        )}
      </div>

      {/* Plain-English color key (always visible) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#aaaaaa] dark:text-[#aaaaaa]">
        <span className="font-semibold text-[#ffffff] dark:text-[#ffffff]">Key:</span>
        <span className="inline-flex items-center gap-1.5">
          <i className="w-3 h-3 rounded-[3px] bg-[#15151a] dark:bg-[#15151a] border border-dashed border-[#23232a] dark:border-[#23232a]" />
          Not bowled yet (·)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="w-3 h-3 rounded-[3px] bg-[#15151a] dark:bg-[#15151a] border border-[#23232a] dark:border-[#23232a]" />
          No run (0)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="w-3 h-3 rounded-[3px] bg-[#0b214d] dark:bg-[#15151a] border border-[#23232a] dark:border-[#2f2f38]" />
          1–3 runs
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="w-3 h-3 rounded-[3px] bg-[#1250c4] border border-[#0d3f9e]" />
          Four (4)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="w-3 h-3 rounded-[3px] bg-[#1250c4]" />
          Six (6)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="w-3 h-3 rounded-[3px] bg-[#f8e7ea] dark:bg-red-950/70 border border-[#f0cbd2] dark:border-red-800" />
          Out / Wicket (W)
        </span>
      </div>

      {/* Over-by-over grid: Overs (rows) × Balls 1..6 + Over total column */}
      <div className="overflow-x-auto">
        <div
          className="grid gap-1.5 items-center min-w-[320px] grid-cols-[44px_repeat(6,minmax(0,1fr))_78px] sm:grid-cols-[54px_repeat(6,minmax(0,1fr))_96px]"
          onPointerLeave={() => setHover(null)}
        >
        {/* Column headers */}
        <span className="text-right pr-1.5 font-mono-label text-[10px] font-semibold uppercase tracking-wide text-[#aaaaaa] dark:text-[#aaaaaa]">
          Over
        </span>
        {[1, 2, 3, 4, 5, 6].map((bNo, idx) => (
          <span
            key={bNo}
            className={`text-center font-mono-label text-[10px] font-semibold pb-0.5 transition-colors ${
              hot?.c === idx ? 'text-[#ffffff] dark:text-white' : 'text-[#aaaaaa] dark:text-[#aaaaaa]'
            }`}
          >
            <span className="hidden sm:inline">Ball {bNo}</span>
            <span className="sm:hidden">B{bNo}</span>
          </span>
        ))}
        <span
          className={`text-center font-mono-label text-[10px] font-semibold pb-0.5 transition-colors ${
            hot?.c === TOTAL_COL ? 'text-[#ffffff] dark:text-white' : 'text-[#aaaaaa] dark:text-[#aaaaaa]'
          }`}
        >
          <span className="hidden sm:inline">Over total</span>
          <span className="sm:hidden">Total</span>
        </span>

        {/* Rows */}
        {rows.slice(0, maxOvers).map((row, r) => {
          const rowDim =
            ballSpan
              ? r < Math.floor(ballSpan.lo / 6) || r > Math.floor(ballSpan.hi / 6)
              : overSpan
                ? r < overSpan.lo || r > overSpan.hi
                : Boolean(hot && hot.r !== r)

          return (
            <div key={row.overNo} className="contents">
              {/* Row label */}
              <span
                className={`flex items-center justify-end pr-1.5 text-[11px] font-semibold tabular-nums transition-colors ${
                  hot?.r === r ? 'text-[#689df6] dark:text-[#689df6]' : 'text-[#aaaaaa] dark:text-[#aaaaaa]'
                }`}
              >
                <span className="hidden sm:inline">Over {row.overNo}</span>
                <span className="sm:hidden">Ov {row.overNo}</span>
              </span>

              {/* 6 Ball cells */}
              {row.slots.map((slot, c) => {
                const idx = r * 6 + c
                const on = same(hot, r, c)
                const isEnd = ballSpan ? idx === ballSpan.lo || idx === ballSpan.hi : same(pinned, r, c)
                const dim = ballSpan
                  ? idx < ballSpan.lo || idx > ballSpan.hi
                  : overSpan
                    ? r < overSpan.lo || r > overSpan.hi
                    : Boolean(hot && !on && hot.r !== r && hot.c !== c)

                return (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Over ${row.overNo} ball ${c + 1}: ${slot.balls.length === 0 ? 'not bowled yet' : `${slot.runs} run${slot.runs === 1 ? '' : 's'}${slot.hasWicket ? ', wicket' : ''}`}`}
                    aria-pressed={isEnd}
                    onPointerEnter={() => setHover({ r, c })}
                    onFocus={() => setHover({ r, c })}
                    onBlur={() => setHover(null)}
                    onClick={() => handleCellClick(r, c)}
                    className={`h-9 sm:h-10 rounded-[6px] font-mono-label text-xs font-bold tabular-nums flex items-center justify-center transition-all duration-150 cursor-pointer ${getCellStyle(
                      slot,
                    )} ${isEnd ? 'ring-2 ring-[#ffffff] dark:ring-white z-10' : ''} ${
                      on ? 'scale-105 z-10 shadow-sm' : ''
                    } ${sweepRow === r ? 'animate-cell-sweep' : ''}`}
                    style={{
                      opacity: dim ? 0.32 : 1,
                      animationDelay: sweepRow === r ? `${c * 35}ms` : undefined,
                    }}
                  >
                    {slotLabel(slot)}
                  </button>
                )
              })}

              {/* Over Total cell */}
              <button
                type="button"
                aria-label={`Over ${row.overNo} total: ${row.started ? `${row.runs} runs, ${row.wickets} wickets, team score ${row.runningRuns} for ${row.runningWickets}` : 'not started yet'}`}
                aria-pressed={overSpan ? r === overSpan.lo || r === overSpan.hi : same(pinned, r, TOTAL_COL)}
                onPointerEnter={() => setHover({ r, c: TOTAL_COL })}
                onFocus={() => setHover({ r, c: TOTAL_COL })}
                onBlur={() => setHover(null)}
                onClick={() => handleCellClick(r, TOTAL_COL)}
                className={`h-9 sm:h-10 rounded-[6px] px-1 text-[11px] font-semibold tabular-nums flex flex-col items-center justify-center leading-tight border transition-all duration-150 cursor-pointer ${
                  row.started
                    ? 'bg-[#0b214d]/70 dark:bg-[#15151a] border-[#23232a] dark:border-[#2f2f38] text-[#ffffff] dark:text-white'
                    : 'bg-[#15151a] dark:bg-[#15151a] border-[#23232a] dark:border-[#23232a] text-[#aaaaaa]'
                } ${
                  (overSpan ? r === overSpan.lo || r === overSpan.hi : same(pinned, r, TOTAL_COL))
                    ? 'ring-2 ring-[#ffffff] dark:ring-white'
                    : ''
                }`}
                style={{ opacity: rowDim ? 0.32 : 1 }}
              >
                {row.started ? (
                  <>
                    <span>
                      {row.runs} run{row.runs === 1 ? '' : 's'}
                      {row.wickets > 0 ? ` · ${row.wickets}W` : ''}
                    </span>
                    <span className="font-mono-label text-[9px] text-[#aaaaaa] dark:text-[#aaaaaa]">
                      Score {row.runningRuns}/{row.runningWickets}
                    </span>
                  </>
                ) : (
                  <span>—</span>
                )}
              </button>
            </div>
          )
        })}
        </div>
      </div>

      <p className="text-[11px] text-[#aaaaaa] dark:text-[#aaaaaa]">
        Tip: Click any two balls (or two over totals) to add up all the runs and wickets between them. Press <kbd className="font-mono-label px-1 py-0.5 rounded bg-[#15151a] dark:bg-[#15151a] border border-[#23232a] dark:border-[#2f2f38] text-[10px]">Esc</kbd> to clear.
      </p>
    </section>
  )
}
