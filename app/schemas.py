from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def _check_password_bytes(value: str) -> str:
    encoded = value.encode("utf-8")
    if len(encoded) < 8:
        raise ValueError("Password must be at least 8 bytes long")
    if len(encoded) > 72:
        raise ValueError("Password must be at most 72 bytes long")
    return value


class SignupRequest(BaseModel):
    # Strictly forbid extra fields so clients cannot inject role="admin".
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str
    name: str = Field(min_length=1, max_length=100)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: EmailStr) -> str:
        return str(v).strip().lower()

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Name cannot be blank")
        return cleaned

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        return _check_password_bytes(v)


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: EmailStr) -> str:
        return str(v).strip().lower()


class UserOut(BaseModel):
    id: int
    email: str
    name: str
    role: str
    created_at: datetime


class AuthResponse(BaseModel):
    token: str
    user: UserOut


class PredictionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    innings: int = Field(ge=1, le=2)
    over: int = Field(ge=1, le=50)
    bucket: Literal["0-5", "6-10", "11+"]


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=300)

    @field_validator("text")
    @classmethod
    def clean_text(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty")
        return cleaned


class AskRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=240)

    @field_validator("question")
    @classmethod
    def clean_question(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Question cannot be empty")
        return cleaned


class SimulateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: Literal["start", "stop", "speed", "reset", "step"] = "start"
    interval_seconds: float | None = Field(default=None, ge=0.2, le=3.0)
