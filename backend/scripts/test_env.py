"""A separate test environment on this computer: database insaaf_test, own keys, one account for every role and state.

    python -m scripts.test_env setup     (again: new passwords) writes TEST_ACCOUNTS_AND_ACCESS.md in the project folder
    python -m scripts.test_env serve     the server for it on port 8001
    python -m scripts.test_env remove    deletes the test database and its files

It never takes the database from backend/.env, and it stops if the database is not on this computer. The passwords are random, exist only
here, and the file is on the ignore list of Git."""
import base64
import os
import secrets
import shutil
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
KEYS, DOC, DB = ROOT / "backend" / ".env.test", ROOT / "TEST_ACCOUNTS_AND_ACCESS.md", "insaaf_test"


def environment():
    if not KEYS.exists():
        KEYS.write_text(f"JWT_SECRET={secrets.token_urlsafe(48)}\nDATA_KEY={base64.b64encode(os.urandom(32)).decode()}\n", encoding="ascii")
    os.environ.update(dict(x.split("=", 1) for x in KEYS.read_text(encoding="ascii").split("\n") if "=" in x))
    os.environ.update({"MONGODB_URI": "mongodb://127.0.0.1:27017", "MONGODB_DB": DB, "APP_ENV": "development", "DEV_EXPOSE_CODES": "true", "STORAGE_PROVIDER": "local", "UPLOAD_DIR": "./.test_env_uploads",
                       "OUTBOX_DIR": "./.test_env_outbox", "CORS_ORIGINS": "http://localhost:5175", "SUPER_ADMIN_EMAIL": "", "SUPER_ADMIN_PASSWORD": "", "BREVO_API_KEY": "", "LLM_API_KEY": "", "GOOGLE_CLIENT_ID": "",
                       "QDRANT_URL": "", "COOKIE_SECURE": "false", "PAYMENT_PROVIDER": ""})


WHAT = {"admin@example.com": "Super Admin, all rights", "maryam@example.com": "Administrator with limited rights", "usman@example.com": "Administrator, switched off (login must fail)",
        "ali@example.com": "Citizen with a case, a chat and an appointment", "ayesha.malik@example.com": "Citizen without data", "bilal.ahmed@example.com": "Citizen, suspended (login must fail)",
        "sana@example.com": "Lawyer, approved, family law", "daniyal@example.com": "Lawyer, approved, has a client", "mariam.c@example.com": "Lawyer, waiting for approval", "haris@example.com": "Lawyer, approved",
        "nimra@example.com": "Lawyer, waiting for approval", "rehan@example.com": "Lawyer, approved", "fatima@example.com": "Lawyer, rejected", "imran@example.com": "Lawyer, suspended"}
ADMINS = ("admin@example.com", "maryam@example.com", "usman@example.com")


def setup():
    from app.db import get_db
    from app.security import hash_password
    from scripts import guard, load_laws, seed_dev
    guard.local_only("make test accounts")
    db = get_db()
    assert db.name == DB
    seed_dev.main()
    load_laws.load(db, ROOT / "backend" / "data" / "laws")
    db.legal_sources.update_many({"legalArea": {"$ne": "general"}, "sectionCount": {"$gt": 0}}, {"$set": {"status": "verified"}})      # only here, so the assistant can be tested; the general laws stay unverified
    rows = []
    for email, what in WHAT.items():
        pw = f"{secrets.token_urlsafe(9)}aA7@"
        r = db.users.update_one({"email": email}, {"$set": {"passwordHash": hash_password(pw), "security.failedLoginCount": 0, "security.lockedUntil": None, "status": "suspended" if "suspended (login" in what else "active"},
                                                   "$inc": {"security.tokenVersion": 1}})
        assert r.matched_count, email
        rows.append((email, pw, what))
    DOC.write_text(f"""# Test accounts and access

Made on {date.today():%d %B %Y} by `python -m scripts.test_env setup`. **This file stays on this computer. Do not send it or add it to Git.**

These accounts are invented and exist only in the local test database `{DB}`. They do not work on the live website, and no account or password of a real person is listed here. Run the setup again to get new passwords.

## Start

1. `start-test-env.bat` (opens the server on port 8001 and the website on port 5175)
2. Website: http://localhost:5175/login  |  Administrators: http://localhost:5175/admin/login
3. API pages: http://localhost:8001/api/docs

## Accounts

| Login | Password | Page | What it is for |
|---|---|---|---|
""" + "".join(f"| {e} | `{p}` | {'/admin/login' if e in ADMINS else '/login'} | {w} |\n" for e, p, w in rows) + f"""
Codes for sign-up and password reset are shown on the page here, because no email is sent in this environment.

## Database

`mongodb://127.0.0.1:27017`, database `{DB}`, no password (it accepts connections from this computer only). Look at it with MongoDB Compass.

## Live website

Live accounts are not listed. The owner keeps them. Lost Super Admin login: see `docs/SUPER_ADMIN_GUIDE.md`.

## Remove everything

In the folder `backend`: `.venv\\Scripts\\python -m scripts.test_env remove`
""", encoding="utf-8")
    print(f"{len(rows)} accounts are ready. Logins: {DOC}")


def remove():
    from app.db import client
    from scripts import guard
    guard.local_only("remove the test database")
    client().drop_database(DB)
    for p in (ROOT / "backend" / ".test_env_uploads", ROOT / "backend" / ".test_env_outbox"):
        shutil.rmtree(p, ignore_errors=True)
    DOC.unlink(missing_ok=True)
    print("The test database, its files and the account list are removed.")


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else ""
    if what not in ("setup", "serve", "remove"):
        sys.exit(__doc__)
    os.chdir(ROOT / "backend")
    environment()
    if what == "serve":
        import uvicorn
        uvicorn.run("app.main:app", port=8001)
    else:
        {"setup": setup, "remove": remove}[what]()
