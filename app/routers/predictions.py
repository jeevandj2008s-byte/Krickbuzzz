from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.deps import require_auth
from app.errors import AppError
from app.models import Ball, Match, Prediction, User
from app.schemas import PredictionRequest
from app.services.scoring import get_leaderboard, get_next_open_over, is_over_open_for_prediction

router = APIRouter(prefix="/api/matches", tags=["predictions"])


@router.post("/{match_id}/predictions", status_code=201)
async def create_prediction(
    match_id: str,
    payload: PredictionRequest,
    user: User = Depends(require_auth),
    session: AsyncSession = Depends(get_session),
) -> dict:
    # Check lock and insert in ONE transaction holding the match row lock.
    stmt = select(Match).where(Match.id == match_id)
    bind = session.get_bind()
    if bind is not None and bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    res = await session.execute(stmt)
    match = res.scalar_one_or_none()
    if match is None:
        raise AppError(404, "MATCH_NOT_FOUND", f"Match '{match_id}' not found")

    balls_res = await session.execute(
        select(Ball)
        .where(Ball.match_id == match.id, Ball.game_no == match.game_no)
        .order_by(Ball.seq.asc())
    )
    balls = list(balls_res.scalars().all())

    allowed, reason = is_over_open_for_prediction(match, balls, payload.innings, payload.over)
    if not allowed:
        raise AppError(409, "PREDICTION_LOCKED", reason or "Predictions are locked for this over")

    existing_res = await session.execute(
        select(Prediction).where(
            Prediction.user_id == user.id,
            Prediction.match_id == match.id,
            Prediction.game_no == match.game_no,
            Prediction.innings == payload.innings,
            Prediction.over_no == payload.over,
        )
    )
    if existing_res.scalar_one_or_none() is not None:
        raise AppError(409, "DUPLICATE_PREDICTION", "You already predicted this over in the current game")

    pred = Prediction(
        user_id=user.id,
        match_id=match.id,
        game_no=match.game_no,
        innings=payload.innings,
        over_no=payload.over,
        bucket=payload.bucket,
        points=None,
    )
    session.add(pred)
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise AppError(409, "DUPLICATE_PREDICTION", "Duplicate prediction for this over") from exc
    await session.refresh(pred)

    return {
        "prediction": {
            "id": pred.id,
            "match_id": pred.match_id,
            "game_no": pred.game_no,
            "innings": pred.innings,
            "over": pred.over_no,
            "bucket": pred.bucket,
            "points": pred.points,
            "created_at": pred.created_at.isoformat() if pred.created_at else None,
        }
    }


@router.get("/{match_id}/predictions/me")
async def get_my_predictions(
    match_id: str,
    user: User = Depends(require_auth),
    session: AsyncSession = Depends(get_session),
) -> dict:
    res = await session.execute(select(Match).where(Match.id == match_id))
    match = res.scalar_one_or_none()
    if match is None:
        raise AppError(404, "MATCH_NOT_FOUND", f"Match '{match_id}' not found")

    balls_res = await session.execute(
        select(Ball)
        .where(Ball.match_id == match.id, Ball.game_no == match.game_no)
        .order_by(Ball.seq.asc())
    )
    balls = list(balls_res.scalars().all())
    next_inn, next_over = get_next_open_over(match, balls)

    pred_res = await session.execute(
        select(Prediction)
        .where(
            Prediction.match_id == match.id,
            Prediction.game_no == match.game_no,
            Prediction.user_id == user.id,
        )
        .order_by(Prediction.innings.asc(), Prediction.over_no.asc())
    )
    preds = list(pred_res.scalars().all())

    return {
        "match_id": match.id,
        "game_no": match.game_no,
        "next_open": {"innings": next_inn, "over": next_over} if next_inn is not None else None,
        "predictions": [
            {
                "id": p.id,
                "innings": p.innings,
                "over": p.over_no,
                "bucket": p.bucket,
                "points": p.points,
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
            for p in preds
        ],
    }


@router.get("/{match_id}/leaderboard")
async def match_leaderboard(
    match_id: str,
    session: AsyncSession = Depends(get_session),
) -> dict:
    res = await session.execute(select(Match).where(Match.id == match_id))
    match = res.scalar_one_or_none()
    if match is None:
        raise AppError(404, "MATCH_NOT_FOUND", f"Match '{match_id}' not found")
    board = await get_leaderboard(session, match.id, match.game_no)
    return {"match_id": match.id, "game_no": match.game_no, "leaderboard": board}
