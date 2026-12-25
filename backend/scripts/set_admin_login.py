"""Sets a new password, and if wanted a new email, for an administrator who cannot log in. Run it on the server's own computer.

    python -m scripts.set_admin_login --email admin@example.com                               # asks for the new password
    python -m scripts.set_admin_login --email old@example.com --new-email new@example.com     # changes the email too

The password is typed here and only its hash is stored. Every open session of the account ends."""
import argparse
import getpass
import re
import sys

from app.config import settings
from app.db import get_db
from app.security import hash_password, password_problem
from app.services import auth_service as A
from app.services.activity import audit
from app.utils import now


def set_login(db, email: str, password: str, new_email: str | None = None) -> str:
    user = db.users.find_one({"email": email.strip().lower(), "role": "admin", "deletedAt": None})
    if not user:
        raise ValueError("There is no administrator with this email.")
    problem = password_problem(password)
    if problem:
        raise ValueError(problem)
    to = (new_email or user["email"]).strip().lower()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]{2,}", to):
        raise ValueError("Enter the new email in the format name@example.com.")
    if to != user["email"] and db.users.find_one({"email": to}):
        raise ValueError("The new email is used by another account.")
    t = now()
    upd = {"email": to, "passwordHash": hash_password(password), "passwordSet": True, "security.passwordChangedAt": t, "security.failedLoginCount": 0, "security.lockedUntil": None, "updatedAt": t}
    db.users.update_one({"_id": user["_id"]}, {"$set": upd | ({"emailVerifiedAt": None} if to != user["email"] else {})})
    db.auth_tokens.update_many({"userId": user["_id"], "usedAt": None, "revokedAt": None}, {"$set": {"revokedAt": t}})
    A.revoke_all(db, user["_id"])
    audit(db, user, "auth.login_set_on_server", "auth", "user", user["_id"], {"from": user["email"], "to": to})
    return to


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--email", required=True)
    ap.add_argument("--new-email")
    a = ap.parse_args()
    print(f"Database: {settings.mongodb_db}. The password stays invisible while you type it.")
    pw = getpass.getpass("New password: ")
    if pw != getpass.getpass("Repeat the password: "):
        sys.exit("The passwords do not match. Nothing changed.")
    try:
        print("Done. Log in with", set_login(get_db(), a.email, pw, a.new_email))
    except ValueError as e:
        sys.exit(f"{e} Nothing changed.")
