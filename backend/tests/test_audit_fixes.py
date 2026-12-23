"""Regression tests for the 23 Dec 2026 audit: duplicates, stale data, roles, approval rules and account closing."""
import threading
from datetime import datetime, timedelta, timezone

import pytest

from conftest import PW, login, make_admin

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
_n = iter(range(1000, 9999))


def citizen(api, name="Citizen Test", email=None):
    email = email or f"c{next(_n)}@example.com"
    r = api.post("/api/auth/register/citizen", json={"fullName": name, "email": email, "password": PW, "acceptTerms": True})
    assert r.status_code == 201, r.text
    return login(api, email), email


def lawyer(api, db, approve=None, city="Multan"):
    n = next(_n)
    email = f"l{n}@example.com"
    r = api.post("/api/auth/register/lawyer", json={"fullName": f"Adv. Test {n}", "email": email, "phone": f"0312{n}{n}"[:11], "password": PW, "acceptTerms": True,
                                                    "barCouncil": "Punjab Bar Council", "enrolmentNo": f"AU-{n}", "practiceAreas": ["property"],
                                                    "experienceYears": 5, "city": city, "consultationFee": 2500})
    assert r.status_code == 201, r.text
    assert api.post("/api/auth/verify", json={"identifier": email, "code": r.json()["verification"]["devCode"]}).status_code == 200
    h = login(api, email)
    lid = api.get("/api/lawyers/me", headers=h).json()["id"]
    if approve:
        assert api.post(f"/api/admin/lawyers/{lid}/decision", json={"decision": "approved"}, headers=approve).status_code == 200
    return h, lid, email


@pytest.fixture(scope="module")
def boss(api, db):
    make_admin(db, "boss@example.com", "super_admin")
    return login(api, "boss@example.com", admin=True)


def chat(api, c, law, lid, **extra):
    r = api.post("/api/conversations", json={"lawyerId": lid, "problem": "My landlord wants me out in a week.", **extra}, headers=c)
    assert r.status_code == 201, r.text
    assert api.post(f"/api/conversations/{r.json()['id']}/accept", headers=law).status_code == 200
    return r.json()["id"]


def soon(days=3, hour=9):
    return (datetime.now(timezone.utc) + timedelta(days=days)).replace(hour=hour, minute=0, second=0, microsecond=0).isoformat()


# ---------------------------------------------------------------- sign in
def test_admin_login_is_separate(api, boss):
    c, email = citizen(api)
    r = api.post("/api/auth/admin/login", json={"identifier": email, "password": PW})
    assert r.status_code == 403 and "ala_rt" not in r.cookies and "accessToken" not in r.json()
    r = api.post("/api/auth/login", json={"identifier": "boss@example.com", "password": PW})
    assert r.status_code == 403 and "accessToken" not in r.json()
    assert api.post("/api/auth/admin/login", json={"identifier": "boss@example.com", "password": "Wrong@123"}).status_code == 401
    assert api.post("/api/auth/admin/login", json={"identifier": "boss@example.com", "password": PW}).status_code == 200


def test_no_public_admin_registration(api):
    assert api.post("/api/auth/register/admin", json={}).status_code in (404, 405)
    r = api.post("/api/auth/register/citizen", json={"fullName": "Sneaky One", "email": "sneaky@example.com", "password": PW, "acceptTerms": True, "role": "admin"})
    assert r.status_code == 201 and r.json()["user"]["role"] == "citizen"


def test_duplicate_message_names_the_right_field(api):
    citizen(api, email="phone.shop@example.com")
    r = api.post("/api/auth/register/citizen", json={"fullName": "Again", "email": "PHONE.shop@example.com", "password": PW, "acceptTerms": True})
    assert r.status_code == 409 and "email" in r.json()["detail"] and "phone number" not in r.json()["detail"]


def test_simultaneous_registration_creates_one_account(api, db):
    codes = []
    body = {"fullName": "Double Click", "email": "double@example.com", "password": PW, "acceptTerms": True}
    ts = [threading.Thread(target=lambda: codes.append(api.post("/api/auth/register/citizen", json=body).status_code)) for _ in range(4)]
    [x.start() for x in ts]; [x.join() for x in ts]
    assert sorted(codes) == [201, 409, 409, 409] and db.users.count_documents({"email": "double@example.com"}) == 1


def test_logout_ends_the_access_token_too(api):
    _, email = citizen(api)
    api.cookies.clear()
    h = login(api, email)
    assert api.get("/api/auth/me", headers=h).status_code == 200
    assert api.post("/api/auth/logout", headers=h).status_code == 204
    assert api.post("/api/auth/refresh").status_code == 401
    assert api.get("/api/auth/me", headers=h).status_code == 401


