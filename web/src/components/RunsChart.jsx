import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export default function RunsChart({ oversBreakdown, innings = 1 }) {
  if (!oversBreakdown || oversBreakdown.length === 0) {
    return (
      <div className="rounded-2xl border border-[#23232a] dark:border-[#23232a] bg-white dark:bg-[#0f0f13] p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[17px] font-bold tracking-tight text-[#ffffff] dark:text-white">Runs per over</h3>
          <span className="font-mono-label text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#0b214d] dark:bg-[#15151a] text-[#689df6] dark:text-[#689df6]">
            INNINGS {innings}
          </span>
        </div>
        <p className="text-sm text-[#aaaaaa] dark:text-[#aaaaaa]">
          Over bars appear once the first delivery is bowled.
        </p>
      </div>
    )
  }

  const maxRuns = Math.max(...oversBreakdown.map((o) => o.runs), 0)
  const peakOver = oversBreakdown.find((o) => o.runs === maxRuns) || oversBreakdown[oversBreakdown.length - 1]
  const chartData = oversBreakdown.map((o) => ({
    name: `${o.over}`,
    over: o.over,
    runs: o.runs,
    wickets: o.wickets,
  }))

  return (
    <div className="rounded-[12px] border border-[#23232a] dark:border-[#23232a] bg-white dark:bg-[#0f0f13] px-[16px] py-[13px]">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[19px] font-bold leading-[25px] text-[#ffffff] dark:text-white">Runs per over</h3>
        <span className="font-mono-label text-[10px] font-semibold uppercase leading-[13px] px-[9px] py-[4px] rounded-[24px] bg-[#0b214d] dark:bg-[#15151a] text-[#689df6] dark:text-[#689df6]">
          INNINGS {innings}
        </span>
      </div>

      {/* Exact Figma chart spec: #1250c4 default, #1250c4 peak, rounded-[3px], IBM Plex Mono labels above/below */}
      <div className="h-[112px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 18, right: 2, left: 2, bottom: 0 }} barCategoryGap="20%">
            <XAxis
              dataKey="name"
              tick={{ fontSize: 9, fill: '#aaaaaa', fontFamily: 'IBM Plex Mono, monospace', fontWeight: 600 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis hide domain={[0, Math.max(maxRuns + 3, 6)]} />
            <Tooltip
              cursor={{ fill: 'rgba(18, 80, 196, 0.12)' }}
              formatter={(value, name) => [value, name === 'runs' ? 'Runs' : 'Wickets']}
              labelFormatter={(l) => `Over ${l}`}
              contentStyle={{
                fontSize: 12,
                borderRadius: 8,
                backgroundColor: '#0b0b0e',
                borderColor: '#2f2f38',
                color: '#ffffff',
              }}
              labelStyle={{ color: '#1250c4', fontWeight: 600 }}
            />
            <Bar dataKey="runs" radius={[3, 3, 3, 3]} maxBarSize={44}>
              <LabelList
                dataKey="runs"
                position="top"
                offset={4}
                style={{ fontSize: 10, fontWeight: 600, fill: '#aaaaaa', fontFamily: 'IBM Plex Mono, monospace' }}
              />
              {chartData.map((entry) => (
                <Cell
                  key={`bar-${entry.over}`}
                  fill={entry.runs === maxRuns && maxRuns > 0 ? '#1250c4' : '#1e4b8f'}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {peakOver && (
        <div className="mt-3 pt-3 border-t border-[#23232a] dark:border-[#23232a] text-[12px] leading-[16px] text-[#aaaaaa] dark:text-[#aaaaaa] tabular-nums">
          Over {peakOver.over}: {peakOver.runs} runs
          {peakOver.wickets > 0 ? ` · ${peakOver.wickets} wicket${peakOver.wickets > 1 ? 's' : ''}` : ''}
        </div>
      )}
    </div>
  )
}
