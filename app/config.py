from functools import lru_cache
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "sqlite+aiosqlite:///./krikbuzz_dev.db"
    jwt_secret: str = "dev-insecure-secret-change-me-in-production"
    jwt_algorithm: str = "HS256"
    jwt_exp_hours: int = 24

    admin_email: str = "admin@krikbuzz.com"
    admin_password: str = "AdminPass123!"
    admin_name: str = "Match Admin"

    # Optional Supabase Auth (Google OAuth)
    supabase_url: str = ""
    supabase_publishable_key: str = ""

    # Free AI fallback chain (Guide Section 5.1 & 5.2)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash-lite"

    cf_account_id: str = ""
    cf_api_token: str = ""
    cf_model: str = "@cf/meta/llama-3.1-8b-instruct"

    groq_api_key: str = ""
    groq_model: str = "llama-3.1-8b-instant"

    openrouter_api_key: str = ""
    openrouter_model: str = "meta-llama/llama-3.1-8b-instruct:free"

    ball_interval_seconds: float = 3.0
    demo_overs_per_innings: int = 5
    auto_start_simulator: bool = True

    # Safety & operational caps
    force_https: bool = False
    db_pool_size: int = 5
    db_max_overflow: int = 5
    max_chat_length: int = 300
    max_question_length: int = 240
    ws_queue_maxsize: int = 64
    keep_games_count: int = 3

    @field_validator("database_url")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        """Render/Heroku give postgres:// URLs; SQLAlchemy async needs postgresql+asyncpg://."""
        url = value.strip()
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                url = "postgresql+asyncpg://" + url[len(prefix):]
                break
        if url.startswith("postgresql+asyncpg://"):
            parts = urlsplit(url)
            new_query: list[tuple[str, str]] = []
            has_ssl = False
            for k, v in parse_qsl(parts.query, keep_blank_values=False):
                kl = k.lower()
                if kl == "channel_binding":
                    # asyncpg does not accept libpq's channel_binding parameter (added by Neon).
                    continue
                if kl == "sslmode":
                    if v.lower() in {"require", "verify-ca", "verify-full", "prefer"}:
                        new_query.append(("ssl", "require"))
                        has_ssl = True
                    continue
                if kl == "ssl":
                    has_ssl = True
                new_query.append((k, v))
            # Avoid duplicate ssl query params if both were present
            if has_ssl:
                dedup: dict[str, str] = {}
                for k, v in new_query:
                    dedup[k] = v
                new_query = list(dedup.items())
            url = urlunsplit(parts._replace(query=urlencode(new_query)))
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()
