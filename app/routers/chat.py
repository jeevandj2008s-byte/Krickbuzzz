from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.deps import require_auth
from app.errors import AppError
from app.models import ChatMessage, Match, User
from app.schemas import ChatRequest
from app.services.hub import hub
from app.services.moderation import moderate_chat_message
from app.services.ratelimit import chat_limiter

router = APIRouter(prefix="/api/matches", tags=["chat"])


@router.get("/{match_id}/chat")
async def list_chat(
    match_id: str,
    limit: int = Query(default=50, ge=1, le=100),
    session: AsyncSession = Depends(get_session),
) -> dict:
    match_res = await session.execute(select(Match).where(Match.id == match_id))
    if match_res.scalar_one_or_none() is None:
        raise AppError(404, "MATCH_NOT_FOUND", f"Match '{match_id}' not found")

    stmt = (
        select(ChatMessage, User.name, User.role)
        .join(User, ChatMessage.user_id == User.id)
        .where(ChatMessage.match_id == match_id)
        .order_by(ChatMessage.id.desc())
        .limit(limit)
    )
    res = await session.execute(stmt)
    rows = list(res.all())
    rows.reverse()

    return {
        "match_id": match_id,
        "messages": [
            {
                "id": msg.id,
                "user_id": msg.user_id,
                "user_name": name,
                "user_role": role,
                "text": msg.text,
                "created_at": msg.created_at.isoformat() if msg.created_at else None,
            }
            for msg, name, role in rows
        ],
    }


@router.post("/{match_id}/chat", status_code=201)
async def post_chat(
    match_id: str,
    payload: ChatRequest,
    user: User = Depends(require_auth),
    session: AsyncSession = Depends(get_session),
) -> dict:
    match_res = await session.execute(select(Match).where(Match.id == match_id))
    if match_res.scalar_one_or_none() is None:
        raise AppError(404, "MATCH_NOT_FOUND", f"Match '{match_id}' not found")

    allowed_rate, retry_after = chat_limiter.allow(f"chat:{user.id}")
    if not allowed_rate:
        raise AppError(429, "RATE_LIMITED", f"Slow down! Max 5 messages per 10 seconds. Retry in {retry_after}s.")

    # Never send user names or emails to moderation AI. Blocked messages are NEVER stored or broadcast.
    allowed_mod, reason, method = await moderate_chat_message(payload.text)
    if not allowed_mod:
        raise AppError(422, "MODERATION_BLOCKED", reason or "Message blocked by moderation")

    msg = ChatMessage(match_id=match_id, user_id=user.id, text=payload.text)
    session.add(msg)
    await session.commit()
    await session.refresh(msg)

    serialized = {
        "id": msg.id,
        "user_id": user.id,
        "user_name": user.name,
        "user_role": user.role,
        "text": msg.text,
        "moderation": method,
        "created_at": msg.created_at.isoformat() if msg.created_at else None,
    }
    await hub.broadcast(match_id, {"type": "chat", "message": serialized})
    return {"message": serialized}
