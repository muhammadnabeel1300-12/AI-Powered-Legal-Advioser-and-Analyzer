"""What changes on a cloud host: files inside MongoDB, the visitor's address behind proxies, no secrets in the log."""
import pytest
from starlette.requests import Request

from app.config import Settings, settings
from app.security import client_ip

PDF = b"%PDF-1.4\n" + b"hosting test " * 50000      # larger than one GridFS chunk
PW = "Test@1234"


def signed_in(api, email):
    r = api.post("/api/auth/register/citizen", json={"fullName": "Hosting Test", "email": email, "password": PW, "acceptTerms": True})
    assert r.status_code == 201, r.text
    r = api.post("/api/auth/login", json={"identifier": email, "password": PW})
    return {"Authorization": f"Bearer {r.json()['accessToken']}"}


def test_gridfs_upload_download_delete(api, db, monkeypatch):
    monkeypatch.setattr(settings, "storage_provider", "gridfs")
    h, other = signed_in(api, "gridfs.one@example.com"), signed_in(api, "gridfs.two@example.com")
    r = api.post("/api/documents", headers=h, files={"file": ("Sale Deed é.pdf", PDF, "application/pdf")})
    assert r.status_code == 201, r.text
    did = r.json()["id"]
    assert db["uploads.files"].count_documents({}) == 1
    monkeypatch.setattr(settings, "storage_provider", "local")      # old files stay readable after the setting changes
    d = api.get(f"/api/documents/{did}/download", headers=h)
    assert d.status_code == 200 and d.content == PDF and "Sale%20Deed" in d.headers["content-disposition"]
    assert api.get(f"/api/documents/{did}/download", headers=other).status_code == 404
    assert api.delete(f"/api/documents/{did}", headers=h).status_code == 204
    assert db["uploads.files"].count_documents({}) == 0 and db["uploads.chunks"].count_documents({}) == 0


def req(xff=None):
    return Request({"type": "http", "client": ("10.0.0.9", 1), "headers": [(b"x-forwarded-for", xff.encode())] if xff else []})


@pytest.mark.parametrize("hops,xff,expected", [
    (0, "1.1.1.1", "10.0.0.9"), (1, "6.6.6.6, 1.1.1.1", "1.1.1.1"), (2, "6.6.6.6, 1.1.1.1, 2.2.2.2", "1.1.1.1"), (2, None, "10.0.0.9")])
def test_client_ip(monkeypatch, hops, xff, expected):
    monkeypatch.setattr(settings, "trusted_proxy_hops", hops)
    assert client_ip(req(xff)) == expected


def test_logged_host_has_no_password():
    s = Settings(jwt_secret="x" * 40, mongodb_uri="mongodb+srv://app:s3cret@insaaf.abc.mongodb.net/?retryWrites=true")
    assert s.mongodb_host == "insaaf.abc.mongodb.net"


def test_live_site_without_email_service(api, db, monkeypatch):
    """No way to send a code: the lawyer is not stuck behind one, stays hidden until approved, and reset says so."""
    from app.config import settings
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "brevo_api_key", "")
    body = {"fullName": "Adv. No Mail", "email": "nomail@example.com", "phone": "03111111777", "password": "Test@1234", "acceptTerms": True,
            "barCouncil": "Punjab Bar Council", "enrolmentNo": "PB-2020-0777", "practiceAreas": ["property"], "experienceYears": 5, "city": "Lahore"}
    r = api.post("/api/auth/register/lawyer", json=body)
    assert r.status_code == 201 and r.json()["verification"] == {"required": False, "sentTo": None}
    r = api.post("/api/auth/login", json={"identifier": body["email"], "password": body["password"]})
    assert r.status_code == 200 and r.json()["user"]["lawyer"]["verificationStatus"] == "pending"
    assert db.users.find_one({"email": body["email"]})["phoneVerifiedAt"] is None
    assert "Adv. No Mail" not in api.get("/api/lawyers", headers={"Authorization": f"Bearer {r.json()['accessToken']}"}).text
    assert api.post("/api/auth/password/forgot", json={"identifier": body["email"]}).status_code == 503


def test_codes_are_emailed_when_configured(monkeypatch):
    import httpx
    from app.config import settings
    from app.services import auth_service
    sent = []
    monkeypatch.setattr(settings, "brevo_api_key", "k")
    monkeypatch.setattr(settings, "email_from", "no-reply@example.com")
    monkeypatch.setattr(httpx, "post", lambda url, **kw: sent.append((url, kw)) or httpx.Response(201, request=httpx.Request("POST", url)))
    assert settings.can_deliver_codes
    auth_service._email("a@example.com", "reset_password", "123456")
    assert sent[0][0].startswith("https://api.brevo.com/") and sent[0][1]["json"]["to"] == [{"email": "a@example.com"}] and "123456" in sent[0][1]["json"]["textContent"]
