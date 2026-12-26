# agent.md: Krikbuzz Live

## Mission
Real-time cricket match centre. Deadline: Sun 27 Dec 2026, 11:59 PM IST.
Scoring: 50% live-link tests, 50% code walkthrough. Working on the live link beats extra features.

## Stack (Zero-Cost Guide Decisions)
- Hosting: Render free web service (Docker, Singapore), kept awake with UptimeRobot 5-minute check on `/api/health`.
- Database: Supabase free PostgreSQL (Singapore) via Session pooler (`postgresql+asyncpg`), pool size 5. RLS enabled on all tables with no public policies.
- Backend: FastAPI, native WebSockets, async SQLAlchemy, Alembic, bcrypt (off event loop via `asyncio.to_thread`), PyJWT.
- Frontend: React + Vite + Tailwind + `vite-plugin-pwa` + `recharts` + Web Speech API (built and served by FastAPI).
- AI Router: `httpx` only, OpenAI-compatible endpoints in order: Gemini Flash-Lite -> Cloudflare Workers AI -> Groq -> OpenRouter -> deterministic templates/keywords. 4 s total budget, 60 s cooldown on 429/error.
- Replay: Current `game_no` only; `seq` is strictly increasing per match and never resets. Prune games older than the last three.
- Tests: pytest (unit + contract), `scripts/load_test.py` (50 clients).
- Redis: Not deployed for single-instance free tier (documented scaling path only).

## Layout
    app/main.py config.py db.py models.py schemas.py errors.py deps.py
    app/routers/   auth matches predictions chat ask metrics
    app/services/  scoreboard simulator hub scoring ratelimit llm moderation ask_engine commentary templates_bank.json summary metrics
    alembic/       async migrations with RLS
    web/           React + Vite + Tailwind + PWA client
    tests/         unit + contract
    scripts/load_test.py

## Commands
    pip install -r requirements.txt
    alembic upgrade head
    uvicorn app.main:app --reload
    pytest -q
    python scripts/load_test.py --url http://localhost:8000 --clients 50

## Invariants (never break)
1. Order: store ball, commit, broadcast, then AI commentary as a separate event.
2. The LLM never blocks the feed or a ball transaction. Every call has a timeout and fallback.
3. seq is gapless and strictly increasing per match, and never resets.
4. Predictions, scoring, replay and Q&A are scoped by game_no.
5. One scoreboard function. Only legal balls advance the over. `over_no` in DB, `over` in API.
6. Roles and prediction locks are enforced on the server under the match row lock.
7. Blocked chat is never stored or broadcast.
8. Numbers in AI answers come from parameterised SQL only.
9. No secrets in the repo.

## API
GET /api/health -> {"status":"ok"} (no DB, no AI)
POST /api/auth/signup {email,password,name} -> {token,user}
POST /api/auth/login {email,password} -> {token,user}
GET /api/auth/me -> {user}
GET /api/matches
GET /api/matches/:id/balls?since=seq -> {"balls":[...], "scoreboard":{...}, "game_no":...}
WS /ws?matchId=&since=   (messages: type "ball", integer seq; echo mode if no matchId)
POST /api/matches/:id/predictions {innings,over,bucket: "0-5"|"6-10"|"11+"}
GET /api/matches/:id/predictions/me
GET /api/matches/:id/leaderboard
POST /api/matches/:id/chat {text}   (422 blocked, 429 limited)
GET /api/matches/:id/chat
POST /api/matches/:id/ask {question} -> {"answer", "intent", "data", "refused"}
GET /api/matches/:id/summaries
POST /api/matches/:id/simulate      (admin only)
GET /api/metrics
Codes: 400 (override FastAPI's 422 for validation), 401, 403, 404, 409, 422, 429.
Errors: {"error":{"code","message"}}

## Env (.env.example)
DATABASE_URL, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, GEMINI_API_KEY, GEMINI_MODEL, CF_ACCOUNT_ID, CF_API_TOKEN, CF_MODEL, GROQ_API_KEY, GROQ_MODEL, OPENROUTER_API_KEY, OPENROUTER_MODEL, BALL_INTERVAL_SECONDS=3

## Build order (finish and test each before the next)
- [x] Context and rules (agent.md updated with guide decisions)
- [ ] Deploy skeleton (health + WS echo + Dockerfile + render.yaml)
- [ ] Schema and auth (models, Alembic + RLS, bcrypt off loop, JWT, admin seed)
- [ ] Simulator and scoreboard (shared compute_scoreboard, gapless seq, chase end, pruning)
- [ ] Hub and reconnect replay (bounded queue per socket, subscribe-buffer-replay-flush)
- [ ] Predictions and leaderboard (row lock, 409 duplicate/late, idempotent scoring by game_no)
- [ ] Chat, rate limit, moderation (5/10s sliding window, regex + AI + keyword fallback)
- [ ] Commentary and Ask the match (free AI router, templates, SQL-grounded Ask, innings summary)
- [ ] UI states, PWA, accessibility, judge features (Recharts, Voice Ask, Drop my connection)
- [ ] Tests, load test, CI, README

## Bonus backlog (included where clean & zero-cost)
- PWA with offline last scorecard (`vite-plugin-pwa`)
- Voice Ask via Web Speech API (hidden where unsupported)
- G2 innings summary (exactly 3 highlights validated JSON)
- Metrics page (connected sockets, p95 broadcast latency, LLM latency & fallback rate)
- Over-by-over Recharts chart, projected score, dark mode
- "Drop my connection" button & "How I know this" Ask panel

## Working rules
- Zero total cost: no paid services or cards.
- Keep invariants and API contract intact.
- Do not copy code without verifying LICENSE and crediting in README.
- Never print or commit secrets.
- Mark clearly anything untested due to missing credentials/services.
