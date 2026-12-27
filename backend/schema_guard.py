"""
schema_guard.py
Keeps the live database in step with the models, on every startup.

Why this exists
---------------
`Base.metadata.create_all()` creates tables that are missing, but it never
adds a column to a table that already exists. So every new column is a
manual migration, and if that migration is run against the wrong database
(local SQLite instead of the Neon instance Render actually uses), the
deployed app starts querying a column that isn't there and the whole
feature returns 500 — which is exactly what happened with the agreement
columns in December 2026.

This module closes that gap: it checks for each known late-added column and
adds it if it's missing. It runs once at startup, it is idempotent, and it
works on both Postgres and SQLite.

What it is not
--------------
Not a replacement for Alembic. It only ADDS nullable columns — it never
drops, renames, retypes or backfills anything. When the schema starts
changing in ways that need data migration, switch to a real migration tool.

Adding a new column later
-------------------------
1. add it to the model,
2. add one line to ADDED_COLUMNS below,
3. deploy. Nothing else — no manual step, no "did you run the migration".
"""

import logging

from sqlalchemy import inspect, text

from database import engine

logger = logging.getLogger("vyomacre.schema")

# (table, column, SQL type) — every column added after its table already
# existed in production. Order does not matter; each is checked on its own.
ADDED_COLUMNS = [
    # Identity & privacy fix (Sep 2026)
    ("lease_requests", "seeker_id", "UUID"),
    # Agreement terms (Dec 2026)
    ("lease_requests", "monthly_rent", "INTEGER"),
    ("lease_requests", "lease_months", "INTEGER"),
    ("lease_requests", "start_date", "DATE"),
    # Password reset (Dec 2026)
    ("users", "reset_token_hash", "VARCHAR(64)"),
    ("users", "reset_expires_at", "TIMESTAMP WITH TIME ZONE"),
    # Rent collection (Dec 2026)
    ("users", "upi_id", "VARCHAR(100)"),
    # Manual verification (Dec 2026)
    ("roof_listings", "measured_area_sqft", "DOUBLE PRECISION"),
    ("roof_listings", "verified_by", "VARCHAR(255)"),
    # DPDP Act consent (Dec 2026)
    ("users", "consent_at", "TIMESTAMP WITH TIME ZONE"),
    ("users", "consent_version", "VARCHAR(20)"),
]


def ensure_schema() -> list[str]:
    """
    Adds any missing column from ADDED_COLUMNS.

    Returns the list of columns it added ("table.column"), so the caller can
    log it. Never raises: a failure here must not stop the app from booting,
    because a half-migrated database should still serve the endpoints that
    don't touch the missing column.
    """
    added: list[str] = []

    for table, column, sql_type in ADDED_COLUMNS:
        try:
            with engine.begin() as conn:
                try:
                    existing = {c["name"] for c in inspect(conn).get_columns(table)}
                except Exception:
                    # Table itself doesn't exist yet — create_all() handles that.
                    continue

                if column in existing:
                    continue

                conn.execute(
                    text(f"ALTER TABLE {table} ADD COLUMN {column} {sql_type}")
                )
                added.append(f"{table}.{column}")
                logger.info("schema: added %s.%s", table, column)
        except Exception:
            logger.exception("schema: could not add %s.%s (continuing)", table, column)

    if added:
        logger.info("schema: %d column(s) added at startup", len(added))
    return added
