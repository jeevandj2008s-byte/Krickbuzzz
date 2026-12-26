import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

// Exact eye geometry & motion timings from the beui.dev PasswordReveal reference
const REVEAL_STEP_MS = 32
const REVEAL_SPAN_MS = 280
const HIDE_STEP_MS = 18
const HIDE_SPAN_MS = 140
const LOOK_X = 2.8
const LOOK_Y = 1.6
const LOOK_REACH = 160

const LID_UPPER_OPEN = 'M1.5 12C5 2.5 19 2.5 22.5 12'
const LID_LOWER_OPEN = 'M1.5 12C5 21.5 19 21.5 22.5 12'
const LID_SHUT = 'M1.5 12C5 17 19 17 22.5 12'
const LASHES = ['M6 15.3 4.6 17.8', 'M12 16.8v2.8', 'M18 15.3 19.4 17.8']

function caretRatio(input) {
  const len = input.value.length
  return len ? (input.selectionEnd ?? len) / len : 0
}

/**
 * PasswordReveal — zero-dependency adaptation of the beui.dev password reveal:
 * - Morphing eye lids + fanned lashes when masked
 * - Mouse-aware & caret-tracking pupil while revealed
 * - Left-to-right dot-burst -> letter-drop reveal; right-to-left squash -> dot hide
 */
