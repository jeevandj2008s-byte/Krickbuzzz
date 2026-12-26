import asyncio
import json
import logging
import time
from collections import deque
from dataclasses import dataclass
from datetime import datetime, timezone

import httpx

from app.config import get_settings
from app.services.metrics import metrics

logger = logging.getLogger("krikbuzz.llm")

TOTAL_BUDGET_SECONDS = 4.0
COOLDOWN_SECONDS = 60.0
CLIENT_ERROR_COOLDOWN_SECONDS = 900.0  # 15 min backoff for 401/403/404 bad model or key

DAILY_CAPS = {
    "moderation": 200,
    "ask": 150,
    "commentary": 150,
}
COMMENTARY_MAX_PER_MINUTE = 4


@dataclass(frozen=True)
class ProviderConfig:
    name: str
    url: str
    api_key: str
    model: str


class FreeAIRouter:
    """Zero-cost OpenAI-compatible LLM router using httpx only.

    Order: Gemini -> Cloudflare Workers AI -> Groq -> OpenRouter.
    - 4 s total time budget across attempts.
    - On 429/error/timeout, rests that provider for 60 s and tries the next.
    - Enforces daily per-job caps and 4/min commentary cap.
    - Returns None on failure so callers fall back cleanly.
    - Never logs API keys, user names, or emails.
    """

    def __init__(self) -> None:
        self._rest_until: dict[str, float] = {}
        self._daily_date: str = self._today()
        self._daily_counts: dict[str, int] = {}
        self._commentary_minute_hits: deque[float] = deque()

    @staticmethod
    def _today() -> str:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")

    def _roll_daily_if_needed(self) -> None:
        today = self._today()
        if today != self._daily_date:
            self._daily_date = today
            self._daily_counts.clear()

    def _check_budget(self, job: str) -> bool:
        self._roll_daily_if_needed()
        cap = DAILY_CAPS.get(job, 100)
        if self._daily_counts.get(job, 0) >= cap:
            return False
        if job == "commentary":
            now = time.monotonic()
            while self._commentary_minute_hits and now - self._commentary_minute_hits[0] > 60.0:
                self._commentary_minute_hits.popleft()
            if len(self._commentary_minute_hits) >= COMMENTARY_MAX_PER_MINUTE:
                return False
        return True

    def _consume_budget(self, job: str) -> None:
        self._daily_counts[job] = self._daily_counts.get(job, 0) + 1
        if job == "commentary":
            self._commentary_minute_hits.append(time.monotonic())

    def configured_providers(self) -> list[ProviderConfig]:
        settings = get_settings()
        providers: list[ProviderConfig] = []

        if settings.gemini_api_key and settings.gemini_model:
            providers.append(
                ProviderConfig(
                    name="gemini",
                    url="https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
                    api_key=settings.gemini_api_key,
                    model=settings.gemini_model,
                )
            )
        if settings.cf_account_id and settings.cf_api_token and settings.cf_model:
            providers.append(
                ProviderConfig(
                    name="cloudflare",
                    url=f"https://api.cloudflare.com/client/v4/accounts/{settings.cf_account_id}/ai/v1/chat/completions",
                    api_key=settings.cf_api_token,
                    model=settings.cf_model,
                )
            )
        if settings.groq_api_key and settings.groq_model:
            providers.append(
                ProviderConfig(
                    name="groq",
                    url="https://api.groq.com/openai/v1/chat/completions",
                    api_key=settings.groq_api_key,
                    model=settings.groq_model,
                )
            )
        if settings.openrouter_api_key and settings.openrouter_model:
            providers.append(
                ProviderConfig(
                    name="openrouter",
                    url="https://openrouter.ai/api/v1/chat/completions",
                    api_key=settings.openrouter_api_key,
                    model=settings.openrouter_model,
                )
            )
        return providers

    def _is_resting(self, name: str, now: float) -> bool:
        return self._rest_until.get(name, 0.0) > now

    def _rest(self, name: str, now: float, duration: float = COOLDOWN_SECONDS) -> None:
        self._rest_until[name] = now + duration

    async def chat_completion(
        self,
        job: str,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int = 120,
        temperature: float = 0.3,
    ) -> tuple[str | None, str | None]:
        """Return (content, provider_name) or (None, None) on any failure/budget limit."""
        providers = self.configured_providers()
        if not providers:
            metrics.record_llm_call(None, 0.0, False, "no_keys")
            return None, None

        if not self._check_budget(job):
            metrics.record_llm_call(None, 0.0, False, "daily_or_rate_cap")
            logger.info("llm_skipped job=%s outcome=cap_reached", job)
            return None, None

        deadline = time.monotonic() + TOTAL_BUDGET_SECONDS

        async with httpx.AsyncClient() as client:
            for provider in providers:
                now = time.monotonic()
                if self._is_resting(provider.name, now):
                    continue
                remaining = deadline - now
                if remaining <= 0.2:
                    metrics.record_llm_call(None, 0.0, False, "budget_exhausted")
                    return None, None

                attempt_started = time.perf_counter()
                try:
                    resp = await client.post(
                        provider.url,
                        headers={
                            "Authorization": f"Bearer {provider.api_key}",
                            "Content-Type": "application/json",
                        },
                        json={
                            "model": provider.model,
                            "messages": [
                                {"role": "system", "content": system_prompt},
                                {"role": "user", "content": user_prompt},
                            ],
                            "max_tokens": max_tokens,
                            "temperature": temperature,
                        },
                        timeout=min(remaining, 3.5),
                    )
                    latency_ms = (time.perf_counter() - attempt_started) * 1000.0

                    if resp.status_code == 429 or resp.status_code >= 500:
                        self._rest(provider.name, time.monotonic())
                        logger.warning(
                            "llm_attempt job=%s provider=%s status=%s latency_ms=%.1f outcome=resting",
                            job,
                            provider.name,
                            resp.status_code,
                            latency_ms,
                        )
                        continue
                    if resp.status_code >= 400:
                        backoff = (
                            CLIENT_ERROR_COOLDOWN_SECONDS
                            if resp.status_code in (401, 403, 404)
                            else COOLDOWN_SECONDS
                        )
                        self._rest(provider.name, time.monotonic(), duration=backoff)
                        logger.warning(
                            "llm_attempt job=%s provider=%s status=%s latency_ms=%.1f outcome=client_error cooldown_s=%d",
                            job,
                            provider.name,
                            resp.status_code,
                            latency_ms,
                            int(backoff),
                        )
                        continue

                    data = resp.json()
                    content = (
                        data.get("choices", [{}])[0]
                        .get("message", {})
                        .get("content", "")
                    )
                    if not isinstance(content, str) or not content.strip():
                        self._rest(provider.name, time.monotonic())
                        continue

                    self._consume_budget(job)
                    metrics.record_llm_call(provider.name, latency_ms, True, "ok")
                    logger.info(
                        "llm_attempt job=%s provider=%s latency_ms=%.1f outcome=ok",
                        job,
                        provider.name,
                        latency_ms,
                    )
                    return content.strip(), provider.name

                except (httpx.TimeoutException, httpx.HTTPError, ValueError, KeyError, asyncio.TimeoutError) as exc:
                    latency_ms = (time.perf_counter() - attempt_started) * 1000.0
                    self._rest(provider.name, time.monotonic())
                    logger.warning(
                        "llm_attempt job=%s provider=%s latency_ms=%.1f outcome=error type=%s",
                        job,
                        provider.name,
                        latency_ms,
                        type(exc).__name__,
                    )
                    continue

        metrics.record_llm_call(None, 0.0, False, "all_failed")
        return None, None


def extract_json_object(raw: str | None) -> dict | None:
    """Safely parse the first JSON object from an LLM reply."""
    if not raw:
        return None
    text = raw.strip()
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, dict) else None
    except ValueError:
        pass
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end > start:
        try:
            parsed = json.loads(text[start : end + 1])
            return parsed if isinstance(parsed, dict) else None
        except ValueError:
            return None
    return None


llm_router = FreeAIRouter()
