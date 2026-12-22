"""
routes/roof_api.py
Roof onboarding endpoints for VyomAcre.
"""

import logging
import uuid
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from database import get_db
from auth_dependency import require_admin, require_owner
from config import settings
from auth_models import User
from models import MediaTypeEnum, RoofListing, RoofMedia, RoofStatusEnum, VerificationStatusEnum
from schemas import (
    RoofListingCreate,
    RoofVerifyRequest,
    RoofListingOut,
    RoofMediaCreate,
    RoofMediaOut,
    RoofStatusUpdate,
)
from utils.response_helper import error_response, success_response

logger = logging.getLogger("vyomacre.roof_api")

router = APIRouter(prefix="/api/roofs", tags=["Roofs"])


@router.post("/add")
def add_roof_listing(
    payload: RoofListingCreate,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """
    Onboard a new rooftop listing.

    Request validation is handled by `RoofListingCreate` (schemas.py).
    Any validation failure is caught globally by the RequestValidationError
    handler registered in main.py, which returns the standardized error
    envelope automatically.

    T3 addition: `owner_name` / `phone_number` are now taken from the
    authenticated user (current_user), not from the request body. Before
    auth existed, the client had to self-report these; trusting them now
    that we know who's actually logged in would let any owner submit a
    roof under someone else's name/phone. Harsh's OwnerForm.jsx can keep
    sending those fields — they're just ignored server-side now.

    Dec 2026: the listing is saved and waits for a manual check. There is no
    automatic area estimate any more — see PATCH /{roof_id}/verify.
    """
    try:
        # area_sqft is optional on the request now (PDF: "estimated_area_sqft
        # (optional, GEE bhi calculate karega)"). RoofListing.area_sqft is a
        # NOT NULL column in Postgres (models.py), so passing None straight
        # through causes psycopg2.errors.NotNullViolation. Fall back to a
        # 0.0 placeholder here; run_area_verification below will populate
        # gee_estimated_area_sqft once GEE finishes, which is the
        # authoritative figure to show on the dashboard in that case.
        submitted_area = payload.area_sqft if payload.area_sqft is not None else 0.0

        new_roof = RoofListing(
            owner_name=current_user.name,
            phone_number=current_user.phone,
            area_sqft=submitted_area,
            roof_type=payload.roof_type.value,
            latitude=payload.latitude,
            longitude=payload.longitude,
        )

        db.add(new_roof)
        db.commit()
        db.refresh(new_roof)

        # Dec 2026: the Sentinel-2 check is gone. At 10 m/pixel one pixel
        # covers ~1,000 sq ft, which cannot measure a rooftop. Listings now
        # wait for an admin to trace the roof on satellite imagery and enter
        # the measured area (PATCH /{id}/verify).
        new_roof.verification_message = "Waiting for a manual check on satellite imagery."
        db.commit()
        db.refresh(new_roof)

        return success_response(
            message="Listing added. We will check it on satellite imagery shortly.",
            data=RoofListingOut.model_validate(new_roof),
            code=200,
        )

    except SQLAlchemyError as db_err:
        db.rollback()
        logger.exception("Database error while adding roof listing")
        return error_response(
            message="Failed to save roof listing due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )

    except Exception as exc:  # noqa: BLE001 - final safety net for unexpected errors
        db.rollback()
        logger.exception("Unexpected error while adding roof listing")
        return error_response(
            message="An unexpected error occurred while adding the roof listing.",
            code=500,
            error_details={"reason": str(exc)},
        )


@router.get("")
def get_roof_listings(
    status_filter: Optional[RoofStatusEnum] = Query(
        default=None,
        alias="status",
        description="Optional filter on admin approval status, e.g. ?status=approved",
    ),
    verification_filter: Optional[VerificationStatusEnum] = Query(
        default=None,
        alias="verification",
        description="Optional filter on GEE verification status, e.g. ?verification=verified",
    ),
    min_area: Optional[float] = Query(
        default=None,
        ge=0,
        description="Optional minimum area_sqft filter, e.g. ?min_area=500",
    ),
    roof_type: Optional[str] = Query(
        default=None,
        description="Optional roof type filter, e.g. ?roof_type=flat",
    ),
    owner_id: Optional[str] = Query(
        default=None,
        description=(
            "Optional owner filter (Day 9 API contract), e.g. ?owner_id=9876543210. "
            "Same lookup as GET /api/roofs/owner/{phone_number} — owners are "
            "identified by phone_number, there's no separate Owner table yet."
        ),
    ),
    db: Session = Depends(get_db),
):
    """
    Fetch roof listings, with optional filters (Day 3 base + Day 5-7
    additions for Ritesh's Company Marketplace filters — Min Area,
    Property Type — Day 9's owner_id filter, and verification-status
    filtering so only GEE-verified pins can be shown on the map if desired).

    Always returns through the standardized `success_response` wrapper,
    even when the result set is empty — an empty list is not an error.
    """
    try:
        query = db.query(RoofListing)

        if status_filter is not None:
            query = query.filter(RoofListing.status == status_filter.value)

        if verification_filter is not None:
            query = query.filter(RoofListing.verification_status == verification_filter.value)

        if min_area is not None:
            query = query.filter(RoofListing.area_sqft >= min_area)

        if roof_type is not None:
            query = query.filter(RoofListing.roof_type == roof_type)

        if owner_id is not None:
            query = query.filter(RoofListing.phone_number == owner_id)

        roofs = query.order_by(RoofListing.created_at.desc()).all()

        return success_response(
            message="Roof listings fetched successfully.",
            data=[RoofListingOut.model_validate(roof) for roof in roofs],
            code=200,
        )

    except SQLAlchemyError as db_err:
        logger.exception("Database error while fetching roof listings")
        return error_response(
            message="Failed to fetch roof listings due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )

    except Exception as exc:  # noqa: BLE001 - final safety net for unexpected errors
        logger.exception("Unexpected error while fetching roof listings")
        return error_response(
            message="An unexpected error occurred while fetching roof listings.",
            code=500,
            error_details={"reason": str(exc)},
        )


@router.get("/owner/{phone_number}")
def get_roofs_by_owner(
    phone_number: str,
    current_user: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """
    Fetch all listings submitted by one owner (Day 5-7 — Harsh's Owner
    Status Dashboard). Owners don't know their listing's UUID, but they
    do know their own phone number, so that's the lookup key here.

    Dec 2026: this used to be public. Anyone could pass a phone number and get
    back every property registered to it — a free way to link a person to an
    address. It now requires the owner's own token and only answers for their
    own number (admins may look up anyone).
    """
    role = getattr(current_user.role, "value", current_user.role)
    if role != "admin" and phone_number != current_user.phone:
        return error_response(
            message="You can only view your own listings.",
            code=403,
        )

    try:
        roofs = (
            db.query(RoofListing)
            .filter(RoofListing.phone_number == phone_number)
            .order_by(RoofListing.created_at.desc())
            .all()
        )

        return success_response(
            message=f"Fetched {len(roofs)} listing(s) for this owner.",
            data=[RoofListingOut.model_validate(roof) for roof in roofs],
            code=200,
        )

    except SQLAlchemyError as db_err:
        logger.exception("Database error while fetching owner's roof listings")
        return error_response(
            message="Failed to fetch listings due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )


@router.get("/verified")
def get_verified_roof_listings(db: Session = Depends(get_db)):
    """
    Day 9 convenience endpoint — same data as GET /api/roofs?verification=verified,
    but as its own path since Ritesh's MapDashboard.jsx spec (Day 9) names
    GET /api/roofs/verified directly.

    Must be registered before GET /{roof_id} below — otherwise FastAPI
    would try to parse "verified" as a UUID path param and 422 instead of
    matching this route.
    """
    try:
        roofs = (
            db.query(RoofListing)
            .filter(RoofListing.verification_status == VerificationStatusEnum.verified.value)
            .order_by(RoofListing.created_at.desc())
            .all()
        )

        return success_response(
            message=f"Fetched {len(roofs)} verified listing(s).",
            data=[RoofListingOut.model_validate(roof) for roof in roofs],
            code=200,
        )

    except SQLAlchemyError as db_err:
        logger.exception("Database error while fetching verified roof listings")
        return error_response(
            message="Failed to fetch verified roof listings due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )


# ---------------------------------------------------------------------------
# Photos and videos (Dec 2026)
# ---------------------------------------------------------------------------

@router.get("/media-config")
def get_media_config():
    """
    Public: tells the frontend whether uploads are switched on, and where to
    send the files. The Cloudinary cloud name and an *unsigned* upload preset
    are public by design — they are what every browser using this page needs.
    """
    enabled = bool(settings.CLOUDINARY_CLOUD_NAME and settings.CLOUDINARY_UPLOAD_PRESET)
    return success_response(
        message="Media upload configuration.",
        data={
            "enabled": enabled,
            "cloud_name": settings.CLOUDINARY_CLOUD_NAME or None,
            "upload_preset": settings.CLOUDINARY_UPLOAD_PRESET or None,
            "max_photos": settings.MAX_PHOTOS_PER_ROOF,
            "max_videos": settings.MAX_VIDEOS_PER_ROOF,
            "min_photos": settings.MIN_PHOTOS_PER_ROOF,
            "min_videos": settings.MIN_VIDEOS_PER_ROOF,
            "max_video_seconds": settings.MAX_VIDEO_SECONDS,
        },
        code=200,
    )


@router.post("/{roof_id}/media")
def add_roof_media(
    roof_id: uuid.UUID,
    payload: RoofMediaCreate,
    current_user: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """
    Attaches an already-uploaded file to a roof.

    The browser uploads to Cloudinary first, then calls this with the URL —
    so no large file ever passes through this server. The URL is checked
    against our own Cloudinary cloud, otherwise anyone could attach any
    address on the internet to their listing.
    """
    try:
        roof = db.query(RoofListing).filter(RoofListing.id == roof_id).first()
        if roof is None:
            return error_response(message="Roof listing not found.", code=404)

        if roof.phone_number != current_user.phone:
            return error_response(
                message="You can only add photos to your own listings.", code=403
            )

        media_type = (payload.media_type or "").strip().lower()
        if media_type not in ("photo", "video"):
            return error_response(message="media_type must be 'photo' or 'video'.", code=422)

        expected_prefix = f"https://res.cloudinary.com/{settings.CLOUDINARY_CLOUD_NAME}/"
        if not settings.CLOUDINARY_CLOUD_NAME or not payload.url.startswith(expected_prefix):
            return error_response(
                message="That file address is not from the configured image host.", code=422
            )

        existing = db.query(RoofMedia).filter(RoofMedia.roof_id == roof_id).all()
        photos = sum(1 for m in existing if str(m.media_type).endswith("photo"))
        videos = sum(1 for m in existing if str(m.media_type).endswith("video"))

        if media_type == "photo" and photos >= settings.MAX_PHOTOS_PER_ROOF:
            return error_response(
                message=f"A listing can have at most {settings.MAX_PHOTOS_PER_ROOF} photos.", code=422
            )
        if media_type == "video" and videos >= settings.MAX_VIDEOS_PER_ROOF:
            return error_response(
                message=f"A listing can have at most {settings.MAX_VIDEOS_PER_ROOF} videos.", code=422
            )

        media = RoofMedia(
            roof_id=roof_id,
            media_type=MediaTypeEnum(media_type),
            url=payload.url,
            public_id=payload.public_id,
        )
        db.add(media)
        db.commit()
        db.refresh(media)

        return success_response(
            message="Added to the listing.",
            data=RoofMediaOut.model_validate(media),
            code=201,
        )

    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error while adding media to roof %s", roof_id)
        return error_response(message="Could not save that file. Please try again.", code=500)


@router.delete("/{roof_id}/media/{media_id}")
def delete_roof_media(
    roof_id: uuid.UUID,
    media_id: uuid.UUID,
    current_user: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """Removes a photo/video from a listing. Owner only."""
    try:
        roof = db.query(RoofListing).filter(RoofListing.id == roof_id).first()
        if roof is None:
            return error_response(message="Roof listing not found.", code=404)
        if roof.phone_number != current_user.phone:
            return error_response(
                message="You can only remove photos from your own listings.", code=403
            )

        media = (
            db.query(RoofMedia)
            .filter(RoofMedia.id == media_id, RoofMedia.roof_id == roof_id)
            .first()
        )
        if media is None:
            return error_response(message="That file is not on this listing.", code=404)

        db.delete(media)
        db.commit()
        return success_response(message="Removed.", data=None, code=200)

    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error while deleting media %s", media_id)
        return error_response(message="Could not remove that file.", code=500)


@router.get("/{roof_id}")
def get_roof_listing_by_id(roof_id: uuid.UUID, db: Session = Depends(get_db)):
    """
    Fetch a single roof listing by ID — used wherever the frontend already
    has a specific listing's ID (e.g. a detail view opened from a map pin
    or a list row) and just needs its latest verification status.
    """
    try:
        roof = db.query(RoofListing).filter(RoofListing.id == roof_id).first()

        if roof is None:
            return error_response(
                message="Roof listing not found.",
                code=404,
                error_details={"roof_id": str(roof_id)},
            )

        return success_response(
            message="Roof listing fetched successfully.",
            data=RoofListingOut.model_validate(roof),
            code=200,
        )

    except SQLAlchemyError as db_err:
        logger.exception("Database error while fetching roof listing %s", roof_id)
        return error_response(
            message="Failed to fetch the roof listing due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )


@router.patch("/{roof_id}/status")
def update_roof_status(
    roof_id: uuid.UUID,
    payload: RoofStatusUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Fix 6 (Divyansh's fix list) — admin approve/reject.

    T3 addition: now gated behind require_admin. This wasn't in the PDF's
    explicit T3 list (which only named POST /api/roofs/add,
    POST /api/lease-requests, PATCH /api/lease-requests/{id}) — but this
    route already existed as an admin-only action (Fix 6), and leaving it
    open while everything else got locked down would be an inconsistent,
    unprotected admin endpoint. Flagging this as an addition beyond spec.

    Completes the 3-step flow: GEE auto-verification (Day 4) -> admin
    approval (here) -> only then does the roof show up for companies via
    GET /api/roofs/verified (which already filters on verification_status,
    independent of this admin `status` field — a roof can be GEE-verified
    but still pending admin sign-off, or vice versa).

    Only "approved" / "rejected" are accepted here (RoofStatusUpdatable) —
    "pending" is the automatic starting state and "leased" is set
    automatically when a lease request is accepted (Fix 7,
    routes/lease_api.py), never directly through this endpoint.
    """
    try:
        roof = db.query(RoofListing).filter(RoofListing.id == roof_id).first()

        if roof is None:
            return error_response(
                message="Roof listing not found.",
                code=404,
                error_details={"roof_id": str(roof_id)},
            )

        roof.status = RoofStatusEnum(payload.status.value)
        db.commit()
        db.refresh(roof)

        return success_response(
            message=f"Roof status updated to '{payload.status.value}'.",
            data=RoofListingOut.model_validate(roof),
            code=200,
        )

    except SQLAlchemyError as db_err:
        db.rollback()
        logger.exception("Database error while updating roof status for %s", roof_id)
        return error_response(
            message="Failed to update roof status due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )


@router.patch("/{roof_id}/verify")
def verify_roof(
    roof_id: uuid.UUID,
    payload: Optional[RoofVerifyRequest] = None,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Admin confirms a listing after looking at the roof on satellite imagery.

    Since Dec 2026 this is the *only* way a roof gets verified — the old
    Sentinel-2 estimate was too coarse to measure anything. The admin traces
    the roof on Google Maps and types the area they measured; that becomes
    the number the marketplace trusts.
    """
    try:
        roof = db.query(RoofListing).filter(RoofListing.id == roof_id).first()
        if roof is None:
            return error_response(
                message="Roof listing not found.",
                code=404,
                error_details={"roof_id": str(roof_id)},
            )

        # A listing without photos is a claim, not a property. Refuse to
        # verify one until the owner has uploaded the minimum.
        photos = sum(1 for m in (roof.media or []) if str(m.media_type).endswith("photo"))
        videos = sum(1 for m in (roof.media or []) if str(m.media_type).endswith("video"))

        if photos < settings.MIN_PHOTOS_PER_ROOF or videos < settings.MIN_VIDEOS_PER_ROOF:
            return error_response(
                message=(
                    f"This listing needs at least {settings.MIN_PHOTOS_PER_ROOF} photos and "
                    f"{settings.MIN_VIDEOS_PER_ROOF} video before it can be verified "
                    f"(it has {photos} photo(s) and {videos} video(s))."
                ),
                code=422,
                error_details={"photos": photos, "videos": videos},
            )

        measured = payload.measured_area_sqft if payload else None
        if measured is not None:
            roof.measured_area_sqft = measured

        roof.verification_status = VerificationStatusEnum.verified
        roof.verified_by = current_user.email

        if payload and payload.note:
            roof.verification_message = payload.note
        elif measured is not None and roof.area_sqft:
            diff = (measured - roof.area_sqft) / roof.area_sqft * 100
            roof.verification_message = (
                f"Checked on satellite imagery: {measured:,.0f} sq ft "
                f"({diff:+.0f}% vs the {roof.area_sqft:,.0f} sq ft declared)."
            )
        else:
            roof.verification_message = "Checked on satellite imagery."

        db.commit()
        db.refresh(roof)

        return success_response(
            message="Roof verified.",
            data=RoofListingOut.model_validate(roof),
            code=200,
        )

    except SQLAlchemyError as db_err:
        db.rollback()
        logger.exception("Database error while verifying roof %s", roof_id)
        return error_response(
            message="Failed to verify the roof due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )


@router.patch("/{roof_id}/reject")
def reject_roof(roof_id: uuid.UUID, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """T5 — admin manually sets verification_status = 'flagged'."""
    try:
        roof = db.query(RoofListing).filter(RoofListing.id == roof_id).first()
        if roof is None:
            return error_response(
                message="Roof listing not found.",
                code=404,
                error_details={"roof_id": str(roof_id)},
            )

        roof.verification_status = VerificationStatusEnum.flagged
        db.commit()
        db.refresh(roof)

        return success_response(
            message="Roof marked as flagged.",
            data=RoofListingOut.model_validate(roof),
            code=200,
        )

    except SQLAlchemyError as db_err:
        db.rollback()
        logger.exception("Database error while rejecting roof %s", roof_id)
        return error_response(
            message="Failed to reject the roof due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )