"""Tests run against a separate database (pakistan_legal_advisor_test) that is created and dropped by the tests.
The development database is never touched."""
import base64
import os
import secrets

os.environ["APP_ENV"] = "test"
TEST_DB = "pakistan_legal_advisor_test" + os.environ.get("TEST_DB_SUFFIX", "")      # a suffix lets test files run side by side
os.environ["MONGODB_DB"] = TEST_DB
os.environ["MONGODB_URI"] = os.environ.get("TEST_MONGODB_URI", "mongodb://127.0.0.1:27017")      # never the online database in .env
os.environ["DEV_EXPOSE_CODES"] = "true"
os.environ["STORAGE_PROVIDER"] = "local"
os.environ["UPLOAD_DIR"] = "./.test_uploads"
os.environ["INITIAL_ADMIN_EMAIL"] = os.environ["SUPER_ADMIN_EMAIL"] = os.environ["SUPER_ADMIN_PASSWORD"] = ""
os.environ["DATA_KEY"] = base64.b64encode(os.urandom(32)).decode()
os.environ.setdefault("JWT_SECRET", secrets.token_urlsafe(48))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db import client, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.schema import ensure_schema, seed_rbac  # noqa: E402
from app.security import hash_password  # noqa: E402
from app.utils import now  # noqa: E402

PW = "Test@1234"


@pytest.fixture(scope="session")
def db():
    assert get_db().name == TEST_DB, "tests must never run on the development database"
    client().drop_database(TEST_DB)
    d = get_db()
    ensure_schema(d)
    seed_rbac(d, now())
    yield d
    client().drop_database(TEST_DB)


@pytest.fixture(scope="session")
def api(db):
    with TestClient(app) as c:
        yield c


def make_admin(db, email, role="admin", perms=None, status="active"):
    t = now()
    uid = db.users.insert_one({"email": email, "phone": None, "passwordHash": hash_password(PW), "role": "admin", "status": "active",
                               "fullName": "Test Admin", "city": None, "preferredLanguage": "en", "emailVerifiedAt": t, "phoneVerifiedAt": None,
                               "security": {"failedLoginCount": 0, "lockedUntil": None, "lastLoginAt": None, "passwordChangedAt": t, "tokenVersion": 0},
                               "deletedAt": None, "createdAt": t, "updatedAt": t}).inserted_id
    db.administrators.insert_one({"userId": uid, "roleCode": role, "permissions": perms or [], "status": status, "createdBy": None, "createdAt": t, "updatedAt": t})
    return uid


def login(api, ident, pw=PW, admin=False):
    r = api.post("/api/auth/admin/login" if admin else "/api/auth/login", json={"identifier": ident, "password": pw})
    if r.status_code == 404 and admin:
        r = api.post("/api/auth/login", json={"identifier": ident, "password": pw})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['accessToken']}"}
