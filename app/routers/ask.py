from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.deps import optional_auth
from app.errors import AppError
from app.models import AskLog, Match, User
from app.schemas import AskRequest
from app.services.ask_engine import answer_match_question
from app.services.ratelimit import ask_limiter

router = APIRouter(prefix="/api/matches", tags=["ask"])


@router.post("/{match_id}/ask")
async def ask_the_match(
    match_id: str,
    payload: AskRequest,
    request: Request,
    user: User | None = Depends(optional_auth),
    session: AsyncSession = Depends(get_session),
) -> dict:
    match_res = await session.execute(select(Match).where(Match.id == match_id))
    match = match_res.scalar_one_or_none()
    if match is None:
        raise AppError(404, "MATCH_NOT_FOUND", f"Match '{match_id}' not found")

    client_ip = request.client.host if request.client else "unknown"
    rate_key = f"ask:user:{user.id}" if user else f"ask:ip:{client_ip}"
    allowed, retry_after = ask_limiter.allow(rate_key)
    if not allowed:
        raise AppError(429, "RATE_LIMITED", f"Too many questions. Retry in {retry_after}s.")

    result = await answer_match_question(session, match, payload.question)

    # Log question, intent and result per Blueprint M6
    log_row = AskLog(
        match_id=match.id,
        user_id=user.id if user else None,
        question=payload.question,
        intent=result["intent"],
        result=result["data"],
    )
    session.add(log_row)
    await session.commit()

    return result
