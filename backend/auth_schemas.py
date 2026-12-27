"""
auth_schemas.py
Divyansh — Phase 1, T1/T2: request/response schemas for authentication.

Kept separate from the main schemas.py (roofs/leases/zones) so the auth
module is self-contained: auth_models.py + auth_schemas.py + auth_utils.py
+ routes/auth_api.py + auth_dependency.py.
"""

import re
import uuid
from datetime import datetime
from enum import Enum

from typing import Optional

from pydantic import BaseModel, Field, field_validator, model_validator


class SignupRole(str, Enum):
    """
    Public signup only allows these two — 'admin' is intentionally NOT
    selectable here. An admin account should never be creatable through an
    open endpoint; it has to be granted directly in the database (or by
    another admin, once that flow exists). Otherwise T5's require_admin
    checks would be trivially bypassable by anyone who signs up and picks
    "admin" as their role.
    """
    owner = "owner"
    seeker = "seeker"


class SignupRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120, examples=["Ramesh Gupta"])
    email: str = Field(..., max_length=255, examples=["ramesh@example.com"])
    phone: str = Field(..., min_length=10, max_length=15, examples=["9876543210"])
    password: str = Field(..., min_length=6, max_length=128, examples=["secret123"])
    role: SignupRole = Field(default=SignupRole.seeker, examples=["owner"])
    # DPDP Act 2023: no account without the user ticking the consent box.
    consent: bool = Field(default=False, examples=[True])

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        # Deliberately not pulling in the `email-validator` package for one
        # field — same lightweight-regex approach schemas.py already uses
        # for phone_number, kept consistent across the codebase.
        if "@" not in value or "." not in value.split("@")[-1]:
            raise ValueError("Enter a valid email address.")
        return value.strip().lower()

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        if not re.fullmatch(r"\d{10}", value):
            raise ValueError("Phone number must be exactly 10 digits.")
        return value


class LoginRequest(BaseModel):
    email: str = Field(..., examples=["ramesh@example.com"])
    password: str = Field(..., examples=["secret123"])


class UserOut(BaseModel):
    id: uuid.UUID
    name: str
    email: str
    phone: str
    role: str
    created_at: datetime

    model_config = {"from_attributes": True}


class UserPublic(BaseModel):
    """Slimmer shape for embedding inside login/signup responses (no id/created_at)."""
    name: str
    email: str
    phone: str
    role: str

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Google sign-in + password reset (Dec 2026)
# ---------------------------------------------------------------------------

class GoogleLoginRequest(BaseModel):
    """
    Payload for POST /api/auth/google.

    Either shape is accepted:
      credential   — an ID token (Google's own rendered button)
      access_token — an OAuth access token (our own styled button)
    Exactly one is required.
    """

    credential: Optional[str] = Field(None, min_length=20)
    access_token: Optional[str] = Field(None, min_length=20)

    @model_validator(mode="after")
    def _one_of(self):
        if not self.credential and not self.access_token:
            raise ValueError("Send either credential or access_token.")
        return self


class ForgotPasswordRequest(BaseModel):
    """Payload for POST /api/auth/forgot-password."""

    email: str = Field(..., min_length=3, max_length=255)


class ResetPasswordRequest(BaseModel):
    """Payload for POST /api/auth/reset-password."""

    token: str = Field(..., min_length=10, max_length=200)
    new_password: str = Field(..., min_length=6, max_length=128)


class GoogleCompleteRequest(BaseModel):
    """
    Payload for POST /api/auth/google/complete.

    The second half of Google sign-up: Google gave us a verified email, but
    VyomAcre needs a phone number on every account (owners are identified by
    it), so the user supplies it here along with their role.
    """

    signup_token: str = Field(..., min_length=20)
    phone: str = Field(..., min_length=10, max_length=10)
    # DPDP Act 2023: no account without the user ticking the consent box.
    consent: bool = Field(default=False, examples=[True])
    role: str = Field(..., examples=["owner", "seeker"])

    @field_validator("phone")
    @classmethod
    def _ten_digits(cls, value: str) -> str:
        if not value.isdigit():
            raise ValueError("Phone number must be 10 digits.")
        return value


class ChangePasswordRequest(BaseModel):
    """Payload for POST /api/auth/change-password."""

    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=6, max_length=128)


class UpiIdRequest(BaseModel):
    """Payload for POST /api/auth/upi-id — where an owner wants rent sent."""

    upi_id: str = Field(..., min_length=3, max_length=100, examples=["name@okhdfcbank"])

    @field_validator("upi_id")
    @classmethod
    def _looks_like_upi(cls, value: str) -> str:
        value = value.strip()
        if "@" not in value or " " in value:
            raise ValueError("That does not look like a UPI id (name@bank).")
        return value
