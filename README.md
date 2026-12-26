# Krikbuzz Live

Real-time cricket match centre built with **FastAPI**, **WebSockets**, **SQLAlchemy**, **Alembic**, and **React 19 + Vite + Tailwind CSS v4**.
Follow four concurrent live matches with ball-by-ball commentary, proper tabular batting & bowling scorecards, interactive over-by-over ball trackers, predictions with live leaderboards, moderated fan chat, voice-enabled SQL-grounded AI Q&A, cricket news, live alerts, Supabase Google OAuth + Guest access, and offline PWA support.

Designed to run at **$0 cost** on Render (Docker) + Supabase Free PostgreSQL + free OpenAI-compatible AI fallbacks with deterministic templates.

---

## Key Features

### Match Centre & UI
- **Royal Obsidian Black Glass UI**: Deep `#050507` / `#0B0B0E` / `#0F0F13` dark theme accented with `#007AFF` electric blue, `#FFFFFF` primary ink, `#AAAAAA` muted ink, frosted glass navigation pills, GPU-composited sliding filter capsules (`SlidingFilterBar`), and `IBM Plex Sans` + `IBM Plex Mono` typography.
- **4 Concurrent Simulated Live Matches**: Switch seamlessly between `demo` (India vs Australia), `eng-sa` (England vs South Africa), `pak-nz` (Pakistan vs New Zealand), and `rcb-csk` (Bengaluru vs Chennai) with crisp offline-safe circular SVG flags/crests (`TeamBadge`).
- **Home, Live Matches & News Views**:
  - Hero stadium banner, live search bar, and series filters (`All Matches`, `ICC World Cup`, `Asia Cup`, `Bilateral`, `T20 League`).
  - Live match cards + **Next Matches & Updates** schedule (`DELAYED` / `UPCOMING` badges with interactive notification watchlist bells).
  - **Cricket News & Stories** with category filters, article reader modal, and local Wikimedia Commons stadium/match photography under `web/public/news/`.
- **Tabular Batting & Bowling Scorecards** (`ScorecardTab.jsx`): Proper semantic HTML `<table>` layouts computed live from the ball-by-ball stream — Innings Totals, Batting (`Batter`, `Dismissal`, `R`, `B`, `4s`, `6s`, `SR`, `Extras`, `Total`), and Bowling (`Bowler`, `O`, `M`, `R`, `W`, `Econ`), with an Innings 1/2 switcher.
- **Interactive Over-by-Over Ball Tracker** (`OversHeatmap.jsx`): Plain-English color-coded grid showing every delivery per over, permanent color key, hover/focus readout, and click-two-cells range sum.
- **Custom Profile & Live Alerts** (`ProfileDrawer.jsx`, `NotificationsMenu.jsx`): Upload a profile picture (cropped locally to `160×160` in `localStorage`), set display name, favorite team flag, notification toggles, and optional browser notifications.
- **Voice Ask (`VoiceNote.jsx`)**: Animated expanding recording bar with Web Audio `AnalyserNode` waveform levels, `M:SS` timer, live interim transcript, discard (`Esc`), send confirmation check, and detailed Web Speech API error diagnostics.
- **Custom Crossed-Bats App Icon & PWA**: Auto-cropped square icons (`logo.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`) and offline-capable service worker via `vite-plugin-pwa`.

### Real-Time Backend & AI
- **Auth & Roles (`M1`)**: bcrypt hashing off the event loop (`asyncio.to_thread`), HS256 JWT Bearer tokens, `require_auth` / `require_admin`, Supabase Google OAuth exchange (`POST /api/auth/oauth`, `GET /api/auth/config`), one-click **Guest account** (`POST /api/auth/demo`), signup forbids `role` injection, login rate limiting, uniform `{"error":{"code","message"}}` JSON errors.
- **Live Feed & Scoreboard (`M2`)**: gapless per-match `seq` assigned under match row lock, `over_no` in Postgres (`over` in API), single shared `compute_scoreboard()` function, legal balls only advance overs, chase target ends innings 2 immediately, tie handling, run-outs excluded from bowler wickets.
- **Realtime & Replay (`M3`)**: subscribe → buffer → replay current `game_no` from DB → flush without duplicates → live stream. Bounded `asyncio.Queue` per socket disconnects slow consumers rather than silently dropping messages. Exponential backoff + jitter, ping/pong heartbeats, and **"Drop my connection"** demo button.
- **Predictions & Leaderboard (`M4`)**: server-side lock & insert in one transaction under match row lock, `409` on duplicate or late, `10` exact / `3` adjacent / `0` otherwise, idempotent scoring scoped by `game_no`.
- **Moderated Fan Chat (`M5`)**: 5 messages / 10 s sliding window (`429`), regex pre-check + AI classifier (`422` blocked, never stored or broadcast), keyword fallback, plain-text rendering against XSS.
- **AI Commentary & Ask the Match (`M6`)**: zero-key template bank (`app/services/templates_bank.json`); AI called only for wickets/sixes when clients are connected. Ask classifies into 8 fixed intents, executes **parameterised SQL** on the current game, refuses weather/ages/predictions/injections, validates every number in replies, and exposes `intent` & `data` under **"How I know this"**.

---

## Architecture

```mermaid
flowchart LR
  Client["React 19 + Vite + PWA Client"] -->|REST & WS| API["FastAPI (single process)"]
  API --> DB[("PostgreSQL (Supabase RLS) / SQLite dev")]
  Sim["Simulator Tasks (4 concurrent matches)"] -->|"Lock row → next_seq → commit"| DB
  Sim -->|"Broadcast ball + scoreboard"| Hub["WS Hub (bounded queue/socket)"]
  Hub --> Client
  Sim -.->|"Wicket / Six only (async)"| AI["Free AI Router (4s budget)"]
  AI -.->|"Gemini → CF → Groq → OpenRouter → Template"| Hub
```

**Core invariant**: store ball → commit → broadcast → schedule background AI commentary as a separate `commentary` event. The LLM never blocks the live feed or a database transaction.

---

## Local Setup

### 1. Backend
```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux/macOS:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# Edit .env as needed (DATABASE_URL, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, optional SUPABASE_*/AI keys)

alembic upgrade head
uvicorn app.main:app --reload
```

For quick local dev without Postgres, omit `DATABASE_URL` (defaults to SQLite `krikbuzz_dev.db`).

### 2. Frontend
```bash
cd web
npm install
npm run dev       # Dev server on :5173 proxying /api and /ws to :8000
npm run build     # Builds web/dist served directly by FastAPI on :8000
```

### 3. Tests & Load Test
```bash
pytest -q
python scripts/load_test.py --url http://127.0.0.1:8000 --clients 50 --duration 12
```

---

## Environment Variables & Constants (`.env.example`)

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | SQLite local | Supabase Session pooler URL (`postgresql+asyncpg://...`) |
| `JWT_SECRET` | dev-only | Strong random secret (24+ chars) for HS256 JWT signing |
| `JWT_EXP_HOURS` | `24` | Access token lifetime in hours |
| `FORCE_HTTPS` | `false` | Set `true` behind Render/proxy to 307-redirect non-local HTTP → HTTPS |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | env | Seeded admin account credentials (override default in production) |
| `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` | optional | Public publishable key only for Google OAuth sign-in |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | optional | Tier 1 AI provider |
| `CF_ACCOUNT_ID` / `CF_API_TOKEN` / `CF_MODEL` | optional | Tier 2 AI provider (Cloudflare Workers AI) |
| `GROQ_API_KEY` / `GROQ_MODEL` | optional | Tier 3 AI provider |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | optional | Tier 4 AI provider |
| `BALL_INTERVAL_SECONDS` | `3.0` | Demo simulator cadence (seconds) |
| `DEMO_OVERS_PER_INNINGS` | `5` | Overs per innings for simulated matches |
| `AUTO_START_SIMULATOR` | `true` | Auto-start background match simulators on boot |
| `MAX_CHAT_LENGTH` / `MAX_QUESTION_LENGTH` | `300` / `240` | Input length caps for fan chat and Ask Q&A |
| `WS_QUEUE_MAXSIZE` | `64` | Bounded per-socket outbound queue before disconnect+replay |
| `KEEP_GAMES_COUNT` | `3` | Rolling game retention count without resetting `seq` |

