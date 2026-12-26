import logging
import secrets
import httpx
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import get_session
from app.deps import (
    create_access_token,
    hash_password,
    require_auth,
    serialize_user,
    verify_password,
)
from app.errors import AppError
from app.models import User
from app.schemas import LoginRequest, SignupRequest
from app.services.ratelimit import login_limiter

router = APIRouter(prefix="/api/auth", tags=["auth"])
audit_logger = logging.getLogger("krikbuzz.audit")


def _client_ip(request: Request) -> str:
    forwarded = (request.headers.get("x-forwarded-for") or "").split(",", 1)[0].strip()
    if forwarded:
        return forwarded[:64]
    return request.client.host if request.client else "unknown"


class OAuthExchangeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    access_token: str = Field(min_length=10, max_length=4096)


@router.post("/signup", status_code=201)
async def signup(payload: SignupRequest, session: AsyncSession = Depends(get_session)) -> dict:
    # Role is hardcoded to "fan"; SignupRequest forbids extra fields so clients cannot pass role.
    existing = await session.execute(select(User).where(User.email == payload.email))
    if existing.scalar_one_or_none() is not None:
        raise AppError(409, "EMAIL_EXISTS", "An account with this email already exists")

    pw_hash = await hash_password(payload.password)
    user = User(
        email=payload.email,
        password_hash=pw_hash,
        name=payload.name,
        role="fan",
    )
    session.add(user)
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise AppError(409, "EMAIL_EXISTS", "An account with this email already exists") from exc
    await session.refresh(user)

    token = create_access_token(user)
    audit_logger.info("auth_event=signup_ok user_id=%s role=%s", user.id, user.role)
    return {"token": token, "user": serialize_user(user)}


@router.post("/login")
async def login(
    payload: LoginRequest,
    request: Request,
    session: AsyncSession = Depends(get_session),
) -> dict:
    client_ip = _client_ip(request)
    key = f"login:{client_ip}:{payload.email}"
    allowed, retry_after = login_limiter.allow(key)
    if not allowed:
        audit_logger.warning("auth_event=login_rate_limited ip=%s", client_ip)
        raise AppError(429, "RATE_LIMITED", f"Too many login attempts. Retry in {retry_after}s.")

    res = await session.execute(select(User).where(User.email == payload.email))
    user = res.scalar_one_or_none()
    if user is None or not await verify_password(payload.password, user.password_hash):
        audit_logger.warning("auth_event=login_failed ip=%s", client_ip)
        raise AppError(401, "INVALID_CREDENTIALS", "Invalid email or password")

    token = create_access_token(user)
    audit_logger.info("auth_event=login_ok user_id=%s ip=%s", user.id, client_ip)
    return {"token": token, "user": serialize_user(user)}


@router.get("/me")
async def me(user: User = Depends(require_auth)) -> dict:
    return {"user": serialize_user(user)}


@router.post("/demo")
async def demo_login(session: AsyncSession = Depends(get_session)) -> dict:
    """One-click sign-in as a fixed non-privileged fan account (never admin)."""
    demo_email = "demo@krikbuzz.com"
    res = await session.execute(select(User).where(User.email == demo_email))
    user = res.scalar_one_or_none()
    if user is None:
        random_pw = secrets.token_urlsafe(32)
        pw_hash = await hash_password(random_pw)
        user = User(email=demo_email, password_hash=pw_hash, name="Demo Fan", role="fan")
        session.add(user)
        try:
            await session.commit()
        except IntegrityError:
            await session.rollback()
            res = await session.execute(select(User).where(User.email == demo_email))
            user = res.scalar_one()
        await session.refresh(user)

    token = create_access_token(user)
    return {"token": token, "user": serialize_user(user)}


@router.get("/config")
async def auth_config() -> dict:
    settings = get_settings()
    enabled = bool(settings.supabase_url.strip() and settings.supabase_publishable_key.strip())
    return {
        "google_oauth_enabled": enabled,
        "supabase_url": settings.supabase_url.rstrip("/") if enabled else "",
    }


@router.post("/oauth")
async def oauth_exchange(
    payload: OAuthExchangeRequest,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Verify a Supabase Auth OAuth access token and mint a Krikbuzz Live JWT."""
    settings = get_settings()
    supa_url = settings.supabase_url.rstrip("/")
    supa_key = settings.supabase_publishable_key.strip()
    if not supa_url or not supa_key:
        raise AppError(400, "OAUTH_NOT_CONFIGURED", "Supabase Google OAuth is not configured on this server")

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                f"{supa_url}/auth/v1/user",
                headers={
                    "Authorization": f"Bearer {payload.access_token}",
                    "apikey": supa_key,
                },
            )
    except httpx.HTTPError as exc:
        raise AppError(502, "OAUTH_PROVIDER_ERROR", "Could not reach Supabase Auth") from exc

    if resp.status_code != 200:
        raise AppError(401, "INVALID_OAUTH_TOKEN", "Invalid or expired Google sign-in token")

    data = resp.json()
    email = str(data.get("email") or "").strip().lower()
    if not email:
        raise AppError(400, "OAUTH_EMAIL_MISSING", "Google account did not return an email address")

    meta = data.get("user_metadata") or {}
    display_name = str(
        meta.get("full_name") or meta.get("name") or email.split("@", 1)[0]
    ).strip()[:100] or "Fan"

    res = await session.execute(select(User).where(User.email == email))
    user = res.scalar_one_or_none()
    if user is None:
        # Always assign 'fan' role for new OAuth signups; never trust client/metadata roles.
        random_pw = secrets.token_urlsafe(32)
        pw_hash = await hash_password(random_pw)
        user = User(email=email, password_hash=pw_hash, name=display_name, role="fan")
        session.add(user)
        await session.commit()
        await session.refresh(user)

    token = create_access_token(user)
    user_out = serialize_user(user)
    avatar = meta.get("avatar_url") or meta.get("picture")
    if isinstance(avatar, str) and avatar.startswith("https://"):
        user_out["avatar_url"] = avatar
    audit_logger.info("auth_event=oauth_ok user_id=%s", user.id)
    return {"token": token, "user": user_out}
