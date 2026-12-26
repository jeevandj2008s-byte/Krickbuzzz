import json
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select

from app.config import get_settings
from app.db import SessionLocal, engine, Base
from app.deps import hash_password
from app.errors import register_error_handlers
from app.models import Ball, Match, User
from app.routers import ask, auth, chat, matches, metrics, predictions
from app.services.hub import hub
from app.services.scoreboard import compute_scoreboard, serialize_ball
from app.services.simulator import simulator

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("krikbuzz.main")

WEB_DIST_DIR = Path(__file__).resolve().parent.parent / "web" / "dist"


SEED_MATCHES = (
    ("demo", "India", "Australia", 5),
    ("eng-sa", "England", "South Africa", 5),
    ("pak-nz", "Pakistan", "New Zealand", 5),
    ("rcb-csk", "Bengaluru", "Chennai", 5),
)


async def seed_initial_data() -> None:
    """Seed admin account (from env) and concurrent live demo matches idempotently."""
    settings = get_settings()
    async with SessionLocal() as session:
        # Ensure tables exist when running locally with SQLite (Postgres uses Alembic in Docker/CI).
        if settings.database_url.startswith("sqlite"):
            async with engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)

        # Seed multiple concurrent matches so users can browse and click any match
        for match_id, team_a, team_b, default_overs in SEED_MATCHES:
            match_res = await session.execute(select(Match).where(Match.id == match_id))
            if match_res.scalar_one_or_none() is None:
                session.add(
                    Match(
                        id=match_id,
                        team_a=team_a,
                        team_b=team_b,
                        status="live",
                        overs_per_innings=settings.demo_overs_per_innings if match_id == "demo" else default_overs,
                        game_no=1,
                        next_seq=1,
                    )
                )
                logger.info("seeded_demo_match id=%s", match_id)

        # Seed admin from env variables
        admin_email = settings.admin_email.strip().lower()
        if admin_email and settings.admin_password:
            admin_res = await session.execute(select(User).where(User.email == admin_email))
            if admin_res.scalar_one_or_none() is None:
                pw_hash = await hash_password(settings.admin_password)
                session.add(
                    User(
                        email=admin_email,
                        password_hash=pw_hash,
                        name=settings.admin_name,
                        role="admin",
                    )
                )
                logger.info("seeded_admin_account role=admin")

        await session.commit()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    try:
        if not settings.database_url.startswith("sqlite"):
            if "change-me" in settings.jwt_secret or len(settings.jwt_secret) < 24:
                logger.warning("security_warning weak_or_default_jwt_secret=true")
            if settings.admin_password == "AdminPass123!":
                logger.warning("security_warning default_admin_password=true")
        await seed_initial_data()
        if settings.auto_start_simulator:
            base = settings.ball_interval_seconds
            simulator.start("demo", base)
            simulator.start("eng-sa", min(3.0, base + 0.5) if base < 3.0 else 3.0)
            simulator.start("pak-nz", 3.5 if base >= 3.0 else base + 0.8)
            simulator.start("rcb-csk", 4.0 if base >= 3.0 else base + 1.0)
    except Exception as exc:
        logger.exception("startup_seed_skipped err=%s", type(exc).__name__)
    yield
    await simulator.stop_all()


app = FastAPI(title="Krikbuzz Live", version="1.0.0", lifespan=lifespan)
register_error_handlers(app)

CSP_POLICY = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    "font-src 'self' https://fonts.gstatic.com data:; "
    "img-src 'self' data: blob: https:; "
    "connect-src 'self' ws: wss: https://*.supabase.co; "
    "frame-ancestors 'none'; "
    "base-uri 'self'; "
    "form-action 'self'"
)