> **Never commit `.env`**. It is ignored via `.gitignore`.

---

## Security & Hardening Checklist

### Implemented in Code
- **Hide API keys & purge secrets**: `.env` and `*.db` are gitignored; `git log` history is clean of leaked secrets.
- **Public database key only**: Uses `SUPABASE_PUBLISHABLE_KEY` (never `service_role`).
- **PostgreSQL RLS**: Enabled on all tables in `alembic/versions/0001_initial_schema.py` with no public policies.
- **Server-side auth & RBAC**: `require_auth` / `require_admin` validate HS256 JWT + DB user record on every protected route.
- **Password hashing**: `bcrypt` runs off the event loop via `asyncio.to_thread`.
- **Rate limiting**: Sliding-window limiters on login (`429`) and chat (`5 msgs / 10s`, `429`).
- **Field tampering blocked**: Pydantic `extra="forbid"` and hardcoded `role="fan"` on signup, Guest demo, and OAuth exchange.
- **Audit logging**: Structured `krikbuzz.audit` logs (`signup_ok`, `login_ok`, `login_failed`, `login_rate_limited`, `oauth_ok`) without logging passwords or tokens.
- **Parameterised SQL**: All queries (including Ask the Match) use SQLAlchemy bound parameters.
- **Input validation & path-traversal guard**: Uniform `400` JSON errors; `serve_spa` enforces `candidate.is_relative_to(dist_root)`.
- **XSS escaping**: React JSX auto-escapes user text; zero `dangerouslySetInnerHTML`.
- **Restricted file uploads**: Client avatar uploader allows only `JPG`/`PNG`/`WebP` (SVG blocked), max `2 MB`, re-encoded to `160×160` JPEG.
- **Trimmed API responses**: `serialize_user` omits `password_hash`; `/api/auth/config` returns public fields only; OAuth `avatar_url` accepts `https://` only.
- **Security headers**: `security_middleware` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy: camera=(), geolocation=(), microphone=(self)`, `Content-Security-Policy`, and `Strict-Transport-Security` over HTTPS.
- **HTTPS redirect & startup warnings**: `FORCE_HTTPS=true` redirects non-local `x-forwarded-proto: http` traffic (`307` → `https://`); startup logs warnings if default `JWT_SECRET` or `ADMIN_PASSWORD` is used with Postgres.

### Deployment To-Do Checklist
- [ ] Set a strong random `JWT_SECRET` (32+ chars) and unique `ADMIN_PASSWORD` in your host dashboard.
- [ ] Set `FORCE_HTTPS=true` and `DATABASE_URL=postgresql+asyncpg://...` (Supabase Session pooler).
- [ ] Set `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` if enabling Google OAuth, and add your production callback URL in Supabase Auth.
- [ ] *(Optional)* Add bot protection (Cloudflare Turnstile / hCaptcha) to `/api/auth/signup` and `/api/auth/login`.
- [ ] *(Optional)* Run `npm audit` and `pip-audit` in CI on every PR (latest local scan: `npm audit --audit-level=high` reported **0 high/critical**; `pip check` reported **no broken requirements**).
- [ ] *(Optional)* Migrate Bearer JWTs to `HttpOnly; Secure; SameSite=Lax` cookies if you prefer cookie-based sessions with CSRF tokens.

---

## API Contract

