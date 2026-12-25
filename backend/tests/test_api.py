"""End-to-end API tests: auth, RBAC, cases, documents, chats, appointments, AI history, payments, access control."""
from datetime import datetime, timedelta, timezone

import pytest

from conftest import PW, login, make_admin

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"


@pytest.fixture(scope="module")
def world(api, db):
    """Two citizens, one approved lawyer, one pending lawyer, a super admin and a limited admin."""
    w = {}
    for key, email in [("c1", "citizen.one@example.com"), ("c2", "citizen.two@example.com")]:
        r = api.post("/api/auth/register/citizen", json={"fullName": f"Citizen {key}", "email": email, "password": PW, "acceptTerms": True})
        assert r.status_code == 201, r.text
        w[key] = login(api, email)
    for key, email, phone, enrol in [("law", "lawyer.one@example.com", "03111111111", "PB-2020-0001"),
                                     ("law2", "lawyer.two@example.com", "03111111112", "PB-2020-0002")]:
        r = api.post("/api/auth/register/lawyer", json={"fullName": "Adv. Test", "email": email, "phone": phone, "password": PW, "acceptTerms": True,
                                                        "barCouncil": "Punjab Bar Council", "enrolmentNo": enrol, "practiceAreas": ["property"],
                                                        "experienceYears": 5, "city": "Lahore", "consultationFee": 2500})
        assert r.status_code == 201, r.text
        code = r.json()["verification"]["devCode"]
        assert api.post("/api/auth/verify", json={"identifier": email, "code": code}).status_code == 200
        w[key] = login(api, email)
        w[key + "_profile"] = api.get("/api/lawyers/me", headers=w[key]).json()["id"]
    make_admin(db, "super@example.com", "super_admin")
    make_admin(db, "limited@example.com", "admin", ["lawyers.view", "audit.view"])
    w["super"] = login(api, "super@example.com", admin=True)
    w["limited"] = login(api, "limited@example.com", admin=True)
    r = api.post(f"/api/admin/lawyers/{w['law_profile']}/decision", json={"decision": "approved"}, headers=w["super"])
    assert r.status_code == 200, r.text
    return w


# ---------------------------------------------------------------- registration and login
def test_health(api):
    r = api.get("/api/health")
    assert r.status_code == 200 and r.json()["ok"]


def test_register_rejects_weak_password_and_duplicates(api, world):
    r = api.post("/api/auth/register/citizen", json={"fullName": "Weak", "email": "weak@example.com", "password": "password", "acceptTerms": True})
    assert r.status_code == 422 and "password" in r.json()["fields"]
    r = api.post("/api/auth/register/citizen", json={"fullName": "Dup", "email": "citizen.one@example.com", "password": PW, "acceptTerms": True})
    assert r.status_code == 409
    r = api.post("/api/auth/register/citizen", json={"fullName": "No terms", "email": "x@example.com", "password": PW, "acceptTerms": False})
    assert r.status_code == 422


def test_password_is_hashed(db, world):
    u = db.users.find_one({"email": "citizen.one@example.com"})
    assert u["passwordHash"].startswith("$2") and PW not in str(u)


def test_login_by_phone_and_wrong_password(api, world):
    assert api.post("/api/auth/login", json={"identifier": "0311 1111111", "password": PW}).status_code == 200
    r = api.post("/api/auth/login", json={"identifier": "citizen.one@example.com", "password": "Wrong@123"})
    assert r.status_code == 401 and "not correct" in r.json()["detail"]
    r = api.post("/api/auth/login", json={"identifier": "nobody@example.com", "password": PW})
    assert r.status_code == 401        # same message: no account enumeration