# ---------------------------------------------------------------- lawyers and approval
def test_one_application_per_lawyer(api, db):
    h, lid, _ = lawyer(api, db)
    d = api.post("/api/documents", files={"file": ("lic.pdf", PDF, "application/pdf")}, data={"purpose": "verification"}, headers=h).json()
    for _ in range(2):
        r = api.post("/api/lawyers/me/verification", json={"documents": [{"kind": "bar_licence", "documentId": d["id"]}]}, headers=h)
        assert r.status_code == 201
    from bson import ObjectId
    rows = list(db.lawyer_verifications.find({"lawyerId": ObjectId(lid)}))
    assert len(rows) == 1 and len(rows[0]["documents"]) == 1
    assert api.post("/api/lawyers/me/verification", json={"documents": [{"kind": "passport", "documentId": d["id"]}]}, headers=h).status_code == 422


def test_directory_counts_and_hides_closed_accounts(api, db, boss):
    c, _ = citizen(api)
    a = lawyer(api, db, boss, "Quetta"); b = lawyer(api, db, boss, "Quetta")
    r = api.get("/api/lawyers?city=Quetta", headers=c).json()
    assert r["total"] == 2 and len(r["items"]) == 2
    uid = db.users.find_one({"email": b[2]})["_id"]
    assert api.patch(f"/api/admin/users/{uid}/status", json={"status": "suspended"}, headers=boss).status_code == 200
    r = api.get("/api/lawyers?city=Quetta", headers=c).json()
    assert r["total"] == 1 and [x["id"] for x in r["items"]] == [a[1]]
    assert api.post("/api/conversations", json={"lawyerId": b[1], "problem": "My landlord wants me out in a week."}, headers=c).status_code == 404


def test_deleted_lawyer_leaves_admin_list_and_totals(api, db, boss):
    h, lid, _ = lawyer(api, db, boss)
    c, _ = citizen(api)
    cid = chat(api, c, h, lid)
    before = api.get("/api/admin/overview", headers=boss).json()["totals"]["lawyers"]
    assert api.delete(f"/api/admin/lawyers/{lid}", headers=boss).status_code == 204
    rows = api.get("/api/admin/lawyers?limit=100", headers=boss).json()
    assert lid not in [x["id"] for x in rows["items"]] and rows["total"] == len(rows["items"])
    assert api.get("/api/admin/overview", headers=boss).json()["totals"]["lawyers"] == before - 1
    assert api.get(f"/api/conversations/{cid}", headers=c).json()["status"] == "closed"          # the client is not left waiting
    assert api.post(f"/api/admin/lawyers/{lid}/decision", json={"decision": "reinstated", "reason": "x"}, headers=boss).status_code == 409


def test_suspended_lawyer_cannot_keep_working(api, db, boss):
    h, lid, _ = lawyer(api, db, boss)
    c, _ = citizen(api)
    case = api.post("/api/cases", json={"title": "Shop tenancy dispute", "legalArea": "property"}, headers=c).json()["caseNumber"]
    cid = chat(api, c, h, lid, caseId=case)
    assert api.post(f"/api/admin/lawyers/{lid}/decision", json={"decision": "suspended", "reason": "Complaint"}, headers=boss).status_code == 200
    assert api.post(f"/api/conversations/{cid}/messages", json={"body": "hello"}, headers=h).status_code == 403
    assert api.post(f"/api/cases/{case}/status", json={"status": "in_progress"}, headers=h).status_code == 403
    assert api.post("/api/appointments", json={"conversationId": cid, "scheduledAt": soon()}, headers=h).status_code == 403


def test_activating_does_not_skip_verification(api, db, boss):
    api.post("/api/auth/register/lawyer", json={"fullName": "Adv. Skip", "email": "skip@example.com", "phone": "03139990001", "password": PW, "acceptTerms": True,
                                                "barCouncil": "Sindh Bar Council", "enrolmentNo": "SK-01", "practiceAreas": ["family"], "experienceYears": 1, "city": "Karachi"})
    uid = db.users.find_one({"email": "skip@example.com"})["_id"]
    for s in ("suspended", "active"):
        api.patch(f"/api/admin/users/{uid}/status", json={"status": s}, headers=boss)
    assert api.post("/api/auth/login", json={"identifier": "skip@example.com", "password": PW}).status_code == 403