| Method & Path | Notes |
|---|---|
| `GET /api/health` | `{"status":"ok"}` (no DB / AI) |
| `GET /api/auth/config` | Public auth config (e.g. `google_oauth_enabled`) |
| `POST /api/auth/signup` | `{email, password, name}` → `201 {token, user}` (no role accepted) |
| `POST /api/auth/login` | `{email, password}` → `{token, user}` (rate limited) |
| `POST /api/auth/oauth` | Supabase Google OAuth token exchange → `{token, user}` |
| `POST /api/auth/demo` | One-click Guest fan session → `{token, user}` |
| `GET /api/auth/me` | Current authenticated user |
| `GET /api/matches` | Match list (`demo`, `eng-sa`, `pak-nz`, `rcb-csk`) with live scoreboards |
| `GET /api/matches/:id/balls?since=seq` | Current game balls ordered by `seq` |
| `WS /ws?matchId=&since=` | Live stream + reconnect replay (echo mode without `matchId`) |
| `POST /api/matches/:id/predictions` | `{innings, over, bucket}` (`0-5`, `6-10`, `11+`; `409` dup/locked) |
| `GET /api/matches/:id/predictions/me` | Own picks + next open over |
| `GET /api/matches/:id/leaderboard` | Ranked users with points |
| `POST /api/matches/:id/chat` | `{text}` (`422` blocked, `429` rate limit) |
| `GET /api/matches/:id/chat` | Last 50 messages |
| `POST /api/matches/:id/ask` | `{question}` → `{answer, intent, data, refused}` |
| `GET /api/matches/:id/summaries` | Innings summaries (3 highlights each) |
| `POST /api/matches/:id/simulate` | Admin only (`401`/`403` otherwise): `start`, `stop`, `speed`, `step`, `reset` |
| `GET /api/metrics` | Connected sockets, p95 broadcast latency, LLM latency & fallback rate |

---

## Project Structure

```text
app/                    FastAPI backend (routers, services, models, DB, schemas)
  routers/              auth, matches, predictions, chat, ask, metrics
  services/             scoreboard, simulator, hub, scoring, ratelimit, llm, moderation, ask_engine, commentary, summary, metrics
alembic/                Database migrations & Supabase RLS setup
scripts/load_test.py    50-client WebSocket load & gap/duplicate verifier
tests/                  Unit and contract test suite (pytest)
web/                    React 19 + Vite 6 + Tailwind v4 + PWA frontend
  public/               Crossed-bats icons & local Wikimedia Commons cricket photos (news/)
  src/components/       ScoreboardHeader, ScorecardTab, OversHeatmap, LiveMatchesPanel, NewsSection, AskTab, VoiceNote, SlidingFilterBar, ProfileDrawer, ProfileMenu, NotificationsMenu, TeamBadge, AuthScreen, DataPixelArc, PasswordReveal, ...
  src/data/matchExtras.js  Series metadata, upcoming/delayed fixtures & curated news stories
Dockerfile, render.yaml Container deployment config for Render
```

---

## Free-Tier Limits & Notes

- **Render Free Web Service** (Docker, 512 MB, 0.1 CPU): spins down after 15 idle min. Keep awake via UptimeRobot HTTP monitor every 5 min on `/api/health`.
- **Supabase Free Postgres** (500 MB): RLS enabled on all tables with no public policies in `0001_initial_schema.py`. Old games beyond the last 3 are pruned without resetting `seq`.
- **AI Router** (`app/services/llm.py`): 4 s total timeout budget, 60 s cooldown on 429/error. Daily caps: moderation `200`, ask `150`, commentary `150` (max `4`/min). With **all AI keys removed**, every feature works via templates and keyword filters.
- **Simulated / Curated Data**: The 4 live match scores & alerts come from the live FastAPI simulators via WebSockets. Upcoming/delayed fixtures and news stories are curated locally (`web/src/data/matchExtras.js`), and custom profile details/photos/watchlists persist per browser in `localStorage`.

---

## Credits & Media

- News & stadium photographs in `web/public/news/` sourced from Wikimedia Commons.
- Auth dependency and bcrypt/JWT patterns inspired by `fastapi/full-stack-fastapi-template` (MIT).
- Per-socket bounded `asyncio.Queue` fan-out pattern inspired by `umairjutt/realtime-chat-fastapi` (MIT), modified to disconnect and replay rather than silently drop messages.
- Libraries: FastAPI, SQLAlchemy, Alembic, PyJWT, bcrypt, httpx, Recharts (MIT), `vite-plugin-pwa` (MIT), Tailwind CSS (MIT).
