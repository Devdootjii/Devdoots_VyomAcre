"""
reset_password.py
Sets a new password for any account, straight from the terminal.

Why this exists: the in-app "forgot password" needs a mail server to send the
link. Until SMTP is configured (or if you are locked out of your own admin
account), this does the same job locally — no email involved.

Usage
-----
    cd backend

    # local database (whatever DATABASE_URL is in .env)
    python reset_password.py someone@example.com newpassword123

    # the live Neon database — point DATABASE_URL at it for this one command
    set DATABASE_URL=postgresql://...neon.tech/neondb?sslmode=require
    python reset_password.py someone@example.com newpassword123

The account is looked up by email or by phone number. Nothing else changes:
the password hash is replaced and any pending reset token is cleared.
"""

import sys

from sqlalchemy import or_

from auth_models import User
from auth_utils import hash_password
from database import SessionLocal


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2

    identifier, new_password = sys.argv[1].strip(), sys.argv[2]

    if len(new_password) < 6:
        print("Password must be at least 6 characters.")
        return 2

    db = SessionLocal()
    try:
        user = (
            db.query(User)
            .filter(or_(User.email == identifier.lower(), User.phone == identifier))
            .first()
        )

        if user is None:
            print(f"No account found for {identifier!r} (tried email and phone).")
            return 1

        user.password_hash = hash_password(new_password)
        user.reset_token_hash = None
        user.reset_expires_at = None
        db.commit()

        print(f"Password updated for {user.name} <{user.email}> (role: {user.role}).")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
