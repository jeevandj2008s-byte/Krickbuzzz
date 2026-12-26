# Architecture — Krikbuzz Live

This document explains how **Krikbuzz Live** is structured, how data flows in real time, the exact database schema, the core invariants that keep scores and predictions trustworthy, and the trade-offs chosen for a free-tier single-process deployment.

---

## 1. System Architecture

```mermaid
flowchart LR
  subgraph Client["Frontend (React 19 + Vite + PWA)"]
    UI["Match Centre UI\n(Home · Live · News · Profile)"]
    WSClient["WebSocket Client\n(Backoff + Heartbeat + Replay)"]
    Offline["Service Worker & localStorage\n(Offline Scoreboard + Prefs)"]
  end

  subgraph Server["Backend (FastAPI — Single Process)"]
    MW["Security Middleware\n(CSP · HSTS · Headers · HTTPS Redirect)"]
    Routers["REST Routers\n(auth · matches · predictions · chat · ask · metrics)"]
    Hub["WS Broadcast Hub\n(Bounded asyncio.Queue / socket)"]
    Sim["Match Simulators\n(4 concurrent asyncio tasks)"]
    Score["Shared Scoreboard\ncompute_scoreboard()"]
    AI["Free AI Router\n(4s budget · 15m 404 backoff)"]
  end

  DB[("Database\nPostgreSQL (RLS) / SQLite")]

  UI -->|REST / JSON| MW --> Routers
  WSClient <-->|WS /ws?matchId=&since=| Hub
  Routers --> DB
  Routers --> Score
  Sim -->|"Lock match row → assign seq → commit"| DB
  Sim --> Score
  Sim -->|"Broadcast ball + scoreboard"| Hub
  Sim -.->|"Wickets & sixes only (async)"| AI
  AI -.->|"Gemini → CF → Groq → OpenRouter → Template"| Hub
  UI --> Offline
```

### Core Pipeline Invariant
> **Store ball → commit transaction → compute scoreboard → broadcast to sockets → schedule AI commentary separately as an async `commentary` event.**

The LLM router never holds a database transaction open and never blocks ball delivery. If every external AI provider is down, rate-limited, or unconfigured, the app falls back to deterministic templates (`app/services/templates_bank.json`) and keyword moderation rules seamlessly.

---

## 2. WebSocket Connect, Replay & Backpressure Flow

```mermaid
sequenceDiagram
  participant C as Client (React)
  participant H as WS Hub
  participant D as Database

  C->>H: Connect WS /ws?matchId=demo&since=12
  H->>H: Subscribe socket (replaying=true, buffer live msgs)
  H->>D: Query Match + current game Balls (seq > 12)
  D-->>H: Missed balls [13, 14] + scoreboard
  loop For each missed ball
    H-->>C: {"type":"ball","seq":13,"replayed":true,...}
  end
  H-->>C: {"type":"replay_done","replayed":2,"last_seq":14}
  H->>H: Flush buffered live balls with seq not in sent_seqs
  H-->>C: Live stream continues (gapless, duplicate-free)
  Note over H,C: Bounded asyncio.Queue per socket (64 msgs).<br/>Slow consumers are disconnected and replay on reconnect.
```

---

## 3. Data Model

All 7 tables match [`app/models.py`](app/models.py) and [`alembic/versions/0001_initial_schema.py`](alembic/versions/0001_initial_schema.py). On PostgreSQL, Row Level Security (`RLS`) is enabled on every table with no public policies so direct database access is locked down.

```mermaid
erDiagram
  USERS ||--o{ PREDICTIONS : places
  USERS ||--o{ CHAT_MESSAGES : sends
  USERS ||--o{ ASK_LOGS : asks
  MATCHES ||--o{ BALLS : records
  MATCHES ||--o{ PREDICTIONS : receives
  MATCHES ||--o{ CHAT_MESSAGES : hosts
  MATCHES ||--o{ INNINGS_SUMMARIES : summarizes
  MATCHES ||--o{ ASK_LOGS : logs

  USERS {
    int id PK
    string email UK
    string password_hash
    string name
    string role
    timestamptz created_at
  }

  MATCHES {
    string id PK
    string team_a
    string team_b
    string status
    int overs_per_innings
    int game_no
    int next_seq
    timestamptz created_at
  }

  BALLS {
    int id PK
    string match_id FK
    int game_no
    int seq
    int innings
    int over_no
    int ball_in_over
    bool is_legal
    string batter
    string non_striker
    string bowler
    int runs_bat
    int extras
    string extra_type
    bool wicket
    string wicket_type
    string player_out
    text commentary
    timestamptz created_at
  }

  PREDICTIONS {
    int id PK
    int user_id FK
    string match_id FK
    int game_no
    int innings
    int over_no
    string bucket
    int points
    timestamptz created_at
  }

  CHAT_MESSAGES {
    int id PK
    string match_id FK
    int user_id FK
    text text
    timestamptz created_at
  }

  INNINGS_SUMMARIES {
    int id PK
    string match_id FK
    int game_no
    int innings
    json highlights
    timestamptz created_at
  }

  ASK_LOGS {
    int id PK
    string match_id FK
    int user_id FK
    text question
    string intent
    json result
    timestamptz created_at
  }
```