def test_lawyer_cannot_login_before_code(api):
    api.post("/api/auth/register/lawyer", json={"fullName": "Adv. Unverified", "email": "unverified@example.com", "phone": "03111111119", "password": PW,
                                                "acceptTerms": True, "barCouncil": "Sindh Bar Council", "enrolmentNo": "SB-1", "practiceAreas": ["family"],
                                                "experienceYears": 1, "city": "Karachi"})
    r = api.post("/api/auth/login", json={"identifier": "unverified@example.com", "password": PW})
    assert r.status_code == 403


def test_lockout_after_failed_logins(api, db):
    api.post("/api/auth/register/citizen", json={"fullName": "Lock Me", "email": "lock@example.com", "password": PW, "acceptTerms": True})
    for _ in range(5):
        api.post("/api/auth/login", json={"identifier": "lock@example.com", "password": "Wrong@123"})
    r = api.post("/api/auth/login", json={"identifier": "lock@example.com", "password": PW})
    assert r.status_code == 429
    assert db.audit_logs.count_documents({"action": "auth.login_failed"}) >= 5


def test_refresh_rotation_and_reuse_detection(api):
    api.cookies.clear()
    r = api.post("/api/auth/login", json={"identifier": "citizen.two@example.com", "password": PW, "remember": True})
    old = r.cookies.get("ala_rt")
    assert old
    r2 = api.post("/api/auth/refresh")
    assert r2.status_code == 200 and r2.json()["accessToken"]
    api.cookies.clear()
    api.cookies.set("ala_rt", old, path="/api/auth")             # replay the used token
    assert api.post("/api/auth/refresh").status_code == 401
    api.cookies.clear()


def test_password_reset_flow(api):
    api.post("/api/auth/register/citizen", json={"fullName": "Reset Me", "email": "reset@example.com", "password": PW, "acceptTerms": True})
    r = api.post("/api/auth/password/forgot", json={"identifier": "reset@example.com"})
    code = r.json()["devCode"]
    assert api.post("/api/auth/password/verify-code", json={"identifier": "reset@example.com", "code": "000000" if code != "000000" else "111111"}).status_code == 400
    assert api.post("/api/auth/password/verify-code", json={"identifier": "reset@example.com", "code": code}).status_code == 200
    assert api.post("/api/auth/password/reset", json={"identifier": "reset@example.com", "code": code, "newPassword": "New@12345"}).status_code == 200
    assert api.post("/api/auth/password/reset", json={"identifier": "reset@example.com", "code": code, "newPassword": "New@12345"}).status_code == 400
    assert api.post("/api/auth/login", json={"identifier": "reset@example.com", "password": "New@12345"}).status_code == 200
    r = api.post("/api/auth/password/forgot", json={"identifier": "ghost@example.com"})
    assert r.status_code == 200 and "devCode" not in r.json()


# ---------------------------------------------------------------- unauthorized access and RBAC
def test_requires_token(api):
    assert api.get("/api/cases").status_code == 401
    assert api.get("/api/cases", headers={"Authorization": "Bearer not.a.token"}).status_code == 401


def test_portals_are_separated(api, world):
    assert api.get("/api/admin/users", headers=world["c1"]).status_code == 403
    assert api.get("/api/admin/users", headers=world["law"]).status_code == 403
    assert api.post("/api/cases", json={"title": "Lawyer case", "legalArea": "family"}, headers=world["law"]).status_code == 403


def test_permissioned_admin_limits(api, world):
    assert api.get("/api/admin/lawyers", headers=world["limited"]).status_code == 200
    assert api.get("/api/admin/users", headers=world["limited"]).status_code == 403
    assert api.get("/api/admin/admins", headers=world["limited"]).status_code == 403
    r = api.post(f"/api/admin/lawyers/{world['law2_profile']}/decision", json={"decision": "approved"}, headers=world["limited"])
    assert r.status_code == 403
    me = api.get("/api/auth/me", headers=world["limited"]).json()
    assert set(me["admin"]["permissions"]) == {"lawyers.view", "audit.view"}


