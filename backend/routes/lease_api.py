"""
routes/lease_api.py
Divyansh — Day 9: Lease request flow (Company -> Owner).

Identity & privacy fix (Sonnet task brief, Sep 2026): seeker_id is now
recorded on create, the owner-side GET is auth-protected and no longer
takes a client-supplied owner_id, and a new /mine endpoint lets a seeker
fetch their own requests.

Endpoints:
    POST   /api/lease-requests        — a company (seeker) requests a roof
    GET    /api/lease-requests/mine   — the authenticated seeker's own requests
    GET    /api/lease-requests        — the authenticated owner's incoming requests
    PATCH  /api/lease-requests/{id}   — owner accepts/rejects

Owner identity note:
    VyomAcre doesn't have a separate Owner accounts table yet — a roof's
    owner is identified by RoofListing.phone_number. So "an owner's" lease
    requests are found by first finding which roofs belong to
    current_user.phone, then fetching lease requests against those roof
    IDs. If a real Owner table is added later, only this lookup needs to
    change — the route contract stays the same.

Seeker identity note:
    Companies/seekers DO have a real account (the `users` table), so their
    identity is stored directly as LeaseRequest.seeker_id (a FK to
    users.id) rather than looked up indirectly like the owner is. Rows
    created before this fix have seeker_id = NULL (test data) — see
    migrate_add_seeker_id.py.
"""

import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from database import get_db
from auth_dependency import get_current_user, require_owner, require_seeker
from auth_models import User
from models import (
    LeaseRequest,
    LeaseStatusEnum,
    RentEntry,
    RentStatusEnum,
    RoofListing,
    RoofStatusEnum,
)
from schemas import (
    AgreementOut,
    RentEntryOut,
    RentMarkUpdate,
    AgreementParty,
    AgreementRoof,
    AgreementTerms,
    LeaseRequestCreate,
    LeaseRequestOut,
    LeaseRequestStatusUpdate,
)
from utils.response_helper import error_response, success_response

logger = logging.getLogger("vyomacre.lease_api")

router = APIRouter(prefix="/api/lease-requests", tags=["Lease Requests"])


