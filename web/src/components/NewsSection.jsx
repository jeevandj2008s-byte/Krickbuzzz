import { useMemo, useState } from 'react'
import { NEWS_CATEGORIES, NEWS_STORIES } from '../data/matchExtras'
import SlidingFilterBar from './SlidingFilterBar'

export default function NewsSection({ matchId = null, searchQuery = '', compact = false }) {
  const [category, setCategory] = useState('all')
  const [activeStory, setActiveStory] = useState(null)

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return NEWS_STORIES.filter((s) => {
      if (matchId && !s.relatedMatches.includes(matchId)) return false
      if (category !== 'all' && s.category !== category) return false
      if (q) {
        const hay = `${s.title} ${s.summary} ${s.tag}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [category, matchId, searchQuery])

  const lead = filtered[0]
  const rest = filtered.slice(1)

  return (
    <section
      aria-label="Cricket news and match stories"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono-label text-[10px] font-semibold uppercase tracking-[0.12em] text-[#4da3ff]">
            {matchId ? 'MATCH COVERAGE & NEWS' : 'CRICKET NEWS & STORIES'}
          </div>
          <h2 className="text-[20px] sm:text-[22px] font-bold tracking-tight text-white mt-0.5">
            {matchId ? 'Stories around this match' : 'Latest Cricket News'}
          </h2>
        </div>

        {!compact && (
          <SlidingFilterBar
            items={NEWS_CATEGORIES}
            value={category}
            onChange={setCategory}
            ariaLabel="Filter news by category"
          />
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#23232a] bg-[#0f0f13] p-6 text-center text-sm text-[#aaaaaa]">
          No stories match your filter right now.
        </div>
      ) : compact ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.slice(0, 3).map((story) => (
            <button
              key={story.id}
              type="button"
              onClick={() => setActiveStory(story)}
              className="group text-left rounded-2xl border border-[#23232a] bg-[#0f0f13] overflow-hidden hover:border-[#007aff]/60 transition cursor-pointer flex flex-col"
            >
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#15151a]">
                <img
                  src={story.image}
                  alt={story.title}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col gap-1.5">
                <div className="font-mono-label text-[9px] font-semibold uppercase tracking-wider text-[#4da3ff]">
                  {story.tag}
                </div>
                <h3 className="text-sm font-bold text-white leading-snug group-hover:text-[#4da3ff] transition-colors">
                  {story.title}
                </h3>
                <span className="mt-auto pt-2 text-[11px] text-[#aaaaaa]">
                  {story.timeAgo} · {story.readTime}
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12 items-stretch">
          {/* Lead Featured Story */}
          {lead && (
            <button
              type="button"
              onClick={() => setActiveStory(lead)}
              className="group lg:col-span-7 text-left rounded-2xl border border-[#23232a] bg-[#0f0f13] overflow-hidden hover:border-[#007aff]/60 transition cursor-pointer flex flex-col"
            >
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#15151a] relative">
                <img
                  src={lead.image}
                  alt={lead.title}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <span className="absolute top-3 left-3 font-mono-label text-[9px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white/90 text-[#4da3ff] border border-[#2f2f38]">
                  {lead.tag}
                </span>
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <h3 className="text-lg sm:text-xl font-bold text-white leading-snug group-hover:text-[#4da3ff] transition-colors">
                  {lead.title}
                </h3>
                <p className="text-sm text-[#aaaaaa] mt-2 leading-relaxed line-clamp-3">
                  {lead.summary}
                </p>
                <div className="mt-auto pt-4 flex items-center justify-between text-xs text-[#aaaaaa]">
                  <span>{lead.timeAgo} · {lead.readTime}</span>
                  <span className="font-semibold text-[#4da3ff]">Read story &rarr;</span>
                </div>
              </div>
            </button>
          )}

          {/* Stacked Side Stories */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            {rest.map((story) => (
              <button
                key={story.id}
                type="button"
                onClick={() => setActiveStory(story)}
                className="group text-left rounded-2xl border border-[#23232a] bg-[#0f0f13] p-3 flex gap-3.5 hover:border-[#007aff]/60 transition cursor-pointer items-center"
              >
                <div className="w-28 sm:w-32 aspect-[16/10] shrink-0 rounded-xl overflow-hidden bg-[#15151a]">
                  <img
                    src={story.image}
                    alt={story.title}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="font-mono-label text-[9px] font-semibold uppercase tracking-wider text-[#4da3ff] truncate">
                    {story.tag}
                  </div>
                  <h3 className="text-[13px] sm:text-sm font-bold text-white leading-snug line-clamp-2 group-hover:text-[#4da3ff] transition-colors">
                    {story.title}
                  </h3>
                  <div className="text-[11px] text-[#aaaaaa]">
                    {story.timeAgo} · {story.readTime}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Story Reader Modal */}
      {activeStory && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeStory.title}
          onClick={() => setActiveStory(null)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-[#2f2f38] bg-[#0b0b0e] text-white shadow-2xl"
          >
            <div className="relative aspect-[16/9] w-full bg-[#15151a]">
              <img
                src={activeStory.image}
                alt={activeStory.title}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                aria-label="Close story"
                onClick={() => setActiveStory(null)}
                className="absolute top-3 right-3 size-9 rounded-full bg-black/65 hover:bg-black/85 text-white text-lg font-bold flex items-center justify-center cursor-pointer"
              >
                &times;
              </button>
            </div>
            <div className="p-6 space-y-3">
              <div className="font-mono-label text-[10px] font-semibold uppercase tracking-wider text-[#4da3ff]">
                {activeStory.tag} · {activeStory.timeAgo} · {activeStory.readTime}
              </div>
              <h3 className="text-xl sm:text-2xl font-bold leading-snug">
                {activeStory.title}
              </h3>
              <p className="text-sm font-medium text-[#ffffff] leading-relaxed">
                {activeStory.summary}
              </p>
              <div className="pt-2 border-t border-[#23232a] space-y-3 text-sm text-[#aaaaaa] leading-relaxed">
                {activeStory.body.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>
              <div className="pt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveStory(null)}
                  className="px-4 py-2 rounded-lg bg-[#007aff] text-white text-xs font-bold cursor-pointer"
                >
                  Close story
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
