from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.deps import require_admin
from app.errors import AppError
from app.models import Ball, InningsSummary, Match, User
from app.schemas import SimulateRequest
from app.services.scoreboard import compute_scoreboard, serialize_ball
from app.services.simulator import advance_match_one_ball, simulator

router = APIRouter(prefix="/api/matches", tags=["matches"])


async def _get_match_or_404(session: AsyncSession, match_id: str) -> Match:
    res = await session.execute(select(Match).where(Match.id == match_id))
    match = res.scalar_one_or_none()
    if match is None:
        raise AppError(404, "MATCH_NOT_FOUND", f"Match '{match_id}' not found")
    return match


@router.get("")
async def list_matches(session: AsyncSession = Depends(get_session)) -> dict:
    res = await session.execute(select(Match).order_by(Match.created_at.asc()))
    matches = list(res.scalars().all())
    items = []
    for match in matches:
        balls_res = await session.execute(
            select(Ball)
            .where(Ball.match_id == match.id, Ball.game_no == match.game_no)
            .order_by(Ball.seq.asc())
        )
        balls = list(balls_res.scalars().all())
        sb = compute_scoreboard(match, balls)
        items.append(
            {
                "id": match.id,
                "team_a": match.team_a,
                "team_b": match.team_b,
                "status": sb["status"],
                "overs_per_innings": match.overs_per_innings,
                "game_no": match.game_no,
                "scoreboard": sb,
                "simulator": simulator.get_status(match.id),
            }
        )
    return {"matches": items}


@router.get("/{match_id}/balls")
async def get_match_balls(
    match_id: str,
    since: int = Query(default=0, ge=0),
    session: AsyncSession = Depends(get_session),
) -> dict:
    match = await _get_match_or_404(session, match_id)
    # Scope replay strictly to the current game_no so unbounded history never exhausts egress.
    all_res = await session.execute(
        select(Ball)
        .where(Ball.match_id == match.id, Ball.game_no == match.game_no)
        .order_by(Ball.seq.asc())
    )
    all_balls = list(all_res.scalars().all())
    missed = [b for b in all_balls if b.seq > since]
    return {
        "match_id": match.id,
        "game_no": match.game_no,
        "balls": [serialize_ball(b) for b in missed],
        "scoreboard": compute_scoreboard(match, all_balls),
    }


@router.get("/{match_id}/summaries")
async def get_match_summaries(
    match_id: str,
    session: AsyncSession = Depends(get_session),
) -> dict:
    match = await _get_match_or_404(session, match_id)
    res = await session.execute(
        select(InningsSummary)
        .where(InningsSummary.match_id == match.id, InningsSummary.game_no == match.game_no)
        .order_by(InningsSummary.innings.asc())
    )
    summaries = list(res.scalars().all())
    return {
        "match_id": match.id,
        "game_no": match.game_no,
        "summaries": [
            {
                "innings": s.innings,
                "game_no": s.game_no,
                "highlights": s.highlights,
                "created_at": s.created_at.isoformat() if s.created_at else None,
            }
            for s in summaries
        ],
    }


@router.post("/{match_id}/simulate")
async def control_simulation(
    match_id: str,
    payload: SimulateRequest = SimulateRequest(),
    _admin: User = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> dict:
    match = await _get_match_or_404(session, match_id)
    if payload.action == "start":
        status = simulator.start(match.id, payload.interval_seconds)
        return {"match_id": match.id, "action": "start", "simulator": status}
    if payload.action == "stop":
        status = await simulator.stop(match.id)
        return {"match_id": match.id, "action": "stop", "simulator": status}
    if payload.action == "speed":
        interval = payload.interval_seconds if payload.interval_seconds is not None else 3.0
        capped = simulator.set_interval(match.id, interval)
        return {"match_id": match.id, "action": "speed", "interval_seconds": capped, "simulator": simulator.get_status(match.id)}
    if payload.action == "step":
        event = await advance_match_one_ball(match.id)
        return {"match_id": match.id, "action": "step", "result": event}
    if payload.action == "reset":
        reset_info = await simulator.reset_game(match.id)
        return {"match_id": match.id, "action": "reset", **reset_info}
    raise AppError(400, "INVALID_ACTION", "Unsupported simulation action")