def test_super_admin_cannot_grant_super_rights(api, world):
    r = api.post("/api/admin/admins", json={"fullName": "New Admin", "email": "new.admin@example.com", "password": PW, "permissions": ["admins.manage"]},
                 headers=world["super"])
    assert r.status_code == 422
    r = api.post("/api/admin/admins", json={"fullName": "New Admin", "email": "new.admin@example.com", "password": PW, "permissions": ["users.view"]},
                 headers=world["super"])
    assert r.status_code == 201 and r.json()["roleCode"] == "admin"
    h = login(api, "new.admin@example.com", admin=True)
    assert api.get("/api/admin/users", headers=h).status_code == 200
    # turning the admin off ends their session at once
    assert api.patch(f"/api/admin/admins/{r.json()['id']}", json={"status": "inactive"}, headers=world["super"]).status_code == 200
    assert api.get("/api/admin/users", headers=h).status_code == 401


def test_suspended_user_is_logged_out(api, db, world):
    api.post("/api/auth/register/citizen", json={"fullName": "To Suspend", "email": "suspend@example.com", "password": PW, "acceptTerms": True})
    h = login(api, "suspend@example.com")
    uid = db.users.find_one({"email": "suspend@example.com"})["_id"]
    assert api.patch(f"/api/admin/users/{uid}/status", json={"status": "suspended", "reason": "test"}, headers=world["super"]).status_code == 200
    assert api.get("/api/auth/me", headers=h).status_code == 401


# ---------------------------------------------------------------- lawyers
def test_only_approved_lawyers_listed(api, world):
    r = api.get("/api/lawyers?city=Lahore", headers=world["c1"])
    ids = [x["id"] for x in r.json()["items"]]
    assert world["law_profile"] in ids and world["law2_profile"] not in ids
    assert api.get(f"/api/lawyers/{world['law2_profile']}", headers=world["c1"]).status_code == 404


# ---------------------------------------------------------------- cases
def test_case_create_list_track(api, world):
    r = api.post("/api/cases", json={"title": "Landlord notice dispute", "legalArea": "property", "facts": "Sample facts", "checklist": ["Rent agreement"]},
                 headers=world["c1"])
    assert r.status_code == 201
    case = r.json()
    assert case["caseNumber"].startswith("PK-") and case["status"] == "submitted"
    world["case"] = case["caseNumber"]
    assert api.get("/api/cases", headers=world["c1"]).json()["total"] == 1
    assert api.get(f"/api/cases/{case['caseNumber']}", headers=world["c2"]).status_code == 404     # someone else's case
    r = api.post(f"/api/cases/{case['caseNumber']}/status", json={"status": "in_progress"}, headers=world["c1"])
    assert r.status_code == 409          # cannot skip steps


# ---------------------------------------------------------------- documents
def test_document_upload_metadata_and_privacy(api, db, world):
    r = api.post("/api/documents", files={"file": ("rent agreement.pdf", PDF, "application/pdf")}, headers=world["c1"])
    assert r.status_code == 201, r.text
    d = r.json()
    assert d["mimeType"] == "application/pdf" and d["sizeBytes"] == len(PDF) and "storage" not in d
    stored = db.case_documents.find_one({"fileName": "rent agreement.pdf"})
    assert len(stored["sha256"]) == 64 and "content" not in stored
    world["doc"] = d["id"]
    assert api.get(f"/api/documents/{d['id']}/download", headers=world["c1"]).content == PDF
    assert api.get(f"/api/documents/{d['id']}/download", headers=world["c2"]).status_code == 404
    assert api.get(f"/api/documents/{d['id']}/download", headers=world["law"]).status_code == 404      # not shared yet
    r = api.post("/api/documents", files={"file": ("evil.pdf", b"MZ\x90\x00 fake", "application/pdf")}, headers=world["c1"])
    assert r.status_code == 415          # type checked by content, not name


