import DataPixelArc from './DataPixelArc'

/**
 * Continuous animated background shared across every page:
 * - Touch- and pointer-sensitive DataPixelArc WebGL mosaic (brighter gray + silver)
 * - Continuous flowing dark gray + royal-blue ambient gradient
 * - Subtle floating cricket vector icons so the background feels alive without clutter
 */
export default function AmbientBackdrop() {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
      {/* Live WebGL pixel arc — brighter silver-gray shimmer + higher touch responsiveness */}
      <DataPixelArc
        background="#08090c"
        baseColor="#4a5060"
        accentColor="#aeb6c8"
        highlight="#ffffff"
        density={86}
        dotSize={70}
        speed={115}
        hover={85}
        style={{ minWidth: 0, minHeight: 0, width: '100%', height: '100%' }}
      />

      {/* Continuous moving dark gray + subtle royal-blue gradient layer */}
      <div className="ambient-gradient-flow absolute inset-0" />

      {/* Subtle floating cricket watermark icons */}
      <div className="ambient-icons-layer absolute inset-0 text-white/[0.045]">
        {/* Crossed cricket bats (top-left) */}
        <svg className="ambient-float-slow absolute top-[12%] left-[5%] w-24 h-24 sm:w-32 sm:h-32" viewBox="0 0 64 64" fill="currentColor">
          <path d="M16 8l6-4 22 32-6 4L16 8zm24 34l8 12-4 3-8-12 4-3z" />
          <path d="M48 8l-6-4-22 32 6 4L48 8zM24 42l-8 12 4 3 8-12-4-3z" opacity="0.7" />
        </svg>

        {/* Cricket ball with seam (top-right) */}
        <svg className="ambient-float-med absolute top-[16%] right-[7%] w-20 h-20 sm:w-28 sm:h-28" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.4">
          <circle cx="32" cy="32" r="22" />
          <path d="M17 16c9 10 9 22 0 32M47 16c-9 10-9 22 0 32" strokeDasharray="3 3" />
        </svg>

        {/* Stumps & bails (bottom-left) */}
        <svg className="ambient-float-med absolute bottom-[14%] left-[9%] w-20 h-24 sm:w-24 sm:h-28" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
          <line x1="22" y1="14" x2="22" y2="54" />
          <line x1="32" y1="14" x2="32" y2="54" />
          <line x1="42" y1="14" x2="42" y2="54" />
          <path d="M20 12h11M33 12h11" />
        </svg>

        {/* Championship trophy (bottom-right) */}
        <svg className="ambient-float-slow absolute bottom-[12%] right-[8%] w-20 h-20 sm:w-28 sm:h-28" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 14h24v12a12 12 0 0 1-24 0V14Z" />
          <path d="M20 18h-6a4 4 0 0 0-4 4v2a6 6 0 0 0 6 6h4M44 18h6a4 4 0 0 1 4 4v2a6 6 0 0 1-6 6h-4" />
          <line x1="32" y1="38" x2="32" y2="48" />
          <path d="M22 52h20" />
        </svg>

        {/* Stadium ring (center-right subtle) */}
        <svg className="ambient-float-slow hidden md:block absolute top-[48%] right-[22%] w-24 h-24" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2">
          <ellipse cx="32" cy="34" rx="26" ry="15" />
          <ellipse cx="32" cy="34" rx="16" ry="8" strokeDasharray="4 4" />
        </svg>
      </div>
    </div>
  )
}