@router.post("")
def create_lease_request(
    payload: LeaseRequestCreate,
    current_user: User = Depends(require_seeker),
    db: Session = Depends(get_db),
):
    """
    A company (seeker account) sends a lease request for a specific roof.

    seeker_id is always taken from the token (current_user.id) — never
    from the request body — same identity pattern as RoofListing's
    owner_name/phone_number (see roof_api.py).

    company_name intentionally stays a client-supplied field. The User
    model only has a personal `name`, no separate "company name" — a
    seeker's account holder and the company they're requesting on behalf
    of aren't necessarily the same string, so overriding this with
    current_user.name would be a real UX regression, not just a security
    tightening. This is intentional, please don't "fix" it again. The role
    gate (require_seeker) still ensures only seeker accounts can call this
    at all.
    """
    try:
        roof = db.query(RoofListing).filter(RoofListing.id == payload.roof_id).first()
        if roof is None:
            return error_response(
                message="Cannot create a lease request — roof listing not found.",
                code=404,
                error_details={"roof_id": str(payload.roof_id)},
            )

        lease_request = LeaseRequest(
            roof_id=payload.roof_id,
            company_name=payload.company_name,
            seeker_id=current_user.id,
        )
        db.add(lease_request)
        db.commit()
        db.refresh(lease_request)

        return success_response(
            message="Lease request sent successfully.",
            data=LeaseRequestOut.model_validate(lease_request),
            code=200,
        )

    except SQLAlchemyError as db_err:
        db.rollback()
        logger.exception("Database error while creating lease request")
        return error_response(
            message="Failed to create the lease request due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )


@router.get("/mine")
def get_my_lease_requests(
    current_user: User = Depends(require_seeker),
    db: Session = Depends(get_db),
):
    """
    A seeker's own lease requests, across all roofs — identity comes from
    the token (current_user.id), same pattern as everywhere else in this
    file.

    Route order note: registered before the plain GET "" (owner) route and
    ahead of where any future GET "/{param}" route would go, so a literal
    path segment ("mine") is never accidentally captured as a path
    parameter. There's no such route today (only PATCH has a path param),
    but keeping this first is what makes it safe to add one later without
    silently breaking this endpoint.
    """
    try:
        requests = (
            db.query(LeaseRequest)
            .filter(LeaseRequest.seeker_id == current_user.id)
            .order_by(LeaseRequest.created_at.desc())
            .all()
        )

        return success_response(
            message=f"Fetched {len(requests)} lease request(s) for this seeker.",
            data=[LeaseRequestOut.model_validate(req) for req in requests],
            code=200,
        )

    except SQLAlchemyError as db_err:
        logger.exception(
            "Database error while fetching lease requests for seeker %s", current_user.id
        )
        return error_response(
            message="Failed to fetch lease requests due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )


@router.get("")
def get_lease_requests(
    current_user: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """
    Fetch every lease request for the roofs belonging to the authenticated
    owner.

    Privacy fix: this endpoint used to take `owner_id` as an open query
    param with NO auth dependency at all — anyone could read any phone
    number's lease requests just by guessing/knowing it. Identity now
    comes from the token (current_user.phone), same pattern as everywhere
    else; the query param is gone.
    """
    try:
        roof_ids = [
            row.id
            for row in db.query(RoofListing.id)
            .filter(RoofListing.phone_number == current_user.phone)
            .all()
        ]

        if not roof_ids:
            return success_response(
                message="No roofs found for this owner — no lease requests to show.",
                data=[],
                code=200,
            )

        requests = (
            db.query(LeaseRequest)
            .filter(LeaseRequest.roof_id.in_(roof_ids))
            .order_by(LeaseRequest.created_at.desc())
            .all()
        )

        return success_response(
            message=f"Fetched {len(requests)} lease request(s) for this owner.",
            data=[LeaseRequestOut.model_validate(req) for req in requests],
            code=200,
        )

    except SQLAlchemyError as db_err:
        logger.exception(
            "Database error while fetching lease requests for owner %s", current_user.phone
        )
        return error_response(
            message="Failed to fetch lease requests due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )


@router.patch("/{lease_request_id}")
def update_lease_request_status(
    lease_request_id: uuid.UUID,
    payload: LeaseRequestStatusUpdate,
    current_user: User = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """
    Owner accepts or rejects a pending lease request.

    T3: gated behind require_owner, plus an explicit ownership check below —
    being *an* owner isn't enough, they must own the specific roof this
    lease request is for. Without that second check, any owner account
    could accept/reject requests on anyone else's roof.

    Fix 7 (Divyansh's fix list): accepting a request now also marks the
    underlying roof's admin `status` as "leased" — previously the lease
    request itself changed status but the roof stayed "pending" forever,
    so there was no visible outcome of accepting a request.

    Unchanged by the identity/privacy fix — kept exactly as-is.
    """
    try:
        lease_request = db.query(LeaseRequest).filter(LeaseRequest.id == lease_request_id).first()

        if lease_request is None:
            return error_response(
                message="Lease request not found.",
                code=404,
                error_details={"lease_request_id": str(lease_request_id)},
            )

        roof = db.query(RoofListing).filter(RoofListing.id == lease_request.roof_id).first()

        if roof is None or roof.phone_number != current_user.phone:
            return error_response(
                message="You can only manage lease requests for your own roofs.",
                code=403,
            )

        lease_request.status = LeaseStatusEnum(payload.status.value)

        # Agreement terms are optional and owner-only. Sent either with the
        # accept call or later from /agreement/{id} — only overwrite what
        # was actually provided, so a plain accept never wipes existing terms.
        if payload.monthly_rent is not None:
            lease_request.monthly_rent = payload.monthly_rent
        if payload.lease_months is not None:
            lease_request.lease_months = payload.lease_months
        if payload.start_date is not None:
            lease_request.start_date = payload.start_date

        if lease_request.status == LeaseStatusEnum.accepted:
            roof.status = RoofStatusEnum.leased

        db.commit()
        db.refresh(lease_request)

        return success_response(
            message=f"Lease request {payload.status.value} successfully.",
            data=LeaseRequestOut.model_validate(lease_request),
            code=200,
        )

    except SQLAlchemyError as db_err:
        db.rollback()
        logger.exception("Database error while updating lease request %s", lease_request_id)
        return error_response(
            message="Failed to update the lease request due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )

@router.get("/{lease_request_id}/agreement")
def get_lease_agreement(
    lease_request_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Everything the agreement page needs, in one call.

    Who can read it: the roof's owner, the seeker who sent the request, or an
    admin. Nobody else — this carries both parties' contact details.

    Only an accepted lease has an agreement. A pending or rejected request
    returns 409 with a message the UI can show as-is.
    """
    try:
        lease = db.query(LeaseRequest).filter(LeaseRequest.id == lease_request_id).first()
        if lease is None:
            return error_response(message="Lease request not found.", code=404)

        roof = db.query(RoofListing).filter(RoofListing.id == lease.roof_id).first()
        if roof is None:
            return error_response(message="The roof for this lease no longer exists.", code=404)

        role = getattr(current_user.role, "value", current_user.role)
        is_owner = roof.phone_number == current_user.phone
        is_seeker = lease.seeker_id is not None and lease.seeker_id == current_user.id
        is_admin = role == "admin"

        if not (is_owner or is_seeker or is_admin):
            return error_response(
                message="You do not have access to this agreement.",
                code=403,
            )

        if lease.status != LeaseStatusEnum.accepted:
            return error_response(
                message="An agreement is created only after the owner accepts the request.",
                code=409,
                error_details={"status": getattr(lease.status, "value", lease.status)},
            )

        seeker_user = None
        if lease.seeker_id is not None:
            seeker_user = db.query(User).filter(User.id == lease.seeker_id).first()

        total = None
        if lease.monthly_rent is not None and lease.lease_months is not None:
            total = lease.monthly_rent * lease.lease_months

        agreement = AgreementOut(
            agreement_no=f"VA-{lease.created_at.year}-{str(lease.id)[:6].upper()}",
            status=getattr(lease.status, "value", lease.status),
            created_at=lease.created_at,
            accepted_on=lease.updated_at,
            lease_id=lease.id,
            roof=AgreementRoof(
                id=roof.id,
                roof_type=roof.roof_type,
                area_sqft=roof.area_sqft,
                latitude=roof.latitude,
                longitude=roof.longitude,
                verification_status=getattr(roof.verification_status, "value", roof.verification_status),
                gee_estimated_area_sqft=roof.gee_estimated_area_sqft,
            ),
            owner=AgreementParty(
                name=roof.owner_name,
                phone=roof.phone_number,
                upi_id=(
                    db.query(User).filter(User.phone == roof.phone_number).first().upi_id
                    if db.query(User).filter(User.phone == roof.phone_number).first()
                    else None
                ),
            ),
            seeker=AgreementParty(
                name=(seeker_user.name if seeker_user else lease.company_name),
                phone=(seeker_user.phone if seeker_user else None),
                email=(seeker_user.email if seeker_user else None),
            ),
            terms=AgreementTerms(
                monthly_rent=lease.monthly_rent,
                lease_months=lease.lease_months,
                start_date=lease.start_date,
                total_payable=total,
            ),
            can_edit=is_owner or is_admin,
        )

        return success_response(message="Agreement fetched.", data=agreement, code=200)

    except SQLAlchemyError as db_err:
        logger.exception("Database error while building agreement for lease %s", lease_request_id)
        return error_response(
            message="Failed to build the agreement due to a database error.",
            code=500,
            error_details={"reason": str(db_err.__class__.__name__)},
        )


# ---------------------------------------------------------------------------
# Rent ledger (Dec 2026)
#
# VyomAcre is not a payment processor and never touches the money. These
# endpoints record what is owed, let the owner tick months off, and hand the
# company a UPI link that pays the owner directly.
# ---------------------------------------------------------------------------

def _lease_parties(lease, db):
    """Returns (roof, is_owner, is_seeker, is_admin) for the current request."""
    return db.query(RoofListing).filter(RoofListing.id == lease.roof_id).first()


def _can_view(lease, roof, current_user, db) -> bool:
    role = getattr(current_user.role, "value", current_user.role)
    if role == "admin":
        return True
    if roof is not None and roof.phone_number == current_user.phone:
        return True
    return lease.seeker_id is not None and lease.seeker_id == current_user.id


def _is_owner(roof, current_user) -> bool:
    return roof is not None and roof.phone_number == current_user.phone


@router.get("/{lease_request_id}/rent")
def get_rent_ledger(
    lease_request_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """The month-by-month rent list for one lease, with a small summary."""
    try:
        lease = db.query(LeaseRequest).filter(LeaseRequest.id == lease_request_id).first()
        if lease is None:
            return error_response(message="Lease request not found.", code=404)

        roof = _lease_parties(lease, db)
        if not _can_view(lease, roof, current_user, db):
            return error_response(message="You do not have access to this lease.", code=403)

        entries = (
            db.query(RentEntry)
            .filter(RentEntry.lease_id == lease_request_id)
            .order_by(RentEntry.period.asc())
            .all()
        )

        paid = sum(e.amount for e in entries if getattr(e.status, "value", e.status) == "paid")
        total = sum(e.amount for e in entries)

        return success_response(
            message=f"{len(entries)} month(s).",
            data={
                "entries": [RentEntryOut.model_validate(e) for e in entries],
                "summary": {"months": len(entries), "total": total, "paid": paid, "due": total - paid},
                "can_edit": _is_owner(roof, current_user),
                "upi_id": (
                    db.query(User).filter(User.phone == roof.phone_number).first().upi_id
                    if roof and db.query(User).filter(User.phone == roof.phone_number).first()
                    else None
                ),
            },
            code=200,
        )

    except SQLAlchemyError:
        logger.exception("Database error while reading rent ledger for %s", lease_request_id)
        return error_response(message="Could not load the rent ledger.", code=500)


@router.post("/{lease_request_id}/rent/schedule")
def create_rent_schedule(
    lease_request_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Builds the month-by-month list from the agreed terms.

    Owner only, and only once — running it twice would double the rent.
    """
    try:
        lease = db.query(LeaseRequest).filter(LeaseRequest.id == lease_request_id).first()
        if lease is None:
            return error_response(message="Lease request not found.", code=404)

        roof = _lease_parties(lease, db)
        if not _is_owner(roof, current_user):
            return error_response(message="Only the owner can create the rent schedule.", code=403)

        if getattr(lease.status, "value", lease.status) != "accepted":
            return error_response(message="Accept the request before creating a rent schedule.", code=409)

        if not lease.monthly_rent or not lease.lease_months:
            return error_response(
                message="Set the monthly rent and duration on the agreement first.", code=422
            )

        existing = db.query(RentEntry).filter(RentEntry.lease_id == lease_request_id).count()
        if existing:
            return error_response(message="A rent schedule already exists for this lease.", code=409)

        start = lease.start_date or datetime.now(timezone.utc).date()
        entries = []
        for i in range(lease.lease_months):
            month = start.month - 1 + i
            year = start.year + month // 12
            period = f"{year}-{month % 12 + 1:02d}"
            entries.append(
                RentEntry(
                    lease_id=lease_request_id,
                    period=period,
                    amount=lease.monthly_rent,
                    status=RentStatusEnum.due,
                )
            )

        db.add_all(entries)
        db.commit()

        return success_response(
            message=f"Created {len(entries)} month(s) of rent.",
            data={"months": len(entries)},
            code=201,
        )

    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error while creating rent schedule for %s", lease_request_id)
        return error_response(message="Could not create the rent schedule.", code=500)


@router.patch("/{lease_request_id}/rent/{entry_id}")
def mark_rent_entry(
    lease_request_id: uuid.UUID,
    entry_id: uuid.UUID,
    payload: RentMarkUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Owner marks a month as paid (or puts it back to due)."""
    try:
        lease = db.query(LeaseRequest).filter(LeaseRequest.id == lease_request_id).first()
        if lease is None:
            return error_response(message="Lease request not found.", code=404)

        roof = _lease_parties(lease, db)
        if not _is_owner(roof, current_user):
            return error_response(message="Only the owner can update the rent ledger.", code=403)

        entry = (
            db.query(RentEntry)
            .filter(RentEntry.id == entry_id, RentEntry.lease_id == lease_request_id)
            .first()
        )
        if entry is None:
            return error_response(message="That month is not on this lease.", code=404)

        new_status = (payload.status or "").strip().lower()
        if new_status not in ("paid", "due"):
            return error_response(message="status must be 'paid' or 'due'.", code=422)

        entry.status = RentStatusEnum(new_status)
        entry.paid_on = datetime.now(timezone.utc).date() if new_status == "paid" else None
        if payload.note is not None:
            entry.note = payload.note
        db.commit()
        db.refresh(entry)

        return success_response(message="Updated.", data=RentEntryOut.model_validate(entry), code=200)

    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error while updating rent entry %s", entry_id)
        return error_response(message="Could not update that month.", code=500)
