/**
 * Display metadata enriching live simulated matches with series tags,
 * venues, upcoming fixture schedules, and curated cricket news stories.
 */

export const SERIES_FILTERS = [
  { id: 'all', label: 'All Matches' },
  { id: 'icc', label: 'ICC World Cup' },
  { id: 'asia', label: 'Asia Cup' },
  { id: 'bilateral', label: 'Bilateral' },
  { id: 't20', label: 'T20 League' },
]

export const MATCH_META = {
  demo: {
    seriesId: 'asia',
    series: 'Asia Cup · Super 4',
    venue: 'Narendra Modi Stadium, Ahmedabad',
    statusNote: 'Clear skies · Live simulated ball-by-ball feed',
  },
  'eng-sa': {
    seriesId: 'icc',
    series: 'ICC World Cup · Group B',
    venue: 'Lord’s Cricket Ground, London',
    statusNote: 'Fast outfield · Live simulated ball-by-ball feed',
  },
  'pak-nz': {
    seriesId: 'bilateral',
    series: 'Bilateral T20 · 2nd Match',
    venue: 'Gaddafi Stadium, Lahore',
    statusNote: 'Good batting track · Live simulated ball-by-ball feed',
  },
  'rcb-csk': {
    seriesId: 't20',
    series: 'T20 League · Match 42',
    venue: 'M. Chinnaswamy Stadium, Bengaluru',
    statusNote: 'Short boundaries · Live simulated ball-by-ball feed',
  },
}

export function getMatchMeta(match) {
  if (match && MATCH_META[match.id]) return MATCH_META[match.id]
  return {
    seriesId: 'bilateral',
    series: 'International Series',
    venue: 'Stadium Ground',
    statusNote: 'Live simulated ball-by-ball feed',
  }
}

export const UPCOMING_FIXTURES = [
  {
    id: 'up-ind-wi',
    seriesId: 'icc',
    series: 'ICC World Cup · Warm-up',
    team_a: 'India',
    team_b: 'West Indies',
    status: 'DELAYED',
    dateLabel: 'Today',
    timeLabel: '6:30 PM',
    countdown: 'Wet outfield — toss delayed 25 mins',
    venue: 'Eden Gardens, Kolkata',
  },
  {
    id: 'up-aus-nz',
    seriesId: 'icc',
    series: 'ICC World Cup · Group A',
    team_a: 'Australia',
    team_b: 'New Zealand',
    status: 'UPCOMING',
    dateLabel: 'Today',
    timeLabel: '7:30 PM',
    countdown: 'Starts in 1 hr 40 mins',
    venue: 'Melbourne Cricket Ground',
  },
  {
    id: 'up-sl-ban',
    seriesId: 'asia',
    series: 'Asia Cup · Group A',
    team_a: 'Sri Lanka',
    team_b: 'Bangladesh',
    status: 'UPCOMING',
    dateLabel: 'Tomorrow',
    timeLabel: '3:00 PM',
    countdown: 'Starts tomorrow afternoon',
    venue: 'R. Premadasa Stadium, Colombo',
  },
  {
    id: 'up-wb-mum',
    seriesId: 't20',
    series: 'Domestic T20 · Semi-Final',
    team_a: 'West Bengal',
    team_b: 'Mumbai',
    status: 'UPCOMING',
    dateLabel: 'Tomorrow',
    timeLabel: '7:00 PM',
    countdown: 'Ticket gates open 5:00 PM',
    venue: 'Wankhede Stadium, Mumbai',
  },
]

export const NEWS_CATEGORIES = [
  { id: 'all', label: 'All Stories' },
  { id: 'breaking', label: 'Breaking' },
  { id: 'previews', label: 'Previews' },
  { id: 'analysis', label: 'Analysis' },
]

export const NEWS_STORIES = [
  {
    id: 'story-night-thriller',
    category: 'breaking',
    tag: 'MATCH REPORT · ASIA CUP',
    title: 'Pace attack turns the tide under lights in Ahmedabad thriller',
    summary:
      'Disciplined death bowling and sharp boundary riding shifted momentum in the final two overs as batters fought for every single.',
    body: [
      'A packed stadium witnessed a textbook contrast between aggressive powerplay hitting and calm death-over execution. Early boundaries raised hopes of a soaring total before slower off-cutters forced batters to hit toward the longer square pockets.',
      'Fielding captains praised the energy in the ring, noting how quick singles kept pressure on the bowling side even when clear-the-rope balls were hard to find.',
      'Fans following the live match centre can inspect every over in the ball-by-ball scoreboard below and ask instant stat questions grounded directly in the current game.',
    ],
    image: '/news/hero-stadium.jpg',
    timeAgo: '14 min ago',
    readTime: '3 min read',
    relatedMatches: ['demo', 'rcb-csk'],
  },
  {
    id: 'story-celebration',
    category: 'analysis',
    tag: 'SPOTLIGHT · BOWLING',
    title: 'How early seam movement is reshaping powerplay scoring plans',
    summary:
      'Opening batters are adapting by waiting one extra ball to judge bounce, trading reckless lofted shots for crisp gaps behind point.',
    body: [
      'Across recent evening fixtures, new-ball bowlers hitting the top of off-stump have generated far more false strokes inside the first two overs than in previous seasons.',
      'Rather than swinging wildly from ball one, top-order pairs are rotating strike early and targeting the fourth and fifth overs once the sheen softens.',
      'Use the Over-by-Over tracker inside any match to spot exactly where dot balls build pressure right before a wicket falls.',
    ],
    image: '/news/news-celebration.jpg',
    timeAgo: '42 min ago',
    readTime: '4 min read',
    relatedMatches: ['eng-sa', 'demo'],
  },
  {
    id: 'story-pace-unit',
    category: 'analysis',
    tag: 'STATS & ANALYSIS',
    title: 'Yorker length vs hard length: what the death-over numbers reveal',
    summary:
      'A look at why changing pace on good lengths continues to outsmart finishers looking for the full toss at the crease.',
    body: [
      'When batters expect a blockhole yorker every ball, well-disguised cutters into the pitch create awkward contact and sky-high catches toward deep mid-wicket.',
      'Sides that mix two variations per over concession rate consistently stay under nine runs per over in pressure chases.',
    ],
    image: '/news/news-bowler.jpg',
    timeAgo: '2 hrs ago',
    readTime: '3 min read',
    relatedMatches: ['pak-nz', 'eng-sa'],
  },
  {
    id: 'story-preview',
    category: 'previews',
    tag: 'MATCH PREVIEW · FIXTURES',
    title: 'What to watch ahead of tonight’s double-header under floodlights',
    summary:
      'Expected pitch grip, toss trends, and why chasing teams hold a slim edge once evening dew settles on the outfield.',
    body: [
      'With cooler night air expected later in the evening, captains winning the toss are likely to bowl first and back their chase planners.',
      'Tap the bell icon on any upcoming fixture to keep it in your watchlist and stay notified before the opening delivery.',
    ],
    image: '/news/news-preview.jpg',
    timeAgo: '3 hrs ago',
    readTime: '2 min read',
    relatedMatches: ['demo', 'pak-nz', 'rcb-csk'],
  },
]

export const FAVORITE_TEAMS = [
  'India',
  'Australia',
  'England',
  'South Africa',
  'Pakistan',
  'New Zealand',
  'West Indies',
  'Sri Lanka',
  'Bangladesh',
  'West Bengal',
  'Bengaluru',
  'Chennai',
]