# ---------------------------------------------------------------- citizens, cases, chats
def test_deleted_citizen_closes_open_work(api, db, boss):
    h, lid, _ = lawyer(api, db, boss)
    c, email = citizen(api)
    cid = chat(api, c, h, lid)
    aid = api.post("/api/appointments", json={"conversationId": cid, "scheduledAt": soon()}, headers=c).json()["id"]
    uid = db.users.find_one({"email": email})["_id"]
    assert api.delete(f"/api/admin/users/{uid}", headers=boss).status_code == 204
    assert api.get(f"/api/conversations/{cid}", headers=h).json()["status"] == "closed"
    a = [x for x in api.get("/api/appointments", headers=h).json()["items"] if x["id"] == aid][0]
    assert a["status"] == "cancelled"


def test_first_case_numbers_are_unique_under_load(api, db):
    c, _ = citizen(api)
    got = []
    ts = [threading.Thread(target=lambda i=i: got.append(api.post("/api/cases", json={"title": f"Parallel case {i}", "legalArea": "family"}, headers=c).status_code)) for i in range(6)]
    [x.start() for x in ts]; [x.join() for x in ts]
    assert got == [201] * 6


def test_resending_the_same_case_form_does_not_duplicate(api):
    c, _ = citizen(api)
    body = {"title": "Same form twice", "legalArea": "family", "clientRequestId": "form-12345678"}
    a, b = (api.post("/api/cases", json=body, headers=c) for _ in range(2))
    assert a.json()["caseNumber"] == b.json()["caseNumber"] and api.get("/api/cases", headers=c).json()["total"] == 1


def test_consent_withdrawal_hides_the_case_and_can_be_given_again(api, db, boss):
    h, lid, _ = lawyer(api, db, boss)
    c, _ = citizen(api)
    case = api.post("/api/cases", json={"title": "Consent test case", "legalArea": "property", "facts": "Private facts"}, headers=c).json()["caseNumber"]
    cid = chat(api, c, h, lid, caseId=case)
    assert api.get(f"/api/cases/{case}", headers=h).status_code == 200
    api.post(f"/api/conversations/{cid}/consent/revoke", headers=c)
    assert api.get(f"/api/cases/{case}", headers=h).status_code == 404 and api.get("/api/cases", headers=h).json()["total"] == 0
    assert api.post(f"/api/conversations/{cid}/consent/grant", headers=c).status_code == 200
    assert api.get(f"/api/cases/{case}", headers=h).status_code == 200


def test_admin_does_not_read_private_facts(api, boss):
    c, _ = citizen(api)
    case = api.post("/api/cases", json={"title": "Private facts case", "legalArea": "property", "facts": "Secret family detail"}, headers=c).json()["caseNumber"]
    assert "Secret family detail" not in api.get(f"/api/cases/{case}", headers=boss).text


def test_one_open_payment_per_service(api, db, boss):
    h, lid, _ = lawyer(api, db, boss)
    c, _ = citizen(api)
    cid = chat(api, c, h, lid)
    codes = []
    ts = [threading.Thread(target=lambda: codes.append(api.post("/api/payments", json={"purpose": "consultation", "serviceId": cid, "provider": "jazzcash"}, headers=c).status_code)) for _ in range(4)]
    [x.start() for x in ts]; [x.join() for x in ts]
    assert sorted(codes) == [201, 409, 409, 409]


@pytest.mark.parametrize("path", ["/api/conversations?status=zzz", "/api/appointments?status=zzz", "/api/payments?status=zzz", "/api/ai/sessions?status=zzz"])
def test_unknown_filters_are_refused(api, path):
    c, _ = citizen(api)
    assert api.get(path, headers=c).status_code == 422


# ---------------------------------------------------------------- Super Admin oversight and platform settings
def test_super_admin_sees_all_activity_and_applications(api, db, boss):
    h, lid, email = lawyer(api, db)
    api.post(f"/api/admin/lawyers/{lid}/decision", json={"decision": "rejected", "reason": "Licence number not found"}, headers=boss)
    r = api.get("/api/admin/activity?scope=all&limit=100", headers=boss).json()
    acts = [(x["action"], x.get("targetName")) for x in r["items"]]
    name = db.users.find_one({"email": email})["fullName"]
    assert ("lawyer.register", name) in acts and ("lawyer.rejected", name) in acts
    r = api.get("/api/admin/applications?limit=100", headers=boss).json()
    row = [x for x in r["items"] if x["lawyerId"] == lid]
    assert len(row) == 1 and row[0]["status"] == "rejected" and row[0]["admin"] == "Test Admin"
    c, _ = citizen(api)
    assert api.get("/api/admin/applications", headers=c).status_code == 403


