"""Sign in with Google: the token must be signed by Google, for this site, and accounts are never joined without proof."""
import time

import jwt
import pytest
from conftest import PW, login, make_admin
from cryptography.hazmat.primitives.asymmetric import rsa

from app.config import settings
from app.services import google

KEY, OTHER = (rsa.generate_private_key(public_exponent=65537, key_size=2048) for _ in range(2))
CID = "test-client.apps.googleusercontent.com"


@pytest.fixture(autouse=True)
def keys(monkeypatch):
    class Keys:
        def get_signing_key_from_jwt(self, _):
            return type("K", (), {"key": KEY.public_key()})
    monkeypatch.setattr(google, "_keys", lambda: Keys())
    monkeypatch.setattr(settings, "google_client_id", CID)


def token(email, sub="1001", key=KEY, **over):
    t = int(time.time())
    return jwt.encode({"iss": "https://accounts.google.com", "aud": CID, "sub": sub, "email": email, "email_verified": True, "name": "Sara Khan", "iat": t, "exp": t + 600, **over}, key, algorithm="RS256")


def go(api, cred):
    return api.post("/api/auth/google", json={"credential": cred})


def test_new_person_gets_a_citizen_account_and_comes_back_to_it(api, db):
    r = go(api, token("sara.g@example.com"))
    assert r.status_code == 200 and r.json()["user"]["role"] == "citizen" and r.json()["user"]["hasPassword"] is False
    assert go(api, token("sara.new.address@example.com")).json()["user"]["id"] == r.json()["user"]["id"]      # same Google account, new address
    h = {"Authorization": f"Bearer {go(api, token('sara.g@example.com')).json()['accessToken']}"}
    assert api.post("/api/users/me/delete", json={"password": "anything1!"}, headers=h).status_code == 400
    assert api.post("/api/auth/password/change", json={"newPassword": PW}, headers=h).status_code == 200
    h = login(api, "sara.g@example.com")
    assert api.get("/api/auth/me", headers=h).json()["hasPassword"] is True
    assert api.post("/api/auth/password/change", json={"newPassword": "Other@1234"}, headers=h).status_code == 400      # now the old one is needed


@pytest.mark.parametrize("over", [{"aud": "another-site"}, {"iss": "https://evil.example"}, {"exp": 1}, {"email_verified": False}, {"key": OTHER}])
def test_bad_tokens_are_refused(api, over):
    assert go(api, token("mallory@example.com", sub="6666", **over)).status_code == 401


def test_password_account_is_not_taken_over(api, db):
    api.post("/api/auth/register/citizen", json={"fullName": "Bilal", "email": "bilal.g@example.com", "password": PW, "acceptTerms": True})
    assert go(api, token("bilal.g@example.com", sub="2002")).status_code == 409
    db.users.update_one({"email": "bilal.g@example.com"}, {"$set": {"emailVerifiedAt": db.users.find_one({"email": "bilal.g@example.com"})["createdAt"]}})
    assert go(api, token("bilal.g@example.com", sub="2002")).status_code == 200      # the address was confirmed before, so it is the same person
    assert login(api, "bilal.g@example.com")


def test_administrators_and_suspended_people_stay_out(api, db):
    make_admin(db, "boss.g@example.com")
    assert go(api, token("boss.g@example.com", sub="3003")).status_code == 403
    go(api, token("sus.g@example.com", sub="4004"))
    db.users.update_one({"googleId": "4004"}, {"$set": {"status": "suspended"}})
    assert go(api, token("sus.g@example.com", sub="4004")).status_code == 403


def test_off_without_a_client_id(api, monkeypatch):
    assert api.get("/api/auth/options").json() == {"googleClientId": CID}
    monkeypatch.setattr(settings, "google_client_id", "")
    assert api.get("/api/auth/options").json() == {"googleClientId": None} and go(api, token("x@example.com")).status_code == 503
