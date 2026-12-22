"""
routes/admin_api.py
Divyansh — Phase 1, T5: admin backend endpoints.

Note on /verify and /reject vs the existing PATCH /api/roofs/{id}/status
(Fix 6, from the earlier fix-list session):
  - PATCH /api/roofs/{id}/status sets the admin *business* approval
    (RoofStatus: approved/rejected/leased) — "should this listing go live".
  - PATCH /api/roofs/{id}/verify and .../reject (here) set the *GEE
    verification* result (VerificationStatus: verified/flagged) directly —
    a manual override for when GEE got it wrong, or a roof is stuck in
    pending_verification (e.g. a GEE call failed) and an admin wants to
    push it through by hand after checking manually.
These are two separate concerns and both endpoints are kept.
"""

import logging
import secrets
import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from typing import Optional

from auth_dependency import require_admin
from auth_models import User
from auth_utils import hash_password
from database import get_db
from models import LeaseRequest, RoofListing, RoofMedia, RoofStatusEnum, VerificationStatusEnum
from schemas import RoofListingOut
from utils.response_helper import error_response, success_response

logger = logging.getLogger("vyomacre.admin_api")

router = APIRouter(prefix="/api/admin", tags=["Admin"])


@router.get("/roofs")
def get_admin_roofs(
    status_filter: Optional[VerificationStatusEnum] = Query(
        default=None,
        alias="status",
        description="e.g. ?status=pending_verification — omit to list all roofs.",
    ),
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """List roofs for the admin queue, optionally filtered by verification_status."""
    try:
        query = db.query(RoofListing)
        if status_filter is not None:
            query = query.filter(RoofListing.verification_status == status_filter.value)

        roofs = query.order_by(RoofListing.created_at.desc()).all()

        return success_response(
            message=f"Fetched {len(roofs)} roof(s).",
            data=[RoofListingOut.model_validate(r) for r in roofs],
            code=200,
        )

    except SQLAlchemyError as db_err:
        logger.exception("Database error while fetching admin roofs")
        return error_response(
            message="Failed to fetch roofs due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )


@router.get("/stats")
def get_admin_stats(current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Dashboard counters for the admin panel."""
    try:
        total_roofs = db.query(RoofListing).count()
        pending = (
            db.query(RoofListing)
            .filter(RoofListing.verification_status == VerificationStatusEnum.pending_verification.value)
            .count()
        )
        verified = (
            db.query(RoofListing)
            .filter(RoofListing.verification_status == VerificationStatusEnum.verified.value)
            .count()
        )
        leased = db.query(RoofListing).filter(RoofListing.status == RoofStatusEnum.leased.value).count()
        total_users = db.query(User).count()
        total_leases = db.query(LeaseRequest).count()

        return success_response(
            message="Stats fetched successfully.",
            data={
                "total_roofs": total_roofs,
                "pending": pending,
                "verified": verified,
                "leased": leased,
                "total_users": total_users,
                "total_leases": total_leases,
            },
            code=200,
        )

    except SQLAlchemyError as db_err:
        logger.exception("Database error while computing admin stats")
        return error_response(
            message="Failed to compute stats due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )


# ---------------------------------------------------------------------------
# Users and leases (Dec 2026)
#
# The panel could only see rooftops. Support means being able to answer "who
# is this person" and "what happened to this deal" — hence these two.
# ---------------------------------------------------------------------------

@router.get("/users")
def get_admin_users(
    q: Optional[str] = Query(default=None, description="Search name, email or phone"),
    role: Optional[str] = Query(default=None, description="owner | seeker | admin"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """Every account, newest first, with how much each one has done."""
    try:
        query = db.query(User)

        if role in ("owner", "seeker", "admin"):
            query = query.filter(User.role == role)

        if q and q.strip():
            like = f"%{q.strip()}%"
            query = query.filter(
                or_(User.name.ilike(like), User.email.ilike(like), User.phone.ilike(like))
            )

        users = query.order_by(User.created_at.desc()).limit(500).all()

        # one grouped query per side, instead of a count per row
        roof_counts = {
            phone: count
            for phone, count in db.query(
                RoofListing.phone_number, func.count(RoofListing.id)
            ).group_by(RoofListing.phone_number).all()
        }
        request_counts = {
            str(seeker_id): count
            for seeker_id, count in db.query(
                LeaseRequest.seeker_id, func.count(LeaseRequest.id)
            ).group_by(LeaseRequest.seeker_id).all()
        }

        data = [
            {
                "id": str(u.id),
                "name": u.name,
                "email": u.email,
                "phone": u.phone,
                "role": getattr(u.role, "value", u.role),
                "created_at": u.created_at,
                "roofs": roof_counts.get(u.phone, 0),
                "requests": request_counts.get(str(u.id), 0),
            }
            for u in users
        ]

        return success_response(
            message=f"{len(data)} account(s).",
            data={"total": len(data), "users": data},
            code=200,
        )

    except SQLAlchemyError:
        logger.exception("Database error while listing users")
        return error_response(message="Could not load accounts.", code=500)


@router.get("/leases")
def get_admin_leases(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """Every lease request, with the roof and the person behind it."""
    try:
        query = db.query(LeaseRequest)
        if status_filter in ("pending", "accepted", "rejected"):
            query = query.filter(LeaseRequest.status == status_filter)

        leases = query.order_by(LeaseRequest.created_at.desc()).limit(500).all()

        roof_ids = {l.roof_id for l in leases}
        roofs = {
            r.id: r
            for r in db.query(RoofListing).filter(RoofListing.id.in_(roof_ids)).all()
        } if roof_ids else {}

        seeker_ids = {l.seeker_id for l in leases if l.seeker_id}
        seekers = {
            u.id: u
            for u in db.query(User).filter(User.id.in_(seeker_ids)).all()
        } if seeker_ids else {}

        data = []
        for l in leases:
            roof = roofs.get(l.roof_id)
            seeker = seekers.get(l.seeker_id)
            data.append({
                "id": str(l.id),
                "status": getattr(l.status, "value", l.status),
                "company_name": l.company_name,
                "created_at": l.created_at,
                "monthly_rent": l.monthly_rent,
                "lease_months": l.lease_months,
                "roof": {
                    "id": str(roof.id),
                    "owner_name": roof.owner_name,
                    "phone_number": roof.phone_number,
                    "area_sqft": roof.area_sqft,
                    "roof_type": roof.roof_type,
                } if roof else None,
                "seeker": {
                    "name": seeker.name,
                    "email": seeker.email,
                    "phone": seeker.phone,
                } if seeker else None,
            })

        return success_response(
            message=f"{len(data)} lease request(s).",
            data={"total": len(data), "leases": data},
            code=200,
        )

    except SQLAlchemyError:
        logger.exception("Database error while listing leases")
        return error_response(message="Could not load lease requests.", code=500)


@router.post("/users/{user_id}/reset-password")
def admin_reset_user_password(
    user_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """
    Sets a temporary password for someone who is locked out.

    The password is returned ONCE, in this response, and never stored in
    readable form. The admin passes it on and the person changes it later
    through "forgot password".
    """
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if user is None:
            return error_response(message="Account not found.", code=404)

        if user.email == current_user.email:
            return error_response(
                message="Use the normal reset flow for your own account.", code=400
            )

        temporary = secrets.token_urlsafe(9)
        user.password_hash = hash_password(temporary)
        user.reset_token_hash = None
        user.reset_expires_at = None
        db.commit()

        return success_response(
            message="Temporary password set. Share it, and ask them to change it.",
            data={"email": user.email, "temporary_password": temporary},
            code=200,
        )

    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error while resetting password for %s", user_id)
        return error_response(message="Could not reset that password.", code=500)


# ---------------------------------------------------------------------------
# Delete (Dec 2026)
#
# Real data needs a way out: a fake listing, a test account, a duplicate.
# Both endpoints delete for good, so both are admin-only and both report
# exactly how many rows went with them.
# ---------------------------------------------------------------------------

@router.delete("/roofs/{roof_id}")
def admin_delete_roof(
    roof_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """
    Deletes a listing and everything attached to it.

    The rows are removed explicitly rather than relying on cascade, because
    SQLite does not enforce foreign keys unless told to — and the same code
    must behave the same way locally and on Postgres.
    """
    try:
        roof = db.query(RoofListing).filter(RoofListing.id == roof_id).first()
        if roof is None:
            return error_response(message="Listing not found.", code=404)

        # media goes with the roof through the ORM cascade (delete-orphan);
        # lease requests are removed explicitly because SQLite will not
        # enforce the FK for us.
        media_removed = len(roof.media or [])
        leases_removed = (
            db.query(LeaseRequest)
            .filter(LeaseRequest.roof_id == roof_id)
            .delete(synchronize_session=False)
        )
        db.delete(roof)
        db.commit()

        logger.info(
            "admin %s deleted roof %s (%s media, %s lease requests)",
            current_user.email, roof_id, media_removed, leases_removed,
        )

        return success_response(
            message=f"Listing deleted, with {leases_removed} lease request(s) and {media_removed} file(s).",
            data={"roof_id": str(roof_id), "leases_removed": leases_removed, "media_removed": media_removed},
            code=200,
        )

    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error while deleting roof %s", roof_id)
        return error_response(message="Could not delete that listing.", code=500)


@router.delete("/users/{user_id}")
def admin_delete_user(
    user_id: uuid.UUID,
    with_roofs: bool = Query(
        default=False,
        description="Also delete the listings registered to this account's phone number",
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """
    Deletes an account.

    Their lease requests survive with the seeker link cleared (the FK is
    ON DELETE SET NULL) so the deal history does not vanish with the person.
    Roofs are tied to a phone number rather than a user id, so removing them
    has to be asked for explicitly — `?with_roofs=true`.
    """
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if user is None:
            return error_response(message="Account not found.", code=404)

        if user.email == current_user.email:
            return error_response(message="You cannot delete your own account.", code=400)

        roofs_removed = 0
        if with_roofs:
            roof_ids = [
                r.id for r in db.query(RoofListing).filter(RoofListing.phone_number == user.phone).all()
            ]
            for rid in roof_ids:
                db.query(LeaseRequest).filter(LeaseRequest.roof_id == rid).delete(synchronize_session=False)
                db.query(RoofMedia).filter(RoofMedia.roof_id == rid).delete(synchronize_session=False)
            roofs_removed = (
                db.query(RoofListing)
                .filter(RoofListing.phone_number == user.phone)
                .delete(synchronize_session=False)
            )

        email = user.email
        db.delete(user)
        db.commit()

        logger.info("admin %s deleted account %s (%s roofs)", current_user.email, email, roofs_removed)

        return success_response(
            message=f"Account deleted{', with their listings' if with_roofs else ''}.",
            data={"email": email, "roofs_removed": roofs_removed},
            code=200,
        )

    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error while deleting user %s", user_id)
        return error_response(message="Could not delete that account.", code=500)
