import time
from collections import defaultdict, deque


class SlidingWindowRateLimiter:
    """In-memory per-key sliding window rate limiter."""

    def __init__(self, max_requests: int, window_seconds: float):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, now: float | None = None) -> tuple[bool, float]:
        """Return (allowed, retry_after_seconds)."""
        ts = time.monotonic() if now is None else now
        cutoff = ts - self.window_seconds
        bucket = self._hits[key]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            retry_after = max(0.0, self.window_seconds - (ts - bucket[0]))
            return False, round(retry_after, 2)
        bucket.append(ts)
        return True, 0.0

    def reset(self, key: str | None = None) -> None:
        if key is None:
            self._hits.clear()
        else:
            self._hits.pop(key, None)


# Blueprint M5: 5 chat messages per 10 seconds per user
chat_limiter = SlidingWindowRateLimiter(max_requests=5, window_seconds=10.0)
# Auth protection: 10 login attempts per 60 seconds per email/IP
login_limiter = SlidingWindowRateLimiter(max_requests=10, window_seconds=60.0)
# Ask protection: 10 questions per 60 seconds per user/IP
ask_limiter = SlidingWindowRateLimiter(max_requests=10, window_seconds=60.0)
