/**
 * Crisp circular country flags & franchise crests rendered purely in SVG.
 * Zero external image requests — always razor-sharp on retina & offline PWA.
 */

const TEAM_META = {
  india: { code: 'IND', short: 'India', color: '#1b5fd1', type: 'flag', key: 'india' },
  ind: { code: 'IND', short: 'India', color: '#1b5fd1', type: 'flag', key: 'india' },
  australia: { code: 'AUS', short: 'Australia', color: '#17387a', type: 'flag', key: 'australia' },
  aus: { code: 'AUS', short: 'Australia', color: '#17387a', type: 'flag', key: 'australia' },
  england: { code: 'ENG', short: 'England', color: '#c8102e', type: 'flag', key: 'england' },
  eng: { code: 'ENG', short: 'England', color: '#c8102e', type: 'flag', key: 'england' },
  'south africa': { code: 'SA', short: 'South Africa', color: '#007a4d', type: 'flag', key: 'sa' },
  sa: { code: 'SA', short: 'South Africa', color: '#007a4d', type: 'flag', key: 'sa' },
  pakistan: { code: 'PAK', short: 'Pakistan', color: '#016032', type: 'flag', key: 'pakistan' },
  pak: { code: 'PAK', short: 'Pakistan', color: '#016032', type: 'flag', key: 'pakistan' },
  'new zealand': { code: 'NZ', short: 'New Zealand', color: '#101820', type: 'flag', key: 'nz' },
  nz: { code: 'NZ', short: 'New Zealand', color: '#101820', type: 'flag', key: 'nz' },
  'west indies': { code: 'WI', short: 'West Indies', color: '#7b113a', type: 'crest', key: 'wi', accent: '#f6c945' },
  'sri lanka': { code: 'SL', short: 'Sri Lanka', color: '#0a2b6e', type: 'crest', key: 'sl', accent: '#f2b705' },
  bangladesh: { code: 'BAN', short: 'Bangladesh', color: '#006a4e', type: 'flag', key: 'bangladesh' },
  'west bengal': { code: 'WB', short: 'West Bengal', color: '#0f4c5c', type: 'crest', key: 'wb', accent: '#91efae' },
  bengaluru: { code: 'BLR', short: 'Bengaluru', color: '#b51226', type: 'crest', key: 'blr', accent: '#f4c542' },
  rcb: { code: 'BLR', short: 'Bengaluru', color: '#b51226', type: 'crest', key: 'blr', accent: '#f4c542' },
  chennai: { code: 'CHE', short: 'Chennai', color: '#e6a800', type: 'crest', key: 'che', accent: '#123a8c' },
  csk: { code: 'CHE', short: 'Chennai', color: '#e6a800', type: 'crest', key: 'che', accent: '#123a8c' },
  mumbai: { code: 'MUM', short: 'Mumbai', color: '#004ba0', type: 'crest', key: 'mum', accent: '#d1ab3e' },
  afghanistan: { code: 'AFG', short: 'Afghanistan', color: '#007a3d', type: 'crest', key: 'afg', accent: '#d32011' },
}

export function getTeamMeta(teamName) {
  const norm = String(teamName || '').trim().toLowerCase()
  if (TEAM_META[norm]) return TEAM_META[norm]
  const code = (teamName || 'TM').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'TM'
  return { code, short: teamName || 'Team', color: '#1b392b', type: 'crest', key: 'generic', accent: '#91efae' }
}

