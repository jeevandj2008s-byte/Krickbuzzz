import os
import sys
import tempfile
from pathlib import Path

ROOT_DIR = str(Path(__file__).resolve().parent.parent)
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

import pytest
import pytest_asyncio

# Configure isolated test environment before importing app modules.
_TEMP_DB_FILE = os.path.join(tempfile.gettempdir(), "krikbuzz_pytest.db")
if os.path.exists(_TEMP_DB_FILE):
    try:
        os.remove(_TEMP_DB_FILE)
    except OSError:
        pass

TEST_DB_URL = os.environ.get("TEST_DATABASE_URL", f"sqlite+aiosqlite:///{_TEMP_DB_FILE}")
os.environ["DATABASE_URL"] = TEST_DB_URL
os.environ["JWT_SECRET"] = "test-secret-key-for-pytest-only-do-not-use-in-prod"
os.environ["ADMIN_EMAIL"] = "admin@example.com"
os.environ["ADMIN_PASSWORD"] = "TestAdminPass123!"
os.environ["AUTO_START_SIMULATOR"] = "false"
os.environ["GEMINI_API_KEY"] = ""
os.environ["CF_API_TOKEN"] = ""
os.environ["GROQ_API_KEY"] = ""
os.environ["OPENROUTER_API_KEY"] = ""

from app.config import get_settings
get_settings.cache_clear()

from app import db as db_mod
# Use NullPool in tests so asyncpg/SQLite connections never cross pytest-asyncio event loops.
db_mod.reconfigure_engine(TEST_DB_URL, use_null_pool=True)

from app.main import seed_initial_data
from app.services.ratelimit import ask_limiter, chat_limiter, login_limiter


@pytest_asyncio.fixture(scope="function")
async def reset_db():
    """Recreate schema cleanly and re-seed demo match + admin for each test function."""
    chat_limiter.reset()
    login_limiter.reset()
    ask_limiter.reset()

    async with db_mod.engine.begin() as conn:
        await conn.run_sync(db_mod.Base.metadata.drop_all)
        await conn.run_sync(db_mod.Base.metadata.create_all)

    await seed_initial_data()
    yield
    await db_mod.engine.dispose()