### Key Constraints & Indexes
- **`balls`**: Unique `(match_id, seq)` prevents duplicate deliveries; composite index `(match_id, game_no, seq)` keeps reconnect replay fast. Column is named `over_no` in SQL (exposed as `over` in JSON) to avoid colliding with Postgres' reserved word `OVER`.
- **`predictions`**: Unique `(user_id, match_id, game_no, innings, over_no)` guarantees one prediction per user per over per game.
- **`innings_summaries`**: Unique `(match_id, game_no, innings)` makes summary generation idempotent.
- **`seq` monotonicity**: Resetting a match increments `game_no` and **never resets `seq`**, keeping replay cursors unambiguous.

---

## 4. Key Engineering Trade-Offs

| Decision | Chosen Approach | Trade-Off & Rationale |
|---|---|---|
| **Process topology** | Single FastAPI process serving API, WebSockets, simulators, and static `web/dist` | Zero CORS friction and $0 single-container hosting (Render / Embarko), at the cost of horizontal scaling requiring Redis pub/sub later. |
| **Database** | PostgreSQL (via `asyncpg`, SSL normalized) in production; SQLite (`aiosqlite`) locally and on Embarko `DATA_DIR` | Instant zero-setup local dev and Embarko persistence, while preserving Postgres-safe migrations, row locking, and RLS in CI/Render. |
| **Backpressure** | Bounded `asyncio.Queue(64)` per WebSocket — disconnect slow consumers and replay on reconnect | Guarantees zero silent message drops and bounded RAM (fits 256–512 MB free tiers) instead of buffering indefinitely for stalled tabs. |
| **AI Commentary & Moderation** | Async multi-provider router (`4s` total budget, `900s` backoff on 401/403/404) with deterministic fallbacks | Keeps live ball latency under ~65 ms p95 and keeps the app 100% functional with zero API keys, trading occasional template phrasing for reliability. |
| **Ask the Match** | 8 fixed intents → parameterised SQLAlchemy queries + reply number verification | Eliminates SQL injection and hallucinated cricket stats, trading open-ended arbitrary queries for verifiable accuracy. |
| **Auth tokens** | HS256 JWT `Authorization: Bearer` tokens + bcrypt off the event loop (`asyncio.to_thread`) | Works smoothly across REST clients and SPA origins without CSRF cookie pitfalls; moving to `HttpOnly; Secure; SameSite=Lax` cookies is an option if paired with CSRF tokens. |
| **Frontend state for profile extras** | Display photo (`JPG`/`PNG`/`WebP`, ≤ 2 MB), favorite team, alert toggles, and fixture watchlist in `localStorage` | Zero schema bloat and instant customization without extra backend storage buckets; per-browser rather than synced cross-device. |
| **News & Upcoming Fixtures** | Curated local dataset (`web/src/data/matchExtras.js`) + local Wikimedia Commons photographs (`web/public/news/`) | Zero broken external hotlinks or paid news API dependencies; live match streams remain driven by the backend WebSocket simulators. |

---

## 5. Scaling Path (100,000+ Concurrent Fans)

1. **Multi-instance WebSocket fan-out**: Back `hub.py` with Redis Pub/Sub so multiple API replicas broadcast balls consistently.
2. **Distributed simulator ownership**: Replace in-process simulator tasks with a Redis-leased leader lock (or swap simulators for an external live cricket feed adapter writing into the same DB/hub pipeline).
3. **Shared rate limits & budgets**: Move `SlidingWindowRateLimiter` and AI daily counters from memory to Redis atomic counters.
4. **Read scaling**: Cache recent replay slices (`seq > N`) in Redis and route heavy Ask/Leaderboard reads to a Postgres read replica.
5. **Edge bot protection**: Add Cloudflare Turnstile / hCaptcha on `/api/auth/signup` and `/api/auth/login`.
