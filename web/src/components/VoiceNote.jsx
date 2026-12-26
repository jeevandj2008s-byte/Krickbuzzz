import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const BARS = 56
const SAMPLE_MS = 90
const BAR_STEP = 5 // 3px bar + 2px gap
const SMOOTHING = 0.6

function emptyWave() {
  return Array.from({ length: BARS }, (_, id) => ({ id, value: 0 }))
}

function formatClock(ms) {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/**
 * Animated VoiceNote control inspired by beui.dev/components/agents/voice-note.
 * Renders a circular mic trigger that springs open into a full-width recording
 * bar (discard, pulsing timer, live scrolling waveform, send) and folds back
 * into the mic with a brief confirmation check on send.
 *
 * Pure React + CSS (zero extra dependencies) using Krikbuzz Live design tokens.
 */
export default function VoiceNote({
  levelRef,
  recording,
  sent = false,
  onRecordStart,
  onDiscard,
  onSend,
  maxDuration,
  disabled = false,
  inlineTrigger = false,
  triggerRef,
}) {
  const [barMounted, setBarMounted] = useState(false)
  const [barOpen, setBarOpen] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [samples, setSamples] = useState(emptyWave)

  const sampleId = useRef(BARS)
  const smoothed = useRef(0)
  const startedAt = useRef(0)
  const stripRef = useRef(null)
  const localMicRef = useRef(null)
  const sendRef = useRef(null)
  const foldTimer = useRef(null)
  const wasRecording = useRef(false)

  const micRef = triggerRef || localMicRef

  const latest = useRef({ levelRef, onSend, onDiscard, maxDuration })
  useLayoutEffect(() => {
    latest.current = { levelRef, onSend, onDiscard, maxDuration }
  })

  // React to controlled `recording` changes (including external error stops)
  useEffect(() => {
    if (recording && !wasRecording.current) {
      window.clearTimeout(foldTimer.current)
      startedAt.current = performance.now()
      setElapsed(0)
      setSamples(emptyWave())
      smoothed.current = 0
      setBarMounted(true)
      // Trigger opening transition on next frame so clip-path animates smoothly
      const raf = window.requestAnimationFrame(() => {
        setBarOpen(true)
        sendRef.current?.focus({ preventScroll: true })
      })
      wasRecording.current = true
      return () => window.cancelAnimationFrame(raf)
    }

    if (!recording && wasRecording.current) {
      wasRecording.current = false
      setBarOpen(false)
      const reduce =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      window.clearTimeout(foldTimer.current)
      foldTimer.current = window.setTimeout(
        () => {
          setBarMounted(false)
          micRef.current?.focus({ preventScroll: true })
        },
        reduce ? 140 : 420,
      )
    }
  }, [recording, micRef])

  // Rolling waveform + timer loop
  useEffect(() => {
    if (!recording) return
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    const timer = window.setInterval(() => {
      const refVal = latest.current.levelRef?.current
      const raw =
        typeof refVal === 'number' && Number.isFinite(refVal) && refVal > 0
          ? refVal
          : 0.12 + Math.random() * 0.16

      const clamped = Math.max(0, Math.min(1, raw))
      smoothed.current += (clamped - smoothed.current) * SMOOTHING
      const id = sampleId.current++
      setSamples((curr) => [...curr.slice(1), { id, value: smoothed.current }])

      if (!reduce && stripRef.current) {
        stripRef.current.style.transition = 'none'
        stripRef.current.style.transform = `translateX(${BAR_STEP}px)`
        // Force reflow so the linear slide resets smoothly every tick
        void stripRef.current.offsetWidth
        stripRef.current.style.transition = `transform ${SAMPLE_MS}ms linear`
        stripRef.current.style.transform = 'translateX(0px)'
      }

      const now = performance.now() - startedAt.current
      setElapsed(now)
      const limit = latest.current.maxDuration
      if (limit !== undefined && now >= limit * 1000) {
        latest.current.onSend?.(now)
      }
    }, SAMPLE_MS)

    return () => window.clearInterval(timer)
  }, [recording])

  useEffect(() => {
    return () => {
      window.clearTimeout(foldTimer.current)
    }
  }, [])

  function handleSend() {
    if (!recording) return
    onSend?.(performance.now() - startedAt.current)
  }

  function handleDiscard() {
    if (!recording) return
    onDiscard?.()
  }

  if (inlineTrigger) {
    return (
      <button
        ref={micRef}
        type="button"
        aria-label={sent ? 'Voice note sent' : 'Record voice note'}
        title={sent ? 'Sent' : 'Record voice question'}
        disabled={disabled || recording}
        onClick={() => onRecordStart?.()}
        className={`relative grid size-11 shrink-0 place-items-center rounded-full border outline-none transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50 ${
          sent
            ? 'border-[#1250c4] bg-[#1250c4]/15 text-[#689df6] dark:border-[#1250c4] dark:bg-[#15151a] dark:text-[#689df6]'
            : 'border-[#23232a] dark:border-[#2f2f38] bg-[#15151a] dark:bg-[#15151a] text-[#aaaaaa] dark:text-[#aaaaaa] hover:border-[#1250c4] hover:bg-[#0b214d] hover:text-[#689df6] dark:hover:bg-[#15151a] dark:hover:text-[#689df6]'
        }`}
      >
        {sent ? <CheckIcon /> : <MicIcon />}
      </button>
    )
  }

  return (
    <div
      data-state={recording ? 'recording' : sent ? 'sent' : 'idle'}
      className={`voice-note-overlay ${barMounted ? 'is-mounted' : 'pointer-events-none'} ${barOpen ? 'is-open' : ''}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && recording) {
          e.preventDefault()
          handleDiscard()
        }
      }}
      aria-hidden={!barMounted}
    >
      <span aria-live="polite" className="sr-only">
        {recording ? 'Recording voice question' : sent ? 'Voice question sent' : ''}
      </span>

      <div
        className={`voice-note-bar ${barOpen ? 'is-open' : ''} flex h-11 w-full items-center gap-2 rounded-full border border-[#23232a] dark:border-[#2f2f38] bg-[#15151a] dark:bg-[#15151a] px-1.5 shadow-sm`}
      >
        {/* Discard */}
        <button
          type="button"
          aria-label="Discard recording"
          title="Discard (Esc)"
          tabIndex={recording ? 0 : -1}
          onClick={handleDiscard}
          className="grid size-8 shrink-0 place-items-center rounded-full text-[#883b49] dark:text-[#f2a2b0] hover:bg-[#f8e7ea] dark:hover:bg-[#3f1d24] transition-colors cursor-pointer"
        >
          <TrashIcon />
        </button>

        {/* Live dot + elapsed clock */}
        <div className="flex shrink-0 items-center gap-1.5 pl-0.5 pr-1">
          <span
            aria-hidden="true"
            className="voice-note-dot size-2 rounded-full bg-[#c9374f]"
          />
          <span className="font-mono-label text-[11px] font-semibold tabular-nums text-[#ffffff] dark:text-[#ffffff] w-8">
            {formatClock(elapsed)}
          </span>
        </div>

        {/* Scrolling live waveform */}
        <div
          aria-hidden="true"
          className="voice-note-wave relative flex h-7 flex-1 items-center justify-end overflow-hidden"
        >
          <div
            ref={stripRef}
            className="flex h-full items-center justify-end gap-[2px] will-change-transform"
          >
            {samples.map((s) => {
              const hPct = Math.max(14, Math.min(96, Math.round(14 + s.value * 82)))
              return (
                <span
                  key={s.id}
                  style={{ height: `${hPct}%` }}
                  className="voice-note-sample w-[3px] shrink-0 rounded-full bg-[#1250c4] dark:bg-[#1250c4]"
                />
              )
            })}
          </div>
        </div>

        {/* Send */}
        <button
          ref={sendRef}
          type="button"
          aria-label="Send voice question"
          title="Send voice question"
          tabIndex={recording ? 0 : -1}
          onClick={handleSend}
          className="grid size-8 shrink-0 place-items-center rounded-full bg-[#1250c4] text-white hover:bg-[#0d3f9e] dark:bg-[#1250c4] dark:text-white transition-colors cursor-pointer"
        >
          <ArrowUpIcon />
        </button>
      </div>
    </div>
  )
}

function MicIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="voice-icon-pop"
    >
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" x2="12" y1="19" y2="22" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="voice-icon-pop"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      <line x1="10" x2="10" y1="11" y2="17" />
      <line x1="14" x2="14" y1="11" y2="17" />
    </svg>
  )
}

function ArrowUpIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5 12 7-7 7 7" />
      <path d="M12 19V5" />
    </svg>
  )
}
