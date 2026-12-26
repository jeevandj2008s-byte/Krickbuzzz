import { useEffect, useRef, useState } from 'react'

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

function RollingDigit({ digit, delayMs }) {
  return (
    <span
      className="relative inline-block overflow-hidden text-center"
      style={{ height: '1.05em', lineHeight: '1.05em', width: '0.62em' }}
    >
      <span className="invisible">{digit}</span>
      <span
        className="absolute inset-x-0 top-0 flex flex-col items-center will-change-transform"
        style={{
          transform: `translateY(-${digit * 1.05}em)`,
          transition: `transform 320ms cubic-bezier(0.34, 1.28, 0.64, 1) ${delayMs}ms`,
        }}
      >
        {DIGITS.map((n) => (
          <span key={n} className="block" style={{ height: '1.05em', lineHeight: '1.05em' }}>
            {n}
          </span>
        ))}
      </span>
    </span>
  )
}

/**
 * #34 Odometer effect for live scoreboard runs & wickets:
 * - Tabular fixed-width digit slots (zero layout jitter)
 * - Right-to-left 30ms stagger when digits roll
 * - Skips rolling automatically under prefers-reduced-motion
 */
export default function OdometerScore({ runs, wickets, className = '' }) {
  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const prevRef = useRef({ runs, wickets })
  const [popping, setPopping] = useState(false)

  useEffect(() => {
    const prev = prevRef.current
    if (runs !== prev.runs || wickets !== prev.wickets) {
      const bigMoment = wickets > prev.wickets || runs - prev.runs >= 4
      prevRef.current = { runs, wickets }
      if (bigMoment && !reduceMotion) {
        setPopping(true)
        const t = window.setTimeout(() => setPopping(false), 300)
        return () => window.clearTimeout(t)
      }
    }
  }, [runs, wickets, reduceMotion])

  const text = `${runs}/${wickets}`
  if (reduceMotion) {
    return <span className={`tabular-nums ${className}`}>{text}</span>
  }

  const chars = text.split('')
  return (
    <span
      className={`inline-flex items-baseline tabular-nums ${popping ? 'animate-score-pop' : ''} ${className}`}
      aria-label={`${runs} for ${wickets}`}
    >
      {chars.map((ch, i) => {
        const keyFromRight = chars.length - 1 - i
        if (!/\d/.test(ch)) {
          return (
            <span key={`sep-${keyFromRight}`} className="inline-block" style={{ lineHeight: '1.05em' }}>
              {ch}
            </span>
          )
        }
        return <RollingDigit key={`d-${keyFromRight}`} digit={Number(ch)} delayMs={keyFromRight * 28} />
      })}
    </span>
  )
}
