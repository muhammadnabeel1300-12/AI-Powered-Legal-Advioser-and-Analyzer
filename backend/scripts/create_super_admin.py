"""Create the first Super Admin account (needed on a clean database, since seed_dev is not used there).

    python -m scripts.create_super_admin --email you@domain.pk --name "Full Name"            # asks for the password
    python -m scripts.create_super_admin --email you@domain.pk --name "Full Name" --generate # prints a random password once

Does nothing if the e-mail already exists. Further admins are added from the Admin Management page.
"""
import argparse
import getpass
import secrets
import string
import sys

from app.db import get_db
from app.schema import ensure_schema, seed_rbac
from app.security import hash_password, password_problem
from app.utils import now


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--email", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--generate", action="store_true", help="generate a strong password and print it")
    a = ap.parse_args()
    email = a.email.strip().lower()
    db = get_db()
    ensure_schema(db)
    seed_rbac(db, now())
    if db.users.find_one({"email": email}):
        sys.exit(f"{email} already has an account. Nothing changed.")
    if a.generate:
        abc = string.ascii_letters + string.digits
        pw = "".join(secrets.choice(abc) for _ in range(12)) + "@" + secrets.choice(string.digits) + secrets.choice(string.ascii_uppercase)
    else:
        pw = getpass.getpass("Password: ")
        if pw != getpass.getpass("Repeat password: "):
            sys.exit("Passwords do not match.")
    problem = password_problem(pw)
    if problem:
        sys.exit(problem)
    t = now()
    uid = db.users.insert_one({
        "email": email, "phone": None, "passwordHash": hash_password(pw), "role": "admin", "status": "active", "fullName": a.name.strip(),
        "city": None, "preferredLanguage": "en", "emailVerifiedAt": t, "phoneVerifiedAt": None,
        "security": {"failedLoginCount": 0, "lockedUntil": None, "lastLoginAt": None, "passwordChangedAt": t, "tokenVersion": 0},
        "deletedAt": None, "createdAt": t, "updatedAt": t}).inserted_id
    db.administrators.insert_one({"userId": uid, "roleCode": "super_admin", "permissions": [], "status": "active", "createdBy": None,
                                  "createdAt": t, "updatedAt": t})
    print(f"Super Admin created: {email}")
    if a.generate:
        print(f"Password (shown once, change it after signing in): {pw}")


if __name__ == "__main__":
    main()
