"""
main.py
FastAPI entry point for the VyomAcre backend.
"""

import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

import ratelimit
from config import settings
from database import Base, engine
from schema_guard import ensure_schema
from routes import admin_api, ai_api, auth_api, lease_api, roof_api, zone_api
from utils.response_helper import error_response, success_response

logging.basicConfig(level=logging.INFO if not settings.DEBUG else logging.DEBUG)
logger = logging.getLogger("vyomacre")

# A forgeable token is the worst failure this app can have: anyone could act
# as an admin and delete the whole database. The default secret is in the
# repository, so in production it must never be used.
_DEV_SECRET = "vyomacre-dev-secret-change-in-production"
if settings.APP_ENV == "production" and settings.JWT_SECRET == _DEV_SECRET:
    raise RuntimeError(
        "JWT_SECRET is still the public development default. Set a long random "
        "value in the environment (Render -> Environment) before running in production."
    )
if settings.JWT_SECRET == _DEV_SECRET:
    logger.warning(
        "JWT_SECRET is the development default — fine locally, never in production."
    )

app = FastAPI(
    title=settings.APP_NAME,
    description="Rooftop mapping and leasing platform — backend API.",
    version="1.0.0",
    debug=settings.DEBUG,
)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    """
    Throttles the endpoints that cost something — password guesses, signups,
    AI calls. See ratelimit.py for the rules and for the single-instance
    caveat.
    """
    ip = ratelimit.client_ip(request.headers, request.client.host if request.client else "unknown")
    allowed, retry_after = ratelimit.check(request.url.path, ip)

    if not allowed:
        logger.warning("rate limit hit: %s from %s", request.url.path, ip)
        return JSONResponse(
            status_code=429,
            content={
                "status": "error",
                "code": 429,
                "message": "Too many attempts. Please wait a minute and try again.",
                "error_details": {"retry_after_seconds": retry_after},
            },
            headers={"Retry-After": str(retry_after)},
        )

    return await call_next(request)

# ---------------------------------------------------------------------------
# CORS
# ---------------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------
app.include_router(roof_api.router)
app.include_router(zone_api.router)
app.include_router(lease_api.router)
app.include_router(ai_api.router)
app.include_router(auth_api.router)
app.include_router(admin_api.router)


# ---------------------------------------------------------------------------
# Global exception handlers — guarantee the standardized envelope
# even for errors raised outside individual route try/except blocks.
# ---------------------------------------------------------------------------

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return error_response(
        message="Request validation failed.",
        code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        error_details=exc.errors(),
    )


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    return error_response(
        message=str(exc.detail),
        code=exc.status_code,
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled exception")
    return error_response(
        message="Internal server error.",
        code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        error_details={"reason": str(exc)},
    )


# ---------------------------------------------------------------------------
# Startup
# ---------------------------------------------------------------------------

@app.on_event("startup")
def on_startup():
    # T4 fix (Divyansh's Phase 1 tasks): this USED to only run when
    # APP_ENV == "development" — meaning if Render's APP_ENV is set to
    # "production" (the normal thing to do), the Postgres tables would
    # NEVER get created, and every request would fail with "relation does
    # not exist". create_all() only creates tables that don't already
    # exist and never touches/drops existing ones, so it's safe to run on
    # every startup regardless of environment — this is exactly what the
    # T4 spec asks for. A real migration tool (Alembic) is still the
    # better long-term answer once the schema needs to evolve without a
    # full redeploy wipe, but that's out of scope for the hackathon.
    Base.metadata.create_all(bind=engine)

    # create_all() above only creates missing TABLES. Columns added to an
    # existing table are handled here, so a deploy can never run against a
    # database that is one column behind (see schema_guard.py for why this
    # matters). Idempotent and never fatal.
    added = ensure_schema()
    if added:
        logger.info("Startup schema guard added: %s", ", ".join(added))


@app.get("/", tags=["Health"])
def health_check():
    return success_response(message="VyomAcre backend is up and running.", data={"env": settings.APP_ENV})


@app.get("/api/health", tags=["Health"])
def api_health_check():
    """
    Same as GET / — added because T4's own test instructions reference
    `/api/health` specifically (Render deploy -> hit /api/health -> insert
    data -> redeploy -> confirm data survived).
    """
    return success_response(message="VyomAcre backend is up and running.", data={"env": settings.APP_ENV})