# Krikbuzz Live

**A real-time cricket match centre built for fans who want speed, clarity, and stats they can actually trust.**

Instead of refreshing cluttered scoreboards or chasing broken streams, **Krikbuzz Live** brings four concurrent live matches, ball-by-ball commentary, full batting and bowling scorecards, interactive over tracking, live predictions, moderated fan chat, voice-enabled stat Q&A, and cricket news together into one responsive, offline-capable web app.

## Live Deployment

- **Deployed Live App**: **[https://krikbuzz-live.embarko.app](https://krikbuzz-live.embarko.app)** *(public, works in incognito — no login required to browse live matches)*
- **GitHub Repository**: [https://github.com/jeevandj2008s-byte/Krickbuzzz](https://github.com/jeevandj2008s-byte/Krickbuzzz)
- **Architecture & Data Model**: [ARCHITECTURE.md](ARCHITECTURE.md)

---

## Feature Status

| Area | Status | Notes |
|---|---|---|
| Live multi-match scoreboard & switcher (`demo`, `eng-sa`, `pak-nz`, `rcb-csk`) | **Done** | 4 concurrent simulators, circular team flags, live chase equation, rolling digits |
| Realtime WebSocket feed + reconnect replay | **Done** | Gapless `seq`, bounded queue, exponential backoff, "Drop my connection" demo button |
| Full tabular batting & bowling scorecards | **Done** | Semantic HTML `<table>` for Innings Totals, Batting (`R/B/4s/6s/SR`), Bowling (`O/M/R/W/Econ`) |
| Interactive over-by-over ball tracker & chart | **Done** | Plain-English color key, hover readout, click-two-cells range sum, Recharts runs-per-over chart |
| Predictions & live leaderboard | **Done** | Atomic server-side lock & duplicate checks (`409`), `10` exact / `3` adjacent / `0` scoring |
| Moderated fan chat | **Done** | `5 msgs / 10s` rate limit (`429`), regex + AI moderation (`422` blocked, never stored/broadcast) |
| Ask the Match (text + animated `VoiceNote`) | **Done** | 8 fixed intents → parameterised SQL, number validation, refusals, "How I know this" proof |
| Cricket news, schedules & watchlist alerts | **Done** | Search, sliding series/category filters, local Wikimedia Commons photos, story reader modal |
| Auth, Google OAuth & Guest access | **Done** | Email/password (bcrypt), JWT Bearer, optional Supabase Google OAuth, one-click Guest account |
| Custom profile photo & notification settings | **Done** | Client-side `JPG`/`PNG`/`WebP` (≤ 2 MB) avatar upload, favorite team, browser alert opt-in |
| Offline PWA & royal black glass UI | **Done** | `vite-plugin-pwa`, offline saved scoreboard, cursor-tracking grayish-black fade glass theme, `IBM Plex Sans`/`Mono` |
| Security hardening & CI | **Done** | Security headers/CSP, `FORCE_HTTPS`, audit logs, Postgres RLS, path-traversal guard, green GitHub Actions |

---

## Test Logins

- **Guest account (no password required)**: Open the app, click the top-right **Profile icon** → **Sign in / Guest account** → click **Guest account** to chat, predict overs, and explore immediately as a non-privileged fan.
- **Sign up your own fan account**: Use **Sign up** inside the login screen with any valid email and an 8+ character password.
- **Admin account (simulator controls)**: Configured strictly via environment variables (`ADMIN_EMAIL` / `ADMIN_PASSWORD`) — never hardcoded or committed to the repository.

---

## Local Setup

```bash
# 1. Backend
python -m venv .venv
.venv\Scripts\activate      # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # macOS/Linux: cp | Windows PowerShell: Copy-Item .env.example .env
# Edit .env with your own values (omit DATABASE_URL to use local SQLite)

alembic upgrade head
uvicorn app.main:app --reload

# 2. Frontend (separate terminal or pre-build once)
cd web
npm install
npm run build               # Builds web/dist served directly by FastAPI on http://127.0.0.1:8000

# 3. Tests & 50-client WebSocket load test
pytest -q
python scripts/load_test.py --url http://127.0.0.1:8000 --clients 50 --duration 12
```

Configuration placeholders are documented in [`.env.example`](.env.example).

---

## Required Endpoints

All documented REST and WebSocket routes are preserved verbatim:

| Method & Path | Purpose |
|---|---|
| `GET /api/health` | Health check (`{"status":"ok"}`, no DB/AI) |
| `POST /api/auth/signup` | Register a fan account (`201`, rejects `role` field) |
| `POST /api/auth/login` | Sign in (bcrypt + sliding-window rate limit) |
| `GET /api/auth/me` | Current authenticated user |
| `POST /api/auth/demo` | One-click non-privileged Guest fan JWT |
| `GET /api/auth/config` | Public auth config (`google_oauth_enabled`) |
| `POST /api/auth/oauth` | Supabase Google OAuth token exchange |
| `GET /api/matches` | Match list with live scoreboards |
| `GET /api/matches/{match_id}/balls` | Current game balls ordered by `seq` (`?since=`) |
| `WS /ws` | Echo mode (no `matchId`) or live match stream + replay (`?matchId=&since=`) |
| `POST /api/matches/{match_id}/predictions` | Submit over prediction (`0-5`, `6-10`, `11+`; `409` dup/locked) |
| `GET /api/matches/{match_id}/predictions/me` | Current user's picks + next open over |
| `GET /api/matches/{match_id}/leaderboard` | Ranked fans by prediction points |
| `GET /api/matches/{match_id}/chat` | Recent chat messages |
| `POST /api/matches/{match_id}/chat` | Send moderated message (`422` blocked, `429` rate limit) |
| `POST /api/matches/{match_id}/ask` | SQL-grounded stat Q&A (`answer`, `intent`, `data`, `refused`) |
| `GET /api/matches/{match_id}/summaries` | Innings highlight summaries |
| `POST /api/matches/{match_id}/simulate` | Admin-only simulator controls (`401`/`403` otherwise) |
| `GET /api/metrics` | Connected sockets, p95 broadcast latency, LLM metrics |

---

## Verification

| Check | Result |
|---|---|
| GitHub Actions CI (`test-backend` on PostgreSQL 16 + `alembic upgrade head` + `pytest -q`) | **Success** |
| GitHub Actions CI (`build-frontend` on Node 22) | **Success** |
| Local `pytest -q` (unit + contract tests) | **22 passed** |
| 50-client concurrent WebSocket load test | **50 / 50 connected · 0 errors · 0 gaps · 0 duplicates · 64.14 ms p95 latency** |
| Live security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `CSP`) | **Verified** |
| Dependency checks | `npm audit --audit-level=high`: **0 high/critical**; `pip check`: **clean** |

---

## AI Usage Log

| Stage | How AI Was Used | Verification & Safeguards |
|---|---|---|
| **Runtime AI router** (`app/services/llm.py`) | Async commentary enhancement (wickets/sixes only), chat moderation fallback, and optional Ask phrasing via Gemini → Cloudflare Workers AI → Groq → OpenRouter (zero-key template fallback). | Strict `4s` budget, `60s` / `900s` error cooldowns, daily caps, reply number-grounding guard, never logs keys or user emails/names. |
| **Development & refactoring** | Used **Antigravity** (AI coding agent) to scaffold FastAPI/React components, apply Figma tokens, build tabular scorecards, `VoiceNote`, `OversHeatmap`, `SlidingFilterBar`, diagnose Alembic/asyncpg CI failures, harden security headers/uploads, and deploy to Embarko. | Every change reviewed via `pytest`, `alembic upgrade head`, `vite build`, 50-client WS load test, GitHub Actions CI, and live endpoint checks. |
| **Media assets** | Real match and stadium photography in `web/public/news/` sourced from Wikimedia Commons (previous temporary generated draft images were replaced). | Stored locally in `web/public/news/` and verified HTTP `200`. |

---

## Project Layout

```text
app/                FastAPI backend (routers, services, models, DB, schemas)
alembic/            Schema migrations & PostgreSQL RLS lockdown
web/                React 19 + Vite 6 + Tailwind v4 + PWA frontend
scripts/            50-client WebSocket load test verifier
tests/              Automated unit and contract tests (pytest)
ARCHITECTURE.md     System diagrams, ER data model, invariants & trade-offs
Dockerfile          Multi-stage Docker build (Node 22 + Python 3.12)
render.yaml         Render Blueprint (web service + free Postgres)
```

---

## Credits

Built with FastAPI, SQLAlchemy, Alembic, PyJWT, bcrypt, httpx, React, Tailwind CSS, Recharts, and `vite-plugin-pwa`. Auth & fan-out patterns inspired by `fastapi/full-stack-fastapi-template` (MIT) and `umairjutt/realtime-chat-fastapi` (MIT).
