"""
routes/auth_api.py
Divyansh — Phase 1: authentication endpoints.
  T1 (14 Sep): POST /api/auth/signup
  T2 (15 Sep): POST /api/auth/login, GET /api/auth/me
"""

import hashlib
import json
import logging
import secrets
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import or_
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from auth_dependency import get_current_user
from auth_models import RoleEnum, User
from auth_schemas import (
    ChangePasswordRequest,
    UpiIdRequest,
    ForgotPasswordRequest,
    GoogleCompleteRequest,
    GoogleLoginRequest,
    LoginRequest,
    ResetPasswordRequest,
    SignupRequest,
    UserPublic,
)
from auth_utils import (
    JWTError,
    create_access_token,
    create_google_signup_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from config import settings
from database import get_db
import emailer
from utils.response_helper import error_response, success_response

logger = logging.getLogger("vyomacre.auth_api")

router = APIRouter(prefix="/api/auth", tags=["Auth"])

# Version of the privacy notice the consent checkbox refers to.
# Bump it when the notice changes, so old consents can be told apart.
CONSENT_VERSION = "2026-12-27"


@router.post("/signup", status_code=201)
def signup(payload: SignupRequest, db: Session = Depends(get_db)):
    """
    Register a new user (owner or seeker — never admin, see SignupRole).
    Returns a token immediately so the frontend can auto-login right after
    signup, without a separate login call.
    """
    # DPDP Act 2023: consent before the data is stored, not after.
    if not payload.consent:
        return error_response(
            message="Please tick the consent box — we need your permission to store your details.",
            code=422,
            error_details={"field": "consent"},
        )

    try:
        existing = (
            db.query(User)
            .filter(or_(User.email == payload.email, User.phone == payload.phone))
            .first()
        )
        if existing is not None:
            conflicting_field = "email" if existing.email == payload.email else "phone"
            return error_response(
                message="An account with this email or phone already exists.",
                code=409,
                error_details={"conflicting_field": conflicting_field},
            )

        user = User(
            name=payload.name,
            email=payload.email,
            phone=payload.phone,
            password_hash=hash_password(payload.password),
            role=payload.role.value,
            consent_at=datetime.now(timezone.utc),
            consent_version=CONSENT_VERSION,
        )
        db.add(user)
        db.commit()
        db.refresh(user)

        token = create_access_token(user_id=str(user.id), role=user.role)

        return success_response(
            message="User created",
            data={
                "user_id": str(user.id),
                "token": token,
                "user": UserPublic.model_validate(user).model_dump(),
            },
            code=201,
        )

    except SQLAlchemyError as db_err:
        db.rollback()
        logger.exception("Database error during signup")
        return error_response(
            message="Could not create the account due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    """
    Verify email + password, return a fresh JWT on success.

    Intentionally returns the same generic 401 message whether the email
    doesn't exist or the password is wrong — never reveal which one it
    was, so an attacker can't use this endpoint to enumerate registered
    emails.
    """
    try:
        user = db.query(User).filter(User.email == payload.email).first()

        if user is None or not verify_password(payload.password, user.password_hash):
            return error_response(
                message="Incorrect email or password.",
                code=401,
            )

        token = create_access_token(user_id=str(user.id), role=user.role)

        return success_response(
            message="Login successful.",
            data={
                "token": token,
                "user": UserPublic.model_validate(user).model_dump(),
            },
            code=200,
        )

    except SQLAlchemyError as db_err:
        logger.exception("Database error during login")
        return error_response(
            message="Could not log in due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    """Returns the profile of whoever the bearer token belongs to."""
    return success_response(
        message="Current user fetched successfully.",
        data=UserPublic.model_validate(current_user).model_dump(),
        code=200,
    )


# ---------------------------------------------------------------------------
# Google sign-in (Dec 2026)
# ---------------------------------------------------------------------------

GOOGLE_TOKENINFO = "https://oauth2.googleapis.com/tokeninfo?id_token="
GOOGLE_USERINFO = "https://www.googleapis.com/oauth2/v3/userinfo"


def _verify_google_token(credential: str) -> dict | None:
    """
    Asks Google what this ID token actually says.

    Using the tokeninfo endpoint keeps the backend free of the google-auth
    dependency — one HTTPS call, and Google does the signature check for us.
    The audience check below is the part we must not skip: without it, an ID
    token issued for *any other* Google app would be accepted here.
    """
    try:
        with urllib.request.urlopen(GOOGLE_TOKENINFO + credential, timeout=10) as resp:
            info = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, ValueError, TimeoutError):
        logger.warning("Google token verification failed (network)")
        return None

    if info.get("aud") != settings.GOOGLE_CLIENT_ID:
        logger.warning("Google token audience mismatch")
        return None
    if str(info.get("email_verified", "")).lower() != "true":
        return None
    if not info.get("email"):
        return None
    return info


def _verify_google_access_token(access_token: str) -> dict | None:
    """
    Same job as _verify_google_token, for the OAuth access token our own
    button produces. Google's userinfo endpoint only answers for a token
    issued to *this* app, so the audience check is implicit.
    """
    request = urllib.request.Request(
        GOOGLE_USERINFO, headers={"Authorization": f"Bearer {access_token}"}
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as resp:
            info = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, ValueError, TimeoutError):
        logger.warning("Google access-token verification failed")
        return None

    if not info.get("email") or str(info.get("email_verified", "")).lower() != "true":
        return None
    return info


@router.post("/google")
def google_login(payload: GoogleLoginRequest, db: Session = Depends(get_db)):
    """
    Sign in with a Google account.

    Only for accounts that already exist: VyomAcre needs a phone number on
    every user (owners are identified by it), and Google does not give us
    one. New users sign up normally once, then can use this button after.
    """
    if not settings.GOOGLE_CLIENT_ID:
        return error_response(
            message="Google sign-in is not configured on this server.",
            code=503,
        )

    if payload.access_token:
        info = _verify_google_access_token(payload.access_token)
    else:
        info = _verify_google_token(payload.credential)

    if info is None:
        return error_response(message="Could not verify that Google account.", code=401)

    email = str(info["email"]).lower().strip()

    try:
        user = db.query(User).filter(User.email == email).first()
        if user is None:
            # New person: Google vouched for the email, but VyomAcre needs a
            # phone number, which Google does not provide. Hand the frontend a
            # short-lived token so it can ask for one, then finish here.
            return success_response(
                message="Add your phone number to finish signing up.",
                data={
                    "needs_phone": True,
                    "signup_token": create_google_signup_token(email, info.get("name") or ""),
                    "email": email,
                    "name": info.get("name") or "",
                },
                code=200,
            )

        token = create_access_token(user_id=str(user.id), role=user.role)
        return success_response(
            message="Login successful.",
            data={"token": token, "user": UserPublic.model_validate(user).model_dump()},
            code=200,
        )
    except SQLAlchemyError:
        logger.exception("Database error during Google login")
        return error_response(message="Could not log in due to a database error.", code=500)


# ---------------------------------------------------------------------------
# Password reset (Dec 2026)
# ---------------------------------------------------------------------------

def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


@router.get("/capabilities")
def auth_capabilities():
    """Lets the UI hide features the server cannot actually do."""
    return success_response(
        message="Auth capabilities.",
        data={
            "google_login": bool(settings.GOOGLE_CLIENT_ID),
            # Public by design — the browser needs it to render the button.
            "google_client_id": settings.GOOGLE_CLIENT_ID or None,
            "email_reset": emailer.is_configured(),
        },
        code=200,
    )


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """
    Starts a password reset.

    Always answers the same way, whether or not the email exists — otherwise
    this endpoint becomes a free tool for checking which people have accounts.
    """
    generic = "If an account uses that email, a reset link is on its way."

    try:
        email = payload.email.lower().strip()
        user = db.query(User).filter(User.email == email).first()

        if user is not None:
            token = secrets.token_urlsafe(32)
            user.reset_token_hash = _hash_token(token)
            user.reset_expires_at = datetime.now(timezone.utc) + timedelta(
                minutes=settings.PASSWORD_RESET_MINUTES
            )
            db.commit()

            link = f"{settings.APP_BASE_URL}/reset-password?token={token}"
            sent = emailer.send_password_reset(
                to=user.email,
                name=user.name,
                reset_link=link,
                minutes=settings.PASSWORD_RESET_MINUTES,
            )
            if not sent:
                # Not shown to the caller (that would leak that the account
                # exists) — but it must be visible in the logs.
                logger.warning("reset link could not be emailed for user %s", user.id)

        return success_response(message=generic, data={"sent": True}, code=200)

    except SQLAlchemyError:
        logger.exception("Database error during forgot-password")
        # Still generic: a different answer here would leak too.
        return success_response(message=generic, data={"sent": True}, code=200)


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Finishes the reset. One use only: the token is cleared on success."""
    try:
        token_hash = _hash_token(payload.token)
        user = db.query(User).filter(User.reset_token_hash == token_hash).first()

        if user is None or user.reset_expires_at is None:
            return error_response(message="This reset link is not valid.", code=400)

        expires = user.reset_expires_at
        if expires.tzinfo is None:  # SQLite hands back naive datetimes
            expires = expires.replace(tzinfo=timezone.utc)

        if expires < datetime.now(timezone.utc):
            return error_response(
                message="This reset link has expired. Please request a new one.",
                code=400,
            )

        user.password_hash = hash_password(payload.new_password)
        user.reset_token_hash = None
        user.reset_expires_at = None
        db.commit()

        return success_response(message="Password updated. You can log in now.", code=200)

    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error during reset-password")
        return error_response(message="Could not reset the password right now.", code=500)


@router.post("/google/complete")
def google_signup_complete(payload: GoogleCompleteRequest, db: Session = Depends(get_db)):
    """
    Creates the account after Google sign-up, using the phone number the user
    just typed.

    The token proves the email was verified by Google moments ago — without
    that check, anyone could post any email address here and create an
    account for it.
    """
    if not settings.GOOGLE_CLIENT_ID:
        return error_response(message="Google sign-in is not configured on this server.", code=503)

    try:
        claims = decode_access_token(payload.signup_token)
    except JWTError:
        return error_response(message="That sign-up expired. Please start again.", code=400)

    if claims.get("purpose") != "google_signup":
        return error_response(message="That sign-up link is not valid.", code=400)

    email = str(claims.get("email") or "").lower().strip()
    name = str(claims.get("name") or "").strip() or email.split("@")[0]
    if not email:
        return error_response(message="That sign-up link is not valid.", code=400)

    role_value = (payload.role or "").strip().lower()
    if role_value not in ("owner", "seeker"):
        return error_response(message="Choose whether you are an owner or a seeker.", code=422)

    # DPDP Act 2023: consent before the account (and its data) exists.
    if not payload.consent:
        return error_response(
            message="Please tick the consent box — we need your permission to store your details.",
            code=422,
            error_details={"field": "consent"},
        )

    try:
        if db.query(User).filter(User.email == email).first() is not None:
            return error_response(
                message="An account with this email already exists. Please log in.", code=409
            )
        if db.query(User).filter(User.phone == payload.phone).first() is not None:
            return error_response(
                message="This phone number is already registered. Please log in.", code=409
            )

        # No password was ever chosen: store a random one so the password
        # login path stays unusable until they set one via "forgot password".
        user = User(
            name=name,
            email=email,
            phone=payload.phone,
            password_hash=hash_password(secrets.token_urlsafe(24)),
            role=RoleEnum(role_value),
            consent_at=datetime.now(timezone.utc),
            consent_version=CONSENT_VERSION,
        )
        db.add(user)
        db.commit()
        db.refresh(user)

        token = create_access_token(user_id=str(user.id), role=user.role)
        return success_response(
            message="Account created.",
            data={"token": token, "user": UserPublic.model_validate(user).model_dump()},
            code=201,
        )

    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error during Google sign-up completion")
        return error_response(message="Could not create the account right now.", code=500)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Changes the password of the signed-in account.

    Requires the current password — a stolen session token alone should not be
    enough to lock the real owner out of their account.
    """
    try:
        if not verify_password(payload.current_password, current_user.password_hash):
            return error_response(message="Your current password is not correct.", code=400)

        if payload.current_password == payload.new_password:
            return error_response(
                message="The new password must be different from the current one.", code=400
            )

        current_user.password_hash = hash_password(payload.new_password)
        # any pending reset link stops working the moment the password changes
        current_user.reset_token_hash = None
        current_user.reset_expires_at = None
        db.commit()

        return success_response(message="Password changed.", code=200)

    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error while changing password")
        return error_response(message="Could not change the password right now.", code=500)


@router.post("/upi-id")
def set_upi_id(
    payload: UpiIdRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Stores where this owner wants rent paid.

    Nothing is verified here — a UPI id can only be confirmed by sending to
    it. It is shown to the company on the lease, and the payment happens in
    their own UPI app, so a wrong id fails there, not here.
    """
    try:
        current_user.upi_id = payload.upi_id.strip()
        db.commit()
        return success_response(
            message="UPI id saved.", data={"upi_id": current_user.upi_id}, code=200
        )
    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error while saving UPI id")
        return error_response(message="Could not save that UPI id.", code=500)