@app.middleware("http")
async def security_middleware(request: Request, call_next):
    settings = get_settings()
    forwarded_proto = (request.headers.get("x-forwarded-proto") or "").split(",", 1)[0].strip().lower()
    host = (request.headers.get("host") or "").split(":", 1)[0].lower()
    is_local = host in {"localhost", "127.0.0.1", "testserver", "::1"}

    if settings.force_https and not is_local and forwarded_proto == "http":
        https_url = request.url.replace(scheme="https")
        return RedirectResponse(url=str(https_url), status_code=307)

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), geolocation=(), microphone=(self)"
    response.headers["Content-Security-Policy"] = CSP_POLICY
    if forwarded_proto == "https" or request.url.scheme == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


# Health check MUST NOT query the database or call AI (Render & UptimeRobot keep-awake).
@app.get("/api/health", tags=["health"])
async def health() -> dict:
    return {"status": "ok"}


# Register API routers BEFORE static file mounts.
app.include_router(auth.router)
app.include_router(matches.router)
app.include_router(predictions.router)
app.include_router(chat.router)
app.include_router(ask.router)
app.include_router(metrics.router)


@app.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    matchId: str | None = Query(default=None),
    since: int = Query(default=0, ge=0),
) -> None:
    await websocket.accept()

    # Echo mode when no matchId is supplied (skeleton verification over wss://).
    if not matchId:
        try:
            while True:
                data = await websocket.receive_text()
                await websocket.send_text(data)
        except WebSocketDisconnect:
            return

    # Live match mode: subscribe -> buffer -> DB replay (current game_no) -> flush -> stream.
    conn = await hub.subscribe(matchId, websocket, replaying=True)
    sent_seqs: set[int] = set()
    try:
        async with SessionLocal() as session:
            match_res = await session.execute(select(Match).where(Match.id == matchId))
            match = match_res.scalar_one_or_none()
            if match is None:
                await hub.send_direct(conn, {"type": "error", "code": "MATCH_NOT_FOUND", "message": "Match not found"})
                await hub.disconnect(conn)
                return

            balls_res = await session.execute(
                select(Ball)
                .where(Ball.match_id == match.id, Ball.game_no == match.game_no)
                .order_by(Ball.seq.asc())
            )
            all_balls = list(balls_res.scalars().all())
            sb = compute_scoreboard(match, all_balls)
            missed = [b for b in all_balls if b.seq > since]

        # Replay missed balls of the current game in strict seq order.
        for b in missed:
            sent_seqs.add(b.seq)
            await hub.send_direct(
                conn,
                {
                    "type": "ball",
                    "seq": b.seq,
                    "game_no": b.game_no,
                    "replayed": True,
                    "ball": serialize_ball(b),
                    "scoreboard": sb,
                },
            )

        await hub.send_direct(
            conn,
            {
                "type": "replay_done",
                "match_id": matchId,
                "game_no": sb["game_no"],
                "replayed": len(missed),
                "last_seq": sb["last_seq"],
                "scoreboard": sb,
            },
        )
        await hub.finish_replay(conn, sent_seqs)

        while True:
            raw = await websocket.receive_text()
            if raw == "ping":
                await hub.send_direct(conn, {"type": "pong"})
                continue
            try:
                parsed = json.loads(raw)
                if isinstance(parsed, dict) and parsed.get("type") == "ping":
                    await hub.send_direct(conn, {"type": "pong"})
            except ValueError:
                pass
    except WebSocketDisconnect:
        pass
    finally:
        await hub.disconnect(conn)


# Serve built React SPA when web/dist exists (single Render link, zero CORS issues).
if WEB_DIST_DIR.is_dir():
    assets_dir = WEB_DIST_DIR / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str):
        dist_root = WEB_DIST_DIR.resolve()
        candidate = (dist_root / full_path).resolve()
        if full_path and candidate.is_relative_to(dist_root) and candidate.is_file():
            return FileResponse(str(candidate))
        index_file = dist_root / "index.html"
        if index_file.is_file():
            return FileResponse(str(index_file))
        return {"status": "ok", "message": "Krikbuzz Live API running"}
