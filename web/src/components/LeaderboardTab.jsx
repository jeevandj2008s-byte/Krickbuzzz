export default function LeaderboardTab({ leaderboard, currentUserId, gameNo }) {
  return (
    <div className="rounded-2xl border border-[#23232a] dark:border-[#23232a] bg-white dark:bg-[#0f0f13] overflow-hidden">
      <div className="px-5 py-4 border-b border-[#23232a] dark:border-[#23232a] flex items-center justify-between">
        <h3 className="text-lg font-bold text-[#ffffff] dark:text-white">Leaderboard</h3>
        <span className="font-mono-label text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#0b214d] dark:bg-[#15151a] text-[#689df6] dark:text-[#689df6]">
          GAME #{gameNo}
        </span>
      </div>

      {!leaderboard || leaderboard.length === 0 ? (
        <div className="p-8 text-center text-sm text-[#aaaaaa] dark:text-[#aaaaaa]">
          No predictions on the board yet. Make a pick in the Predict tab!
        </div>
      ) : (
        <ul className="divide-y divide-[#23232a] dark:divide-[#23232a]">
          {leaderboard.map((row) => {
            const isMe = row.user_id === currentUserId
            return (
              <li
                key={row.user_id}
                className={`px-5 py-3.5 flex items-center gap-3.5 text-sm ${
                  isMe ? 'bg-[#0b214d]/70 dark:bg-[#15151a]/60' : ''
                }`}
              >
                <span className="w-8 h-8 rounded-lg bg-[#15151a] dark:bg-[#15151a] border border-[#23232a] dark:border-[#2f2f38] flex items-center justify-center text-xs font-extrabold tabular-nums text-[#689df6] dark:text-[#689df6]">
                  {row.rank}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-[#ffffff] dark:text-white truncate">
                    {row.name}{' '}
                    {isMe && (
                      <span className="font-mono-label text-[10px] uppercase text-[#689df6] dark:text-[#689df6] ml-1">
                        (you)
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#aaaaaa] dark:text-[#aaaaaa]">
                    {row.scored} scored / {row.predictions} picks
                  </div>
                </div>
                <span className="text-base font-extrabold text-[#689df6] dark:text-[#689df6] tabular-nums">
                  {row.points} pts
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
