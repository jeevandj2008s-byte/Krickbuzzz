import json
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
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
        await seed_initial_data()
        if settings.auto_start_simulator:
            base = settings.ball_interval_seconds
            simulator.start("demo", base)
            simulator.start("eng-sa", min(3.0, base + 0.5) if base < 3.0 else 3.0)
            simulator.start("pak-nz", 3.5 if base >= 3.0 else base + 0.8)
            simulator.start("rcb-csk", 4.0 if base >= 3.0 else base + 1.0)
    except Exception as exc:
        logger.warning("startup_seed_skipped err=%s", type(exc).__name__)
    yield
    await simulator.stop_all()


app = FastAPI(title="Krikbuzz Live", version="1.0.0", lifespan=lifespan)
register_error_handlers(app)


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
        candidate = WEB_DIST_DIR / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        index_file = WEB_DIST_DIR / "index.html"
        if index_file.is_file():
            return FileResponse(str(index_file))
        return {"status": "ok", "message": "Krikbuzz Live API running"}
