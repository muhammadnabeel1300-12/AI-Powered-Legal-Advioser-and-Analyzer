"""Complaints from citizens and lawyers, the document overview, and the System page."""
import pytest
from conftest import PW, login, make_admin

from app.main import app
from app.schema import V

TEXT = {"kind": "technical", "subject": "The page is blank", "body": "When I open My Documents nothing is shown."}


@pytest.fixture(scope="module")
def who(api, db):
    for n in ("comp.one", "comp.two"):
        api.post("/api/auth/register/citizen", json={"fullName": n.title(), "email": f"{n}@example.com", "password": PW, "acceptTerms": True})
    make_admin(db, "comp.super@example.com", role="super_admin")
    make_admin(db, "comp.view@example.com", perms=["complaints.view"])
    make_admin(db, "comp.none@example.com", perms=["users.view"])
    return {k: login(api, f"comp.{k}@example.com", admin=k in ("super", "view", "none")) for k in ("one", "two", "super", "view", "none")}


def test_a_complaint_from_start_to_end(api, db, who):
    c = api.post("/api/complaints", headers=who["one"], json=TEXT).json()
    assert c["number"].startswith("CP-") and c["status"] == "open"
    assert db.notifications.count_documents({"title": f"New complaint {c['number']}"}) == 2                        # the Super Admin and the one with the permission
    assert api.get("/api/complaints", headers=who["two"]).json()["total"] == 0
    assert api.post(f"/api/complaints/{c['id']}/replies", headers=who["two"], json={"text": "not mine"}).status_code == 404
    row = api.get("/api/admin/complaints?status=open", headers=who["view"]).json()
    assert row["items"][0]["userName"] == "Comp.One" and row["counts"] == {"open": 1}
    p = f"/api/admin/complaints/{c['id']}"
    assert api.patch(p, headers=who["view"], json={"status": "closed"}).status_code == 403
    assert api.patch(p, headers=who["super"], json={}).status_code == 422 and api.patch(p, headers=who["super"], json={"status": "lost"}).status_code == 422
    assert api.patch(p, headers=who["super"], json={"reply": "We are looking into it."}).json()["status"] == "in_progress"
    assert api.patch(p, headers=who["super"], json={"status": "resolved"}).json()["closedAt"]
    mine = api.get("/api/complaints", headers=who["one"]).json()["items"][0]
    assert mine["replies"][0]["from"] == "admin" and "handledBy" not in mine and "byId" not in str(mine) and "Test Admin" not in str(mine)
    assert db.notifications.count_documents({"title": f"Your complaint {c['number']} was updated"}) == 2
    assert api.post(f"/api/complaints/{c['id']}/replies", headers=who["one"], json={"text": "It is still blank"}).json()["status"] == "in_progress"      # opens again
    api.patch(p, headers=who["super"], json={"status": "closed"})
    assert api.post(f"/api/complaints/{c['id']}/replies", headers=who["one"], json={"text": "one more thing"}).status_code == 409


@pytest.mark.parametrize("change", [{"kind": "nonsense"}, {"subject": "    a    "}, {"body": "short"}, {"body": "x" * 3001}, {"lawyerId": "64b7f0f0f0f0f0f0f0f0f0f0"}])
def test_bad_complaints(api, who, change):
    assert api.post("/api/complaints", headers=who["one"], json={**TEXT, **change}).status_code == 422


def test_access(api, who):
    assert api.post("/api/complaints", json=TEXT).status_code == 401 and api.post("/api/complaints", headers=who["super"], json=TEXT).status_code == 403
    for path in ("complaints", "documents", "system", "system/check"):
        assert api.get(f"/api/admin/{path}").status_code == 401 and api.get(f"/api/admin/{path}", headers=who["one"]).status_code == 403 and api.get(f"/api/admin/{path}", headers=who["none"]).status_code == 403, path
    assert api.get("/api/admin/system", headers=who["view"]).status_code == 403


def test_five_complaints_a_day(api, who):
    got = [api.post("/api/complaints", headers=who["two"], json=TEXT).status_code for _ in range(6)]
    assert got == [201] * 5 + [429]


def test_document_overview_hides_names(api, who):
    api.post("/api/documents", headers=who["one"], files={"file": ("my-divorce-secret.txt", b"plain words about nothing")})
    r = api.get("/api/admin/documents", headers=who["super"])
    d = r.json()
    assert d["totals"]["files"] == d["total"] == 1 and d["items"][0]["ownerRole"] == "citizen" and d["items"][0]["encrypted"]
    assert "secret" not in r.text and "ownerId" not in r.text and "storage" not in r.text


def test_system_page(api, db, who):
    r = api.get("/api/admin/system", headers=who["super"])
    d = r.json()
    assert set(V) <= {c["name"] for c in d["collections"]} and d["missingCollections"] == [] and d["files"]["encryptionOn"] and d["pingMs"] < 1000
    assert "mongodb://" not in r.text and "key" not in d["files"]
    assert api.get("/api/admin/system/check", headers=who["super"]).json()["total"] == 0


def test_a_crash_is_recorded_without_personal_data(api, db, who):
    @app.get("/api/crash-test/{name}")
    def crash(name: str):
        raise RuntimeError(f"secret {name}")
    r = api.get("/api/crash-test/Ahmed")
    assert r.status_code == 500 and r.json() == {"detail": "Something went wrong. Please try again."} and r.headers["X-Frame-Options"] == "DENY"
    e = db.server_errors.find_one({"requestId": r.headers["X-Request-Id"]})
    assert e["path"] == "/api/crash-test/{name}" and e["error"] == "RuntimeError" and "Ahmed" not in str(e)
    assert api.get("/api/admin/system", headers=who["super"]).json()["errorsToday"] == 1