# ---------------------------------------------------------------- consultation, chat, sharing
def test_consultation_flow(api, world):
    body = {"lawyerId": world["law_profile"], "problem": "My landlord wants me out in a week without notice.", "caseId": world["case"],
            "sharedItems": ["case_summary"]}
    r = api.post("/api/conversations", json=body, headers=world["c1"])
    assert r.status_code == 201, r.text
    cid = r.json()["id"]
    world["conv"] = cid
    assert api.post("/api/conversations", json=body, headers=world["c1"]).status_code == 409          # one open request per lawyer
    assert api.post(f"/api/conversations/{cid}/messages", json={"body": "hello"}, headers=world["c1"]).status_code == 409   # locked
    assert api.get(f"/api/conversations/{cid}", headers=world["c2"]).status_code == 404
    assert api.post(f"/api/conversations/{cid}/accept", headers=world["law"]).status_code == 200
    r = api.post(f"/api/conversations/{cid}/messages", json={"body": "Here is my agreement", "documentIds": [world["doc"]]}, headers=world["c1"])
    assert r.status_code == 201
    assert api.get(f"/api/documents/{world['doc']}/download", headers=world["law"]).status_code == 200      # shared in chat
    assert api.get(f"/api/cases/{world['case']}", headers=world["law"]).json()["status"] == "lawyer_assigned"
    # the citizen withdraws consent: access ends
    assert api.post(f"/api/conversations/{cid}/consent/revoke", headers=world["c1"]).status_code == 200
    assert api.get(f"/api/documents/{world['doc']}/download", headers=world["law"]).status_code == 404


def test_pending_lawyer_cannot_accept(api, world, db):
    r = api.post(f"/api/conversations/{world['conv']}/accept", headers=world["law2"])
    assert r.status_code == 403


# ---------------------------------------------------------------- appointments
def test_appointment_create_and_double_booking(api, world):
    when = (datetime.now(timezone.utc) + timedelta(days=2)).replace(hour=10, minute=0, second=0, microsecond=0).isoformat()
    r = api.post("/api/appointments", json={"conversationId": world["conv"], "scheduledAt": when, "mode": "online"}, headers=world["c1"])
    assert r.status_code == 201 and r.json()["status"] == "requested"
    aid = r.json()["id"]
    assert api.post("/api/appointments", json={"conversationId": world["conv"], "scheduledAt": when}, headers=world["law"]).status_code == 409
    assert api.patch(f"/api/appointments/{aid}", json={"status": "completed"}, headers=world["c1"]).status_code == 409
    assert api.patch(f"/api/appointments/{aid}", json={"status": "confirmed"}, headers=world["law"]).status_code == 200
    assert api.get("/api/appointments", headers=world["law"]).json()["total"] == 1
    assert api.get("/api/appointments", headers=world["c2"]).json()["total"] == 0


# ---------------------------------------------------------------- AI history
def test_ai_conversation_storage_and_isolation(api, db, world):
    s = api.post("/api/ai/sessions", json={"mode": "agent"}, headers=world["c1"]).json()
    api.post(f"/api/ai/sessions/{s['id']}/messages", json={"role": "user", "content": "Can my landlord evict me in 7 days?"}, headers=world["c1"])
    r = api.post(f"/api/ai/sessions/{s['id']}/messages", json={"role": "assistant", "content": "Legal information, not legal advice...",
                                                               "citations": [{"act": "Transfer of Property Act 1882", "section": "106"}],
                                                               "steps": [{"name": "Classify", "tool": "classifier", "status": "ok", "durationMs": 12}]},
                 headers=world["c1"])
    assert r.status_code == 201 and r.json()["agentRun"]["generator"]["name"] == "client-prototype"
    full = api.get(f"/api/ai/sessions/{s['id']}", headers=world["c1"]).json()
    assert len(full["messages"]) == 2 and full["title"].startswith("Can my landlord")
    assert api.get(f"/api/ai/sessions/{s['id']}", headers=world["c2"]).status_code == 404
    assert api.get("/api/ai/sessions", headers=world["c2"]).json()["total"] == 0
    assert api.post(f"/api/ai/messages/{r.json()['id']}/feedback", json={"helpful": True}, headers=world["c1"]).status_code == 200
    a = api.post("/api/ai/analyses", json={"documentId": world["doc"], "sessionId": s["id"], "extractionMethod": "text_layer",
                                           "applicableSections": [{"act": "Transfer of Property Act 1882", "section": "106", "reason": "Notice period", "matchScore": 87}]},
                 headers=world["c1"])
    assert a.status_code == 201
    assert api.post("/api/ai/analyses", json={"documentId": world["doc"]}, headers=world["c2"]).status_code == 404


