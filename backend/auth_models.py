"""
auth_models.py
Divyansh — Phase 1, T1: User table for authentication.

Kept as its own file (separate from models.py) per the task spec, since
auth is a distinct concern from the roof/lease/zone domain models.
"""

import enum
import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from database import Base


class RoleEnum(str, enum.Enum):
    owner = "owner"
    seeker = "seeker"
    admin = "admin"


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True
    )

    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False, unique=True, index=True)
    phone: Mapped[str] = mapped_column(String(15), nullable=False, unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)

    role: Mapped[RoleEnum] = mapped_column(
        String(20),
        nullable=False,
        default=RoleEnum.seeker,
        server_default=RoleEnum.seeker.value,
    )

    created_at: Mapped[datetime] = mapped_column(server_default=func.now(), nullable=False)

    # --- Rent collection (Dec 2026) ---
    # The owner's UPI id, so a company can pay the rent straight into their
    # account. VyomAcre never holds the money — it only builds the link.
    upi_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)

    # --- Password reset (Dec 2026) ---
    # Only a SHA-256 of the token is stored, so a database leak cannot be
    # replayed to reset anyone's password. Both columns are cleared the
    # moment the token is used.
    reset_token_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    reset_expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # --- DPDP Act 2023 consent (Dec 2026) ---
    # The moment the user ticked the consent box at sign-up, and which version
    # of the privacy notice they agreed to. Both are NULL for accounts created
    # before the checkbox existed.
    consent_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    consent_version: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)

    def __repr__(self) -> str:
        return f"<User id={self.id} email={self.email} role={self.role}>"