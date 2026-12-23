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