export default function PasswordReveal({
  id: idProp,
  value = '',
  onChange,
  placeholder = 'Enter your password',
  autoComplete = 'current-password',
  minLength,
  maxLength,
  required,
  disabled,
  className = '',
}) {
  const generatedId = useId()
  const id = idProp || generatedId
  const [visible, setVisible] = useState(false)
  const [run, setRun] = useState(null) // { id, reveal, text }
  const [caret, setCaret] = useState(null) // { ratio, tick }
  const [pupil, setPupil] = useState({ x: 0, y: 0 })

  const inputRef = useRef(null)
  const svgRef = useRef(null)
  const lastVisibleRef = useRef(visible)

  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const trackCaret = (el) => {
    setCaret((prev) => ({ ratio: caretRatio(el), tick: (prev?.tick ?? 0) + 1 }))
  }

  useEffect(() => {
    const onSelectionChange = () => {
      const el = inputRef.current
      if (el && document.activeElement === el) trackCaret(el)
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () => document.removeEventListener('selectionchange', onSelectionChange)
  }, [])

  // Mouse-aware pupil tracking when eye is open
  useEffect(() => {
    if (!visible || reduceMotion) {
      setPupil({ x: 0, y: 0 })
      return
    }
    const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
    if (!finePointer) return

    const onMove = (e) => {
      if (e.pointerType === 'touch') return
      const box = svgRef.current?.getBoundingClientRect()
      if (!box) return
      const dx = e.clientX - (box.left + box.width / 2)
      const dy = e.clientY - (box.top + box.height / 2)
      const dist = Math.hypot(dx, dy)
      if (dist < 1) {
        setPupil({ x: 0, y: 0 })
        return
      }
      const reach = Math.min(1, dist / LOOK_REACH)
      setPupil({ x: (dx / dist) * LOOK_X * reach, y: (dy / dist) * LOOK_Y * reach })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [visible, reduceMotion])

  // Glance toward caret when typing or moving cursor inside the password field
  useEffect(() => {
    if (!visible || reduceMotion || !caret) return
    setPupil({ x: -LOOK_X + (LOOK_X - 0.6) * caret.ratio, y: 0 })
  }, [caret, visible, reduceMotion])

  // Trigger reveal/hide glyph wave
  useLayoutEffect(() => {
    if (lastVisibleRef.current === visible) return
    lastVisibleRef.current = visible
    const el = inputRef.current
    const chars = Array.from(value)
    const fits =
      el !== null &&
      el.scrollWidth <= el.clientWidth &&
      chars.every((c) => c >= ' ' && c <= '~')

    if (reduceMotion || chars.length === 0 || !fits) {
      setRun(null)
      return
    }
    setRun((prev) => ({ id: (prev?.id ?? 0) + 1, reveal: visible, text: value }))
  }, [visible, value, reduceMotion])

  // Editing cancels the wave immediately so typing stays 100% responsive
  const activeRun = run && run.text === value ? run : null

  useEffect(() => {
    if (!activeRun) return
    const totalMs = (activeRun.reveal ? REVEAL_SPAN_MS : HIDE_SPAN_MS) + 260
    const timer = window.setTimeout(() => setRun(null), totalMs)
    return () => window.clearTimeout(timer)
  }, [activeRun])

  const chars = activeRun ? Array.from(activeRun.text) : []
  const stepMs = activeRun
    ? activeRun.reveal
      ? Math.min(REVEAL_STEP_MS, REVEAL_SPAN_MS / Math.max(1, chars.length))
      : Math.min(HIDE_STEP_MS, HIDE_SPAN_MS / Math.max(1, chars.length))
    : 0

  return (
    <div className="relative w-full">
      <input
        ref={inputRef}
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => {
          onChange?.(e)
          trackCaret(e.target)
        }}
        onSelect={(e) => trackCaret(e.currentTarget)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        minLength={minLength}
        maxLength={maxLength}
        required={required}
        disabled={disabled}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className={`w-full rounded-xl border border-[#23232a] dark:border-[#2f2f38] bg-[#15151a] dark:bg-[#15151a] pl-3.5 pr-11 py-2.5 text-sm font-mono-label placeholder:font-sans placeholder:text-[#aaaaaa] transition-colors ${
          activeRun ? 'text-transparent' : 'text-[#ffffff] dark:text-white'
        } ${className}`}
      />

      {activeRun && (
        <div
          key={activeRun.id}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 right-11 flex items-center overflow-hidden pl-3.5 text-sm font-mono-label whitespace-pre text-[#ffffff] dark:text-white"
        >
          {chars.map((char, idx) => {
            const delayMs = Math.round(
              (activeRun.reveal ? idx : chars.length - 1 - idx) * stepMs,
            )
            return (
              <span key={idx} className="relative inline-block">
                <span
                  className="inline-block origin-bottom"
                  style={{
                    animation: activeRun.reveal
                      ? `pwLetterIn 220ms cubic-bezier(0.34, 1.56, 0.64, 1) ${delayMs}ms both`
                      : `pwLetterOut 120ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms both`,
                  }}
                >
                  {char}
                </span>
                <span
                  className="absolute inset-0 flex items-center justify-center"
                  style={{
                    animation: activeRun.reveal
                      ? `pwDotBurst 200ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms both`
                      : `pwDotPop 180ms cubic-bezier(0.34, 1.56, 0.64, 1) ${delayMs + 35}ms both`,
                  }}
                >
                  •
                </span>
              </span>
            )
          })}
        </div>
      )}

      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        disabled={disabled}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        aria-controls={id}
        title={visible ? 'Hide password' : 'Show password'}
        className="absolute right-2 top-1/2 -translate-y-1/2 size-8 rounded-full flex items-center justify-center text-[#aaaaaa] dark:text-[#aaaaaa] hover:bg-[#0d223d] dark:hover:bg-[#15151a] hover:text-[#4da3ff] dark:hover:text-[#4da3ff] active:scale-90 transition-all cursor-pointer"
      >
        <svg
          ref={svgRef}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="size-[18px] overflow-visible"
        >
          <path
            d={visible ? LID_UPPER_OPEN : LID_SHUT}
            style={{ transition: 'd 260ms cubic-bezier(0.34, 1.56, 0.64, 1)' }}
          />
          <path
            d={visible ? LID_LOWER_OPEN : LID_SHUT}
            style={{ transition: 'd 260ms cubic-bezier(0.34, 1.56, 0.64, 1)' }}
          />
          <g
            style={{
              transform: `translate(${pupil.x}px, ${pupil.y}px)`,
              transition: 'transform 140ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <circle
              cx="12"
              cy="12"
              r="3.4"
              style={{
                transformOrigin: '12px 12px',
                transform: visible ? 'scale(1)' : 'scale(0)',
                opacity: visible ? 1 : 0,
                transition: visible
                  ? 'transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1) 60ms, opacity 120ms ease 60ms'
                  : 'transform 120ms ease, opacity 120ms ease',
              }}
            />
          </g>
          {LASHES.map((d, i) => (
            <path
              key={d}
              d={d}
              style={{
                opacity: visible ? 0 : 1,
                strokeDasharray: 6,
                strokeDashoffset: visible ? 6 : 0,
                transition: visible
                  ? 'opacity 100ms ease, stroke-dashoffset 120ms ease'
                  : `opacity 120ms ease ${90 + i * 40}ms, stroke-dashoffset 180ms cubic-bezier(0.16, 1, 0.3, 1) ${90 + i * 40}ms`,
              }}
            />
          ))}
        </svg>
      </button>
    </div>
  )
}