# ---------------------------------------------------------------- payments
def test_payment_record_never_fake_success(api, db, world):
    r = api.post("/api/payments", json={"purpose": "consultation", "serviceId": world["conv"], "provider": "jazzcash"}, headers=world["c1"])
    assert r.status_code == 201, r.text
    p = r.json()["payment"]
    assert p["status"] == "initiated" and p["amountMinor"] == 250000 and p["currency"] == "PKR"
    assert r.json()["next"]["action"] == "gateway_not_configured"
    assert api.post("/api/payments/webhooks/jazzcash", json={"status": "succeeded"}).status_code == 501
    assert db.payments.find_one({"reference": p["reference"]})["status"] == "initiated"
    assert api.get("/api/payments", headers=world["law"]).json()["total"] == 1
    assert api.get("/api/payments", headers=world["c2"]).json()["total"] == 0
    assert api.get("/api/payments", headers=world["limited"]).status_code == 403
    assert api.post(f"/api/payments/{p['id']}/cancel", headers=world["c1"]).status_code == 200


# ---------------------------------------------------------------- notifications and audit
def test_notifications_and_audit(api, world):
    n = api.get("/api/notifications", headers=world["c1"]).json()
    assert n["unread"] >= 1
    nid = n["items"][0]["id"]
    assert api.post(f"/api/notifications/{nid}/read", headers=world["c1"]).status_code == 200
    assert api.post(f"/api/notifications/{nid}/read", headers=world["c2"]).status_code == 404       # not theirs
    logs = api.get("/api/admin/audit-logs", headers=world["limited"]).json()
    assert logs["total"] > 0 and all(x["category"] != "auth" for x in logs["items"])
    assert api.get("/api/admin/activity", headers=world["limited"]).status_code == 403
    assert api.get("/api/admin/lawyer-decisions", headers=world["super"]).json()["total"] >= 1


def test_review_updates_rating(api, world):
    r = api.post("/api/reviews", json={"conversationId": world["conv"], "rating": 4, "comment": "Clear explanation"}, headers=world["c1"])
    assert r.status_code == 201
    assert api.post("/api/reviews", json={"conversationId": world["conv"], "rating": 5}, headers=world["c1"]).status_code == 409
    lp = api.get(f"/api/lawyers/{world['law_profile']}", headers=world["c2"]).json()
    assert lp["ratingAvg"] == 4.0 and lp["reviewCount"] == 1


def test_admin_overview_counts_only_real_records(api, world):
    assert api.get("/api/admin/overview", headers=world["c1"]).status_code == 403              # admins only
    o = api.get("/api/admin/overview", headers=world["super"]).json()
    assert o["totals"]["citizens"] >= 2 and o["totals"]["lawyers"] >= 1
    assert len(o["growth"]["Monthly"]) == 12 and len(o["growth"]["Daily"]) == 14 and len(o["monthly"]) == 12
    # every account registered in this test run was created now, so it lands in the current day and month
    assert o["growth"]["Daily"][-1]["users"] >= 4 and o["growth"]["Monthly"][-1]["users"] >= 4
    assert {c["name"] for c in o["categories"]} == {"Property", "Family"}
    assert set(o["ai"]) >= {"sessions", "queries", "answers", "analyses", "helpful", "notHelpful"}
