from collections import deque
from dataclasses import dataclass, field


@dataclass
class MetricsCollector:
    """In-memory runtime metrics exposed at GET /api/metrics for walkthrough & health inspection."""

    broadcast_latencies_ms: deque[float] = field(default_factory=lambda: deque(maxlen=500))
    llm_latencies_ms: deque[float] = field(default_factory=lambda: deque(maxlen=500))
    llm_calls_total: int = 0
    llm_calls_succeeded: int = 0
    llm_fallbacks_total: int = 0
    last_llm_provider: str | None = None
    last_llm_outcome: str | None = None
    provider_hits: dict[str, int] = field(default_factory=dict)

    def record_broadcast_latency(self, ms: float) -> None:
        self.broadcast_latencies_ms.append(round(ms, 2))

    def record_llm_call(self, provider: str | None, latency_ms: float, success: bool, outcome: str) -> None:
        self.llm_calls_total += 1
        self.llm_latencies_ms.append(round(latency_ms, 2))
        self.last_llm_provider = provider
        self.last_llm_outcome = outcome
        if success and provider:
            self.llm_calls_succeeded += 1
            self.provider_hits[provider] = self.provider_hits.get(provider, 0) + 1
        else:
            self.llm_fallbacks_total += 1

    @staticmethod
    def _percentile(samples: deque[float], pct: float) -> float:
        if not samples:
            return 0.0
        ordered = sorted(samples)
        idx = int(round((pct / 100.0) * (len(ordered) - 1)))
        idx = max(0, min(len(ordered) - 1, idx))
        return round(ordered[idx], 2)

    def snapshot(self, connected_sockets: int, per_match_sockets: dict[str, int]) -> dict:
        fallback_rate = (
            round(self.llm_fallbacks_total / self.llm_calls_total, 3)
            if self.llm_calls_total > 0
            else 0.0
        )
        return {
            "connected_sockets": connected_sockets,
            "sockets_by_match": per_match_sockets,
            "broadcast_latency_p50_ms": self._percentile(self.broadcast_latencies_ms, 50),
            "broadcast_latency_p95_ms": self._percentile(self.broadcast_latencies_ms, 95),
            "llm_calls_total": self.llm_calls_total,
            "llm_calls_succeeded": self.llm_calls_succeeded,
            "llm_fallbacks_total": self.llm_fallbacks_total,
            "llm_fallback_rate": fallback_rate,
            "llm_latency_p95_ms": self._percentile(self.llm_latencies_ms, 95),
            "last_llm_provider": self.last_llm_provider,
            "last_llm_outcome": self.last_llm_outcome,
            "provider_hits": dict(self.provider_hits),
        }


metrics = MetricsCollector()