def test_sign_up_switches_are_enforced(api, boss):
    assert api.put("/api/admin/settings", json={"citizenSignup": False}, headers=boss).status_code == 200
    r = api.post("/api/auth/register/citizen", json={"fullName": "Closed", "email": "closed@example.com", "password": PW, "acceptTerms": True})
    assert r.status_code == 403
    assert api.put("/api/admin/settings", json={"citizenSignup": True}, headers=boss).status_code == 200


def test_maintenance_mode_stops_users_but_not_admins(api, boss):
    c, _ = citizen(api)
    api.put("/api/admin/settings", json={"maintenance": True}, headers=boss)
    assert api.get("/api/cases", headers=c).status_code == 503 and api.get("/api/admin/overview", headers=boss).status_code == 200
    api.put("/api/admin/settings", json={"maintenance": False}, headers=boss)
    assert api.get("/api/cases", headers=c).status_code == 200


def test_first_super_admin_from_environment(db):
    from app.services.admin_setup import ensure_initial_admin
    assert ensure_initial_admin(db, "first@example.com", PW, "First Admin") is False       # a Super Admin exists: nothing changes
    db.administrators.update_many({"roleCode": "super_admin"}, {"$set": {"roleCode": "admin"}})
    try:
        with pytest.raises(ValueError):
            ensure_initial_admin(db, "first@example.com", "weak", "First Admin")
        assert ensure_initial_admin(db, "first@example.com", PW, "First Admin") is True
        assert db.users.find_one({"email": "first@example.com"})["passwordHash"].startswith("$2")
    finally:
        db.administrators.update_many({"userId": {"$in": [u["_id"] for u in db.users.find({"email": {"$in": ["boss@example.com", "super@example.com"]}})]}}, {"$set": {"roleCode": "super_admin"}})


# ---------------------------------------------------------------- own account
def test_own_account_preferences_export_and_delete(api, db):
    c, email = citizen(api)
    r = api.patch("/api/users/me", json={"mutedCategories": ["documents"]}, headers=c)
    assert r.status_code == 200 and r.json()["mutedCategories"] == ["documents"]
    x = api.get("/api/users/me/export", headers=c)
    assert x.status_code == 200 and "passwordHash" not in x.text and x.json()["profile"]["email"] == email
    assert api.post("/api/users/me/delete", json={"password": "Wrong@123"}, headers=c).status_code == 400
    assert api.post("/api/users/me/delete", json={"password": PW}, headers=c).status_code == 200
    assert api.get("/api/auth/me", headers=c).status_code == 401
    assert api.post("/api/auth/login", json={"identifier": email, "password": PW}).status_code == 401


def test_paused_lawyer_gets_no_new_requests(api, db, boss):
    h, lid, _ = lawyer(api, db, boss)
    c, _ = citizen(api)
    assert api.patch("/api/lawyers/me", json={"acceptingRequests": False}, headers=h).status_code == 200
    assert api.post("/api/conversations", json={"lawyerId": lid, "problem": "My landlord wants me out in a week."}, headers=c).status_code == 409


def test_health_does_not_describe_the_server(api):
    assert not {"database", "mongodb"} & set(api.get("/api/health").json())


def test_registration_documents_without_signing_in(api, db):
    r = api.post("/api/auth/register/lawyer", json={"fullName": "Adv. Docs", "email": "docs@example.com", "phone": "03139990002", "password": PW, "acceptTerms": True,
                                                    "barCouncil": "KP Bar Council", "enrolmentNo": "KP-77", "practiceAreas": ["family"], "experienceYears": 1, "city": "Peshawar"}).json()
    f = {"file": ("licence.pdf", PDF, "application/pdf")}
    assert api.post("/api/auth/register/lawyer/documents", files=f, data={"uploadToken": "x" * 40, "kind": "bar_licence"}).status_code == 401
    ok = api.post("/api/auth/register/lawyer/documents", files=f, data={"uploadToken": r["uploadToken"], "kind": "bar_licence"})
    assert ok.status_code == 201, ok.text
    lp = db.lawyers.find_one({"enrolmentNo": "KP-77"})
    rows = list(db.lawyer_verifications.find({"lawyerId": lp["_id"]}))
    assert len(rows) == 1 and rows[0]["documents"][0]["kind"] == "bar_licence"


# keep last: everything the tests above wrote must still be free of duplicates and orphans, and the checker must notice bad data
def test_data_check_finds_nothing_and_notices_planted_faults(db):
    from bson import ObjectId
    from scripts.check_data import problems
    assert problems(db) == []
    i = db.notifications.insert_one({"recipientId": ObjectId(), "category": "system", "title": "orphan", "createdAt": datetime.now(timezone.utc)}).inserted_id
    assert len(problems(db)) == 1
    db.notifications.delete_one({"_id": i})