export default function TeamBadge({ team, size = 32, className = '' }) {
  const meta = getTeamMeta(team)

  const renderGraphic = () => {
    switch (meta.key) {
      case 'india':
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full">
            <rect width="36" height="12" y="0" fill="#FF9933" />
            <rect width="36" height="12" y="12" fill="#FFFFFF" />
            <rect width="36" height="12" y="24" fill="#138808" />
            <circle cx="18" cy="18" r="4.2" fill="none" stroke="#000080" strokeWidth="1.2" />
            <circle cx="18" cy="18" r="1.2" fill="#000080" />
          </svg>
        )
      case 'australia':
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full">
            <rect width="36" height="36" fill="#012169" />
            {/* Mini Union Jack canton */}
            <rect width="18" height="18" fill="#012169" />
            <path d="M0 0L18 18M18 0L0 18" stroke="#FFFFFF" strokeWidth="3.2" />
            <path d="M0 0L18 18M18 0L0 18" stroke="#C8102E" strokeWidth="1.5" />
            <path d="M9 0V18M0 9H18" stroke="#FFFFFF" strokeWidth="5" />
            <path d="M9 0V18M0 9H18" stroke="#C8102E" strokeWidth="2.8" />
            {/* Southern cross + Commonwealth star */}
            <circle cx="9" cy="26" r="2.6" fill="#FFFFFF" />
            <circle cx="26" cy="11" r="1.8" fill="#FFFFFF" />
            <circle cx="29" cy="19" r="1.6" fill="#FFFFFF" />
            <circle cx="24" cy="27" r="1.9" fill="#FFFFFF" />
            <circle cx="21" cy="17" r="1.3" fill="#FFFFFF" />
          </svg>
        )
      case 'england':
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full">
            <rect width="36" height="36" fill="#FFFFFF" />
            <path d="M18 0V36M0 18H36" stroke="#C8102E" strokeWidth="7" />
          </svg>
        )
      case 'sa':
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full">
            <rect width="36" height="18" y="0" fill="#E03C31" />
            <rect width="36" height="18" y="18" fill="#001489" />
            <polygon points="0,0 20,18 0,36" fill="#007749" stroke="#FFFFFF" strokeWidth="2.4" />
            <path d="M14 18H36" stroke="#FFFFFF" strokeWidth="7" />
            <path d="M14 18H36" stroke="#007749" strokeWidth="4.2" />
            <polygon points="0,4 15,18 0,32" fill="#000000" stroke="#FFB81C" strokeWidth="2.2" />
          </svg>
        )
      case 'pakistan':
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full">
            <rect width="36" height="36" fill="#01411C" />
            <rect width="9" height="36" fill="#FFFFFF" />
            <circle cx="22.5" cy="18" r="7.2" fill="#FFFFFF" />
            <circle cx="24.5" cy="16.2" r="6.2" fill="#01411C" />
            <polygon points="24.5,11.5 25.4,14.2 28.2,14.2 26,15.8 26.8,18.4 24.5,16.8 22.2,18.4 23,15.8 20.8,14.2 23.6,14.2" fill="#FFFFFF" />
          </svg>
        )
      case 'nz':
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full">
            <rect width="36" height="36" fill="#00247D" />
            <rect width="18" height="18" fill="#00247D" />
            <path d="M0 0L18 18M18 0L0 18" stroke="#FFFFFF" strokeWidth="3.2" />
            <path d="M0 0L18 18M18 0L0 18" stroke="#CC142B" strokeWidth="1.5" />
            <path d="M9 0V18M0 9H18" stroke="#FFFFFF" strokeWidth="5" />
            <path d="M9 0V18M0 9H18" stroke="#CC142B" strokeWidth="2.8" />
            <circle cx="26" cy="11" r="2.1" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.9" />
            <circle cx="29" cy="19" r="1.9" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.9" />
            <circle cx="25" cy="27" r="2.2" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.9" />
            <circle cx="21" cy="17" r="1.7" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.9" />
          </svg>
        )
      case 'bangladesh':
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full">
            <rect width="36" height="36" fill="#006A4E" />
            <circle cx="16" cy="18" r="8" fill="#F42A41" />
          </svg>
        )
      default:
        return (
          <svg viewBox="0 0 36 36" className="w-full h-full">
            <rect width="36" height="36" fill={meta.color} />
            <path d="M0 24L36 10V36H0Z" fill="rgba(0,0,0,0.22)" />
            <circle cx="18" cy="18" r="15" fill="none" stroke={meta.accent || '#91efae'} strokeWidth="1.6" opacity="0.65" />
            <text
              x="18"
              y="22"
              textAnchor="middle"
              fill={meta.key === 'che' ? '#123a8c' : '#FFFFFF'}
              fontSize={meta.code.length > 2 ? '9.5' : '11.5'}
              fontWeight="800"
              fontFamily="IBM Plex Sans, sans-serif"
              letterSpacing="-0.02em"
            >
              {meta.code}
            </text>
          </svg>
        )
    }
  }

  return (
    <span
      style={{ width: size, height: size }}
      title={team}
      aria-label={`${team} icon`}
      className={`inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden ring-1 ring-white/20 shadow-sm ${className}`}
    >
      {renderGraphic()}
    </span>
  )
}
