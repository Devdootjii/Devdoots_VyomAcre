"""
migrate_add_agreement_fields.py
Adds the three agreement columns to an existing lease_requests table.

Why this script exists:
    Base.metadata.create_all() only creates tables that do not exist yet. It
    never adds columns to a table that is already there, so the live database
    (Neon/Render Postgres) and any local SQLite file will not get
    monthly_rent / lease_months / start_date on their own. Without this,
    the first PATCH that stores terms fails with "column does not exist".

Idempotent: safe to run any number of times, on Postgres or SQLite. It checks
what is already there and only adds what is missing.

Usage:
    cd backend
    python migrate_add_agreement_fields.py
"""

import logging

from sqlalchemy import inspect, text

from database import engine

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("vyomacre.migrate.agreement")

TABLE = "lease_requests"

# (column name, DDL type) — both Postgres and SQLite accept these.
COLUMNS = [
    ("monthly_rent", "INTEGER"),
    ("lease_months", "INTEGER"),
    ("start_date", "DATE"),
]


def main() -> None:
    with engine.begin() as conn:
        existing = {col["name"] for col in inspect(conn).get_columns(TABLE)}

        added, skipped = [], []
        for name, sql_type in COLUMNS:
            if name in existing:
                skipped.append(name)
                continue
            conn.execute(text(f"ALTER TABLE {TABLE} ADD COLUMN {name} {sql_type}"))
            added.append(name)

    logger.info("table      : %s", TABLE)
    logger.info("added      : %s", ", ".join(added) if added else "(nothing)")
    logger.info("already had: %s", ", ".join(skipped) if skipped else "(nothing)")


if __name__ == "__main__":
    main()
