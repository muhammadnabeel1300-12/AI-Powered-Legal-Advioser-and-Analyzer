"""Puts one Super Admin into the database, with the login from the environment (backend/.env or the host's settings):

    SUPER_ADMIN_EMAIL=admin@yourdomain.com
    SUPER_ADMIN_PASSWORD=...            left empty: the script asks for it and shows nothing while you type
    SUPER_ADMIN_NAME=Super Admin

    python -m scripts.seed_super_admin

The password is stored as a bcrypt hash. Run it as often as you like: an account that exists is never changed or made twice.
After the first login the portal asks for a new password. Then delete SUPER_ADMIN_PASSWORD from the settings."""
import getpass
import sys

from app.config import settings
from app.db import get_db
from app.schema import ensure_schema, seed_rbac
from app.services.admin_setup import seed_super_admin
from app.utils import now


def main() -> None:
    email = settings.initial_admin_email or input("Super Admin email: ")
    db = get_db()
    print(f"Database: {db.name} on {settings.mongodb_host}")
    ensure_schema(db)
    seed_rbac(db, now())
    password = settings.initial_admin_password
    if not password and not db.users.find_one({"email": email.strip().lower()}):
        password = getpass.getpass("Password: ")
        if password != getpass.getpass("Repeat the password: "):
            sys.exit("The passwords do not match. Nothing changed.")
    try:
        result = seed_super_admin(db, email, password, settings.initial_admin_name)
    except ValueError as e:
        sys.exit(f"{e} Nothing changed.")
    print("Super Admin created. Log in at /admin/login." if result == "created" else "This Super Admin already exists. Nothing changed.")


if __name__ == "__main__":
    main()
