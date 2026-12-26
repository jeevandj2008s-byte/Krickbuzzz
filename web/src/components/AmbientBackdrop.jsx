import DataPixelArc from './DataPixelArc'

/**
 * Unified dark midnight-blue WebGL gradient backdrop shared across every page.
 * Matches the landing/login page's DataPixelArc in deeper, calmer navy/sapphire shades.
 */
export default function AmbientBackdrop() {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
      {/* Live WebGL pixel arc in deep midnight-navy & dark sapphire blue */}
      <DataPixelArc
        background="#03050a"
        baseColor="#061638"
        accentColor="#0d3580"
        highlight="#3b6fd4"
        density={89}
        dotSize={68}
        speed={90}
        hover={65}
        style={{ minWidth: 0, minHeight: 0, width: '100%', height: '100%' }}
      />

      {/* Continuous slow-drifting dark midnight-blue gradient veil */}
      <div className="ambient-gradient-flow absolute inset-0" />
    </div>
  )
}
