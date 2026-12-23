"""Legal knowledge base register, private case notes and the admin's listing correction."""
from conftest import PW, login, make_admin
from test_audit_fixes import boss, chat, citizen, lawyer  # noqa: F401  (boss is a fixture)

SRC = {"title": "Test Family Ordinance", "type": "Ordinance", "year": 1961, "legalArea": "family", "officialUrl": "https://pakistancode.gov.pk/test"}


def test_only_verified_sources_reach_citizens(api, boss):
    c, _ = citizen(api)
    r = api.post("/api/admin/kb/sources", json=SRC, headers=boss)
    assert r.status_code == 201 and r.json()["status"] == "awaiting_review", r.text
    sid = r.json()["id"]
    assert api.post("/api/admin/kb/sources", json=SRC, headers=boss).status_code == 409
    assert sid not in [x["id"] for x in api.get("/api/laws", headers=c).json()["items"]]
    assert api.post(f"/api/admin/kb/sources/{sid}/status", json={"status": "verified"}, headers=boss).status_code == 200
    item = next(x for x in api.get("/api/laws?area=family", headers=c).json()["items"] if x["id"] == sid)
    assert "addedBy" not in item and "verifiedBy" not in item
    assert api.post(f"/api/admin/kb/sources/{sid}/status", json={"status": "retired"}, headers=boss).status_code == 200
    assert api.post(f"/api/admin/kb/sources/{sid}/status", json={"status": "retired"}, headers=boss).status_code == 409
    assert sid not in [x["id"] for x in api.get("/api/laws", headers=c).json()["items"]]


def test_kb_needs_the_permission(api, db, boss):
    c, _ = citizen(api)
    assert api.get("/api/admin/kb/sources", headers=c).status_code == 403
    assert api.get("/api/laws").status_code == 401
    make_admin(db, "kbviewer@example.com", "admin", ["kb.view"])
    v = login(api, "kbviewer@example.com", admin=True)
    assert api.get("/api/admin/kb/sources", headers=v).status_code == 200
    assert api.post("/api/admin/kb/sources", json={**SRC, "title": "Another law"}, headers=v).status_code == 403
    sid = api.post("/api/admin/kb/sources", json={**SRC, "title": "Viewer cannot verify"}, headers=boss).json()["id"]
    assert api.post(f"/api/admin/kb/sources/{sid}/status", json={"status": "verified"}, headers=v).status_code == 403
    assert api.post("/api/admin/kb/sources", json={**SRC, "title": "Bad link", "officialUrl": "javascript:alert(1)"}, headers=boss).status_code == 422


def test_notes_are_private_to_the_lawyer(api, db, boss):
    c, _ = citizen(api)
    law, lid, _ = lawyer(api, db, approve=boss)
    other, _, _ = lawyer(api, db, approve=boss)
    case = api.post("/api/cases", json={"title": "Rent dispute", "legalArea": "property"}, headers=c).json()["caseNumber"]
    chat(api, c, law, lid, caseId=case)
    assert api.post(f"/api/cases/{case}/notes", json={"body": "SECRET note"}, headers=law).status_code == 201
    assert [n["body"] for n in api.get(f"/api/cases/{case}/notes", headers=law).json()["items"]] == ["SECRET note"]
    assert api.get(f"/api/cases/{case}/notes", headers=c).status_code == 403
    assert api.get(f"/api/cases/{case}/notes", headers=other).status_code == 404
    assert "SECRET" not in api.get(f"/api/cases/{case}", headers=c).text + api.get("/api/users/me/export", headers=c).text
    assert api.post(f"/api/cases/{case}/notes", json={"body": "   "}, headers=law).status_code == 422


def test_admin_corrects_a_listing(api, db, boss):
    c, _ = citizen(api)
    _, lid, _ = lawyer(api, db, approve=boss)
    assert api.patch(f"/api/admin/lawyers/{lid}", json={"city": "Lahore"}, headers=c).status_code == 403
    assert api.patch(f"/api/admin/lawyers/{lid}", json={"city": "Lahore", "consultationFee": 3000, "languages": ["Urdu"]}, headers=boss).status_code == 200
    p = api.get(f"/api/lawyers/{lid}", headers=c).json()
    assert (p["city"], p["consultationFee"]["amount"], p["languages"]) == ("Lahore", 3000, ["Urdu"])
