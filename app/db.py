from collections.abc import AsyncGenerator
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool, StaticPool

from app.config import get_settings


class Base(DeclarativeBase):
    pass


def _build_engine() -> AsyncEngine:
    settings = get_settings()
    url = settings.database_url
    kwargs: dict = {"future": True, "pool_pre_ping": True}

    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
        if ":memory:" in url:
            kwargs["poolclass"] = StaticPool
    else:
        # Supabase Session pooler over IPv4: pool size 5 per guide
        kwargs["pool_size"] = settings.db_pool_size
        kwargs["max_overflow"] = settings.db_max_overflow
        if "asyncpg" in url:
            # Avoid prepared statement collisions with PgBouncer/pooler when applicable
            kwargs["connect_args"] = {"statement_cache_size": 0}

    return create_async_engine(url, **kwargs)


engine: AsyncEngine = _build_engine()
SessionLocal = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)


def reconfigure_engine(database_url: str, use_null_pool: bool = False) -> None:
    """Reconfigure engine and session factory (used by tests)."""
    global engine, SessionLocal
    kwargs: dict = {"future": True, "pool_pre_ping": not use_null_pool}
    if database_url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
        if ":memory:" in database_url:
            kwargs["poolclass"] = StaticPool
        elif use_null_pool:
            kwargs["poolclass"] = NullPool
    else:
        if use_null_pool:
            kwargs["poolclass"] = NullPool
        else:
            settings = get_settings()
            kwargs["pool_size"] = settings.db_pool_size
            kwargs["max_overflow"] = settings.db_max_overflow
        if "asyncpg" in database_url:
            kwargs["connect_args"] = {"statement_cache_size": 0}
    engine = create_async_engine(database_url, **kwargs)
    SessionLocal = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    async with SessionLocal() as session:
        yield session
