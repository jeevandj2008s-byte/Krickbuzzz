# Krikbuzz Live

**A real-time cricket match centre built for fans who want speed, clarity, and stats they can actually trust.**

Instead of refreshing cluttered scoreboards or chasing broken streams, **Krikbuzz Live** brings four concurrent live matches, ball-by-ball commentary, full batting and bowling scorecards, interactive over tracking, live predictions, moderated fan chat, voice-enabled stat Q&A, and cricket news together into one responsive, offline-capable web app.

---

## Why I Built This

Most demo sports apps stop at static cards or a single hardcoded match. I wanted to build something that behaves like a real broadcast match centre under load — handling live concurrent updates, dropped connections without losing a single delivery, noisy fan chat, and natural-language stat questions without making up numbers.

---

## What You Can Do

### 1. Browse Live Matches, Schedules & News from One Home Screen
- **Four live matches running side by side** — India vs Australia, England vs South Africa, Pakistan vs New Zealand, and Bengaluru vs Chennai — each with its own team badges, live score, venue, and ball stream.
- **Instant search & smooth series filters** (`All Matches`, `ICC World Cup`, `Asia Cup`, `Bilateral`, `T20 League`) powered by a sliding active indicator with zero layout jitter.
- **Upcoming & delayed fixtures** showing start times, delay notes (like wet-outfield toss delays), and one-tap **bell reminders** saved to your watchlist.
- **Editorial Cricket News** featuring real match and stadium photography, category filtering (`Breaking`, `Previews`, `Analysis`), a clean story reader modal, and match-specific stories inside every game view.

### 2. Follow Every Ball Without Missing a Moment
- **Real-time scoreboard** with rolling digit updates, current run rate, required run rate, target, chase equation, and instant status pills.
- **Full Batting & Bowling Scorecards** rendered in proper semantic tables — batting rows (`Batter`, `Dismissal`, `R`, `B`, `4s`, `6s`, `SR`, `Extras`, `Total`), bowling rows (`Bowler`, `O`, `M`, `R`, `W`, `Econ`), and an Innings 1/2 switcher computed live from the ball stream.
- **Plain-English Over-by-Over Tracker**: every row is an over, every box is a delivery, with a permanent color key (`Dot`, `1–3`, `Four`, `Six`, `Wicket`), live ball hover readouts, and click-two-cells range totals.
- **Runs-per-Over Chart** highlighting peak scoring overs in real time.
- **Reconnect Replay**: if a fan loses internet and comes back, the app automatically replays every missed ball of the current game from the database with **zero gaps and zero duplicates** — testable right in the UI with a **"Drop my connection"** button.

### 3. Play Along & Talk Cricket
- **Over Predictions & Live Leaderboard**: pick the run range (`0–5`, `6–10`, `11+`) for the next open over. Locks and duplicate checks happen atomically inside the database (`10` pts exact, `3` pts adjacent).
- **Moderated Fan Chat**: real-time room with rate limiting (`5 messages / 10 seconds`), abusive-message blocking before storage or broadcast, and safe plain-text rendering against XSS.
- **Ask the Match (Text or Voice)**: ask questions like *"Who is the top scorer?"* or *"What happened in the last over?"* using the animated **VoiceNote** recorder (live scrolling waveform, live transcript, discard with `Esc`, send confirmation) or typing. Every answer comes strictly from structured database queries, refuses off-topic/injection prompts, and lets you inspect the source via **"How I know this"**.

### 4. Personal Profile, Alerts & Seamless Access
- **Explore immediately without forcing login** — click the top-right **Profile icon** whenever you want to sign in with email, **Google OAuth**, or a one-click **Guest account**.
- **Customize your experience**: upload your own profile picture (cropped client-side), pick your favorite team, set a display name and bio, choose which live alerts you want (wickets & boundaries, match starts, breaking news), and optionally turn on browser notifications.
- **Royal Black Glass Interface & Offline PWA**: crafted in obsidian black (`#050507`) with crisp white ink, electric blue (`#007AFF`) accents, frosted glass navigation pills, `IBM Plex Sans` + `IBM Plex Mono` typography, and a service worker that keeps the last saved scoreboard readable offline.

