import { useEffect, useState } from 'react'
import { apiFetch } from '../api'

export default function MetricsModal({ open, onClose }) {
  const [metrics, setMetrics] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    let active = true
    async function load() {
      try {
        const res = await apiFetch('/api/metrics')
        if (active) {
          setMetrics(res)
          setError('')
        }
      } catch (err) {
        if (active) setError(err.message)
      }
    }
    load()
    const timer = setInterval(load, 4000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0b0b0e]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Live system health and metrics"
    >
      <div className="animate-modal-pop w-full max-w-md rounded-[16px] bg-white dark:bg-[#0f0f13] border border-[#23232a] dark:border-[#23232a] shadow-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[#ffffff] dark:text-white">
            Live Health &amp; Metrics
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold px-3 py-1 rounded-lg border border-[#23232a] dark:border-[#2f2f38] hover:bg-[#15151a] dark:hover:bg-[#15151a] cursor-pointer"
          >
            Close
          </button>
        </div>

        {error && <div className="text-xs text-[#883b49] mb-3">{error}</div>}

        {!metrics ? (
          <div className="text-sm text-[#aaaaaa]">Loading metrics...</div>
        ) : (
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-[#15151a] dark:bg-[#15151a] border border-[#23232a] dark:border-[#23232a] p-3">
              <div className="font-mono-label text-[10px] uppercase text-[#aaaaaa] dark:text-[#aaaaaa]">Connected Sockets</div>
              <div className="text-2xl font-extrabold text-[#689df6] dark:text-[#689df6] tabular-nums mt-0.5">{metrics.connected_sockets}</div>
            </div>
            <div className="rounded-xl bg-[#15151a] dark:bg-[#15151a] border border-[#23232a] dark:border-[#23232a] p-3">
              <div className="font-mono-label text-[10px] uppercase text-[#aaaaaa] dark:text-[#aaaaaa]">p95 Broadcast</div>
              <div className="text-2xl font-extrabold text-[#ffffff] dark:text-white tabular-nums mt-0.5">{metrics.broadcast_latency_p95_ms} ms</div>
            </div>
            <div className="rounded-xl bg-[#15151a] dark:bg-[#15151a] border border-[#23232a] dark:border-[#23232a] p-3">
              <div className="font-mono-label text-[10px] uppercase text-[#aaaaaa] dark:text-[#aaaaaa]">LLM p95 Latency</div>
              <div className="text-2xl font-extrabold text-[#ffffff] dark:text-white tabular-nums mt-0.5">{metrics.llm_latency_p95_ms} ms</div>
            </div>
            <div className="rounded-xl bg-[#15151a] dark:bg-[#15151a] border border-[#23232a] dark:border-[#23232a] p-3">
              <div className="font-mono-label text-[10px] uppercase text-[#aaaaaa] dark:text-[#aaaaaa]">AI Fallback Rate</div>
              <div className="text-2xl font-extrabold text-[#ffffff] dark:text-white tabular-nums mt-0.5">{Math.round((metrics.llm_fallback_rate || 0) * 100)}%</div>
            </div>
            <div className="col-span-2 rounded-xl bg-[#15151a] dark:bg-[#15151a] border border-[#23232a] dark:border-[#23232a] p-3 text-xs space-y-1">
              <div><strong>Last AI provider:</strong> {metrics.last_llm_provider || 'template / none'}</div>
              <div><strong>Last AI outcome:</strong> {metrics.last_llm_outcome || 'n/a'}</div>
              <div><strong>Configured keys:</strong> {metrics.configured_ai_providers?.length ? metrics.configured_ai_providers.join(', ') : 'none (zero-key fallback mode)'}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