---

## How It Works

```mermaid
flowchart LR
  Fan["Fan Browser / Installed PWA"] <-->|"Live WebSocket + REST"| Server["FastAPI Match Server"]
  Server <--> DB[("Database (PostgreSQL / SQLite)")]
  Sim["4 Concurrent Match Simulators"] -->|"Lock row → assign next ball → save"| DB
  Sim -->|"Push ball + scoreboard"| Hub["WebSocket Broadcast Hub"]
  Hub --> Fan
  Sim -.->|"Wickets & sixes only (async)"| Commentary["Commentary Generator (with template fallback)"]
  Commentary -.-> Hub
```

### Key Engineering Decisions
- **The live feed never waits on AI**: each ball is saved, committed, and broadcast immediately. Enhanced commentary for wickets and sixes runs asynchronously afterward and falls back cleanly to built-in templates when offline or rate-limited.
- **Single source of truth for scoring**: one shared `compute_scoreboard()` function computes totals, legal balls, overs, run rates, targets, chase outcomes, and bowling wickets everywhere (API, WebSockets, and replay).
- **No silent drops**: every connected WebSocket gets a bounded queue. Slow clients are cleanly disconnected and automatically replay every missed ball from the database on reconnect.
- **Honest, grounded stat answers**: "Ask the Match" classifies questions into fixed intents, queries the current game using parameterised SQL, verifies numbers in replies, and refuses speculation (like weather or who will win).
- **Security built in**: bcrypt password hashing off the event loop, server-side role & auth enforcement, login rate limiting, strict input validation, path-traversal protection, restricted image uploads (`JPG`/`PNG`/`WebP`, ≤ 2 MB, SVG blocked), structured auth audit logs, HTTPS redirect support, and strict HTTP security headers including Content Security Policy.

---

## What Was Verified

| Check | Result |
|---|---|
| Automated unit & contract test suite (`pytest`) | **22 passed** (auth/RBAC, lock & duplicate predictions, chat moderation & rate limits, Ask SQL grounding & refusals, WebSocket live replay) |
| 50-client concurrent WebSocket load test | **50 / 50 connected · 0 errors · 0 gaps · 0 duplicates · 64.14 ms p95 broadcast latency** |
| Frontend production build (`vite build`) | **Clean pass** (469 modules + PWA service worker) |
| Live HTTP security headers | Verified `nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, and `CSP` |
| Dependency audit | `npm audit --audit-level=high`: **0 high / 0 critical**; Python `pip check`: **clean** |

---

## Running Locally

```bash
# 1. Start the backend
python -m venv .venv
.venv\Scripts\activate      # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload

# 2. Build the frontend (served directly on http://127.0.0.1:8000)
cd web
npm install
npm run build
```

Then open **http://127.0.0.1:8000/** in Chrome or Edge. Out of the box, the app runs locally with SQLite, four live simulated matches, built-in commentary templates, and Guest access — no external accounts required.

---

## Project Layout

```text
app/          Backend API, WebSocket hub, match simulators, scoring, chat moderation & Ask engine
alembic/      Database schema migrations and Row Level Security setup
web/          React frontend, interactive charts/tables, voice input, news & PWA assets
scripts/      50-client WebSocket load & integrity verifier
tests/        Automated unit and contract tests
```

---

## What I'd Build Next

- **Live external feed adapter** swapping the simulator task for an official ball-by-ball cricket API while keeping the exact same replay, scoring, and broadcast pipeline.
- **Horizontal scaling** using Redis pub/sub for multi-instance WebSocket fan-out and distributed leader election for match simulators.
- **Bot protection** (Turnstile/CAPTCHA) on public signup and login forms for large-scale public hosting.
- **Automated CI security scans** running dependency audits on every pull request.

---

## Repository

Source code: **https://github.com/jeevandj2008s-byte/Krickbuzzz**

*News & stadium photography sourced from Wikimedia Commons. Built with FastAPI, SQLAlchemy, React, Tailwind CSS, Recharts, and Vite PWA.*
