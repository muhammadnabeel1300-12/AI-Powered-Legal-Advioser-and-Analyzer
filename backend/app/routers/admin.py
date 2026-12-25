"""Admin portal: dashboard numbers, users, lawyer verification, administrators (Super Admin), audit logs, announcements."""
import re
from datetime import datetime, timedelta

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, EmailStr, Field, field_validator
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..db import get_db
from ..deps import any_admin, client_info, require_permission, super_admin
from ..schema import AUDIT_CATS, GRANTABLE, LAWYER_STATUS, USER_STATUS
from ..security import hash_password, password_problem
from ..services.activity import audit, notify
from ..services.accounts import close_account
from ..services.auth_service import revoke_all
from ..services.platform import platform
from ..utils import Page, found, now, oid, one_of, out, paged

router = APIRouter(prefix="/api/admin", tags=["admin"])


# lawyer profiles whose account is not closed, with the account's name and contact (one place, so every page counts the same people)
OPEN_LAWYERS = [
    {"$lookup": {"from": "users", "localField": "userId", "foreignField": "_id", "as": "u",
                 "pipeline": [{"$match": {"deletedAt": None}}, {"$project": {"fullName": 1, "email": 1, "phone": 1, "status": 1}}]}},
    {"$unwind": "$u"}, {"$addFields": {"fullName": "$u.fullName", "email": "$u.email", "phone": "$u.phone", "accountStatus": "$u.status"}},
    {"$project": {"u": 0}}]


# ---------------------------------------------------------------- dashboard
@router.get("/stats")
def stats(_: dict = Depends(any_admin), db: Database = Depends(get_db)):
    by = lambda coll, field, match=None: {r["_id"]: r["n"] for r in db[coll].aggregate([{"$match": match or {}}, {"$group": {"_id": f"${field}", "n": {"$sum": 1}}}])}
    lw = {r["_id"]: r["n"] for r in db.lawyers.aggregate(OPEN_LAWYERS + [{"$group": {"_id": "$verificationStatus", "n": {"$sum": 1}}}])}
    return {"users": by("users", "role", {"deletedAt": None}), "lawyers": lw,
            "cases": by("cases", "status", {"deletedAt": None}), "conversations": by("conversations", "status"),
            "aiSessions": db.ai_sessions.estimated_document_count(), "documents": db.case_documents.count_documents({"deletedAt": None}),
            "payments": by("payments", "status")}


def _buckets(dates: list, unit: str, n: int, t) -> list:
    """Counts per period for the last 2*n periods (oldest first). unit: day | week | month | year."""
    def key(d):
        if unit == "day":
            return (t.date() - d.date()).days
        if unit == "week":
            return (t.date() - d.date()).days // 7
        if unit == "month":
            return (t.year - d.year) * 12 + t.month - d.month
        return t.year - d.year
    counts = [0] * (2 * n)
    for d in dates:
        if d is None:
            continue
        k = key(d.replace(tzinfo=t.tzinfo) if d.tzinfo is None else d)
        if 0 <= k < 2 * n:
            counts[2 * n - 1 - k] += 1
    return counts


def _label(unit: str, back: int, t) -> str:
    if unit == "day":
        return (t - timedelta(days=back)).strftime("%d %b")
    if unit == "week":
        return (t - timedelta(weeks=back)).strftime("%d %b")
    if unit == "month":
        m = (t.year * 12 + t.month - 1) - back
        return datetime(m // 12, m % 12 + 1, 1).strftime("%b %y")
    return str(t.year - back)


@router.get("/overview")
def overview(_: dict = Depends(any_admin), db: Database = Depends(get_db)):
    """Real numbers for the admin dashboard, analytics, AI monitoring and reports (nothing invented: empty database -> zeros)."""
    t = now()
    dates = lambda coll, match=None: [r.get("createdAt") for r in db[coll].find(match or {}, {"createdAt": 1})]
    people = dates("users", {"role": {"$in": ["citizen", "lawyer"]}, "deletedAt": None})
    growth = {}
    for label, unit, n in [("Daily", "day", 14), ("Weekly", "week", 12), ("Monthly", "month", 12), ("Yearly", "year", 5)]:
        c = _buckets(people, unit, n, t)
        growth[label] = [{"name": _label(unit, n - 1 - i, t), "users": c[n + i], "prev": c[i]} for i in range(n)]
    series = {k: _buckets(dates(coll, m), "month", 12, t)[12:] for k, coll, m in [
        ("Users", "users", {"role": "citizen", "deletedAt": None}), ("Lawyers", "users", {"role": "lawyer", "deletedAt": None}),
        ("consultations", "ai_sessions", None), ("analyses", "legal_analyses", None), ("cases", "cases", {"deletedAt": None}),
        ("requests", "conversations", None)]}
    monthly = [{"name": _label("month", 11 - i, t), **{k: v[i] for k, v in series.items()}} for i in range(12)]
    area = {"property": 0, "family": 0}
    for coll, match in [("cases", {"deletedAt": None}), ("ai_sessions", {})]:
        for r in db[coll].aggregate([{"$match": match}, {"$group": {"_id": "$legalArea", "n": {"$sum": 1}}}]):
            if r["_id"] in area:
                area[r["_id"]] += r["n"]
    topics = [{"name": r["_id"], "n": r["n"]} for r in db.ai_sessions.aggregate([
        {"$match": {"topic": {"$nin": [None, ""]}}}, {"$group": {"_id": "$topic", "n": {"$sum": 1}}}, {"$sort": {"n": -1}}, {"$limit": 6}])]
    fb = {r["_id"]: r["n"] for r in db.ai_messages.aggregate([{"$match": {"role": "assistant", "feedback": {"$ne": None}}},
                                                              {"$group": {"_id": "$feedback.helpful", "n": {"$sum": 1}}}])}
    activity = list(db.audit_logs.aggregate([
        {"$match": {"category": {"$nin": ["auth"]}}}, {"$sort": {"createdAt": -1}}, {"$limit": 8},
        {"$lookup": {"from": "users", "localField": "actorId", "foreignField": "_id", "as": "a", "pipeline": [{"$project": {"fullName": 1}}]}},
        {"$project": {"_id": 0, "action": 1, "targetType": 1, "createdAt": 1, "actorName": {"$first": "$a.fullName"}}}]))
    lw = {r["_id"]: r["n"] for r in db.lawyers.aggregate(OPEN_LAWYERS + [{"$group": {"_id": "$verificationStatus", "n": {"$sum": 1}}}])}
    return {
        "totals": {"citizens": db.users.count_documents({"role": "citizen", "deletedAt": None}),
                   "lawyers": lw.get("approved", 0), "lawyersAll": sum(lw.values()),
                   "lawyersPending": lw.get("pending", 0) + lw.get("documents_requested", 0),
                   "cases": db.cases.count_documents({"deletedAt": None}),
                   "conversations": db.conversations.estimated_document_count()},
        "growth": growth, "monthly": monthly,
        "categories": [{"name": "Property", "value": area["property"]}, {"name": "Family", "value": area["family"]}],
        "ai": {"sessions": db.ai_sessions.estimated_document_count(), "queries": db.ai_messages.count_documents({"role": "user"}),
               "answers": db.ai_messages.count_documents({"role": "assistant"}), "analyses": db.legal_analyses.estimated_document_count(),
               "helpful": fb.get(True, 0), "notHelpful": fb.get(False, 0)},
        "topics": topics, "activity": out(activity),
    }


@router.get("/roles")
def roles(_: dict = Depends(any_admin), db: Database = Depends(get_db)):
    return {"roles": out(list(db.roles.find({}, {"_id": 0}))), "permissions": out(list(db.permissions.find({}, {"_id": 0}).sort("code", 1))),
            "grantable": GRANTABLE}


# ---------------------------------------------------------------- users
class StatusIn(BaseModel):
    status: str = Field(pattern="^(active|suspended)$")
    reason: str | None = Field(None, max_length=300)


@router.get("/users")
def users(p: Page = Depends(), role: str | None = Query(None, pattern="^(citizen|lawyer)$"), status: str | None = None,
          q: str | None = Query(None, max_length=80), _: dict = Depends(require_permission("users.view")), db: Database = Depends(get_db)):
    match: dict = {"role": role or {"$in": ["citizen", "lawyer"]}, "deletedAt": None}
    if one_of(status, USER_STATUS):
        match["status"] = status
    if q:
        rx = re.compile(re.escape(q), re.I)
        match["$or"] = [{"fullName": rx}, {"email": rx}]
    rows = list(db.users.find(match, {"passwordHash": 0, "security": 0, "twoFactor": 0}).sort([("createdAt", -1), ("_id", 1)]).skip(p.skip).limit(p.limit))
    n = {r["_id"]: r["n"] for r in db.conversations.aggregate([{"$match": {"participants": {"$in": [r["_id"] for r in rows]}}}, {"$unwind": "$participants"},
                                                               {"$group": {"_id": "$participants", "n": {"$sum": 1}}}])}
    for r in rows:
        r["consultations"] = n.get(r["_id"], 0)
    return paged(rows, db.users.count_documents(match), p)


def _target_user(db: Database, uid: str) -> dict:
    u = found(db.users.find_one({"_id": oid(uid, "User"), "deletedAt": None}), "User")
    if u["role"] == "admin":
        raise HTTPException(403, "Administrators are managed in Admin Management")
    return u


@router.patch("/users/{uid}/status")
def set_user_status(uid: str, body: StatusIn, request: Request, admin: dict = Depends(require_permission("users.suspend")), db: Database = Depends(get_db)):
    u = _target_user(db, uid)
    if body.status == "active" and u["status"] == "pending_verification":
        raise HTTPException(409, "This person has not confirmed the code yet. The account opens when they do.")
    if body.status == u["status"]:
        return {"id": uid, "status": u["status"]}
    # a lawyer suspended before confirming the code goes back to that step, not straight to active
    status = "pending_verification" if body.status == "active" and u["role"] == "lawyer" and not u.get("emailVerifiedAt") else body.status
    db.users.update_one({"_id": u["_id"]}, {"$set": {"status": status, "updatedAt": now()}})
    if body.status == "suspended":
        revoke_all(db, u["_id"])
    audit(db, admin, f"user.{'suspend' if body.status == 'suspended' else 'activate'}", "user", "user", u["_id"], {"reason": body.reason}, client_info(request))
    return {"id": uid, "status": status}


@router.delete("/users/{uid}", status_code=204)
def delete_user(uid: str, request: Request, admin: dict = Depends(require_permission("users.delete")), db: Database = Depends(get_db)):
    """Soft delete: the account is closed and hidden; records stay for the audit trail."""
    u = _target_user(db, uid)
    close_account(db, u)
    audit(db, admin, "user.delete", "user", "user", u["_id"], None, client_info(request))


# ---------------------------------------------------------------- lawyers and verification
class DecisionIn(BaseModel):
    decision: str = Field(pattern="^(approved|rejected|documents_requested|suspended|reinstated)$")
    reason: str | None = Field(None, max_length=1000)

    @field_validator("reason")
    @classmethod
    def strip(cls, v):
        return (v or "").strip() or None


@router.get("/lawyers")
def lawyers(p: Page = Depends(), status: str | None = None, _: dict = Depends(require_permission("lawyers.view")), db: Database = Depends(get_db)):
    match = {"verificationStatus": status} if one_of(status, LAWYER_STATUS) else {}
    r = next(db.lawyers.aggregate([{"$match": match}, *OPEN_LAWYERS, {"$facet": {
        "rows": [{"$sort": {"createdAt": -1, "_id": 1}}, {"$skip": p.skip}, {"$limit": p.limit}], "total": [{"$count": "n"}]}}]))
    return paged(r["rows"], r["total"][0]["n"] if r["total"] else 0, p)


@router.get("/lawyers/{lid}")
def lawyer_detail(lid: str, _: dict = Depends(require_permission("lawyers.view")), db: Database = Depends(get_db)):
    lp = found(db.lawyers.find_one({"_id": oid(lid, "Lawyer")}), "Lawyer")
    u = db.users.find_one({"_id": lp["userId"]}, {"fullName": 1, "email": 1, "phone": 1, "status": 1, "phoneVerifiedAt": 1, "createdAt": 1})
    ver = list(db.lawyer_verifications.find({"lawyerId": lp["_id"]}).sort("createdAt", -1))
    docs = {d["_id"]: d for d in db.case_documents.find({"_id": {"$in": [x["documentId"] for v in ver for x in v["documents"]]}},
                                                        {"fileName": 1, "mimeType": 1, "sizeBytes": 1})}
    for v in ver:
        for x in v["documents"]:
            x["file"] = docs.get(x["documentId"])
    return {**out(lp), "account": out(u), "verifications": out(ver)}


class ListingIn(BaseModel):
    specialization: str | None = Field(None, min_length=2, max_length=80)
    city: str | None = Field(None, min_length=2, max_length=60)
    languages: list[str] | None = Field(None, min_length=1, max_length=8)
    consultationFee: int | None = Field(None, ge=0, le=1_000_000)

    @field_validator("languages")
    @classmethod
    def langs(cls, v):
        v = [x.strip() for x in v or []]
        if any(not 2 <= len(x) <= 30 for x in v):
            raise ValueError("Write each language in full, separated by commas.")
        return v


@router.patch("/lawyers/{lid}")
def edit_listing(lid: str, body: ListingIn, request: Request, admin: dict = Depends(require_permission("lawyers.verify")), db: Database = Depends(get_db)):
    """Correct listing details. Bar council and enrolment number can only change through a new application."""
    lp = found(db.lawyers.find_one({"_id": oid(lid, "Lawyer")}), "Lawyer")
    upd = body.model_dump(exclude_none=True)
    if not upd:
        raise HTTPException(422, "Nothing to change")
    fields = sorted(upd)
    if "consultationFee" in upd:
        upd["consultationFee"] = {"amount": upd["consultationFee"], "currency": "PKR"}
    db.lawyers.update_one({"_id": lp["_id"]}, {"$set": {**upd, "updatedAt": now()}})
    audit(db, admin, "lawyer.listing_edit", "lawyer", "lawyer", lp["_id"], {"fields": fields}, client_info(request))
    return {"id": lid, "updated": fields}


# decision -> the statuses it can be taken from
DECIDE_FROM = {"approved": ["pending", "documents_requested", "rejected"], "rejected": ["pending", "documents_requested"],
               "documents_requested": ["pending", "rejected"], "suspended": ["approved"], "reinstated": ["suspended"]}
NEXT_STATUS = {"approved": "approved", "rejected": "rejected", "documents_requested": "documents_requested", "suspended": "suspended", "reinstated": "approved"}


@router.post("/lawyers/{lid}/decision")
def decide(lid: str, body: DecisionIn, request: Request, admin: dict = Depends(any_admin), db: Database = Depends(get_db)):
    need = "lawyers.suspend" if body.decision in ("suspended", "reinstated") else "lawyers.verify"
    if need not in admin["permissions"]:
        raise HTTPException(403, "Your admin account does not have permission for this action. Ask the Super Admin.")
    if body.decision != "approved" and not body.reason:
        raise HTTPException(422, "Give a reason so the lawyer knows what to do")
    lp = found(db.lawyers.find_one({"_id": oid(lid, "Lawyer")}), "Lawyer")
    if not db.users.find_one({"_id": lp["userId"], "deletedAt": None}, {"_id": 1}):
        raise HTTPException(409, "This lawyer's account is closed")
    t, status = now(), NEXT_STATUS[body.decision]
    # one atomic step, so two admins deciding at the same moment cannot both succeed
    if not db.lawyers.update_one({"_id": lp["_id"], "verificationStatus": {"$in": DECIDE_FROM[body.decision]}},
                                 {"$set": {"verificationStatus": status, "updatedAt": t, **({"verifiedAt": t} if status == "approved" else {})}}).modified_count:
        raise HTTPException(409, f"This lawyer is {lp['verificationStatus'].replace('_', ' ')}, so the decision \"{body.decision.replace('_', ' ')}\" does not apply")
    entry = {"decision": body.decision, "reason": body.reason, "adminId": admin["_id"], "adminRole": admin["admin"]["roleCode"], "at": t}
    ver = db.lawyer_verifications.find_one({"lawyerId": lp["_id"]}, sort=[("createdAt", -1)])
    if not ver:
        ver = {"_id": db.lawyer_verifications.insert_one({"lawyerId": lp["_id"], "status": "submitted", "documents": [], "decisions": [], "createdAt": t, "updatedAt": t}).inserted_id}
    db.lawyer_verifications.update_one({"_id": ver["_id"]}, {"$push": {"decisions": entry}, "$set": {"status": status, "updatedAt": t}})
    audit(db, admin, f"lawyer.{body.decision}", "lawyer", "lawyer", lp["_id"], {"reason": body.reason, "enrolmentNo": lp["enrolmentNo"]}, client_info(request))
    text = {"approved": ("Profile verified", "An administrator approved your bar council details. You now appear in Find a Lawyer."),
            "rejected": ("Verification not approved", body.reason), "documents_requested": ("More documents needed", body.reason),
            "suspended": ("Profile suspended", body.reason), "reinstated": ("Profile reinstated", body.reason)}[body.decision]
    notify(db, lp["userId"], "verification", text[0], text[1], "/lawyer/profile")
    return {"id": lid, "verificationStatus": status}


@router.delete("/lawyers/{lid}", status_code=204)
def delete_lawyer(lid: str, request: Request, admin: dict = Depends(require_permission("lawyers.delete")), db: Database = Depends(get_db)):
    """Soft delete: hidden from the directory, account closed, history kept for the audit trail."""
    lp = found(db.lawyers.find_one({"_id": oid(lid, "Lawyer")}), "Lawyer")
    u = found(db.users.find_one({"_id": lp["userId"], "deletedAt": None}), "Lawyer")
    close_account(db, u)
    db.lawyers.update_one({"_id": lp["_id"], "verificationStatus": "approved"}, {"$set": {"verificationStatus": "suspended", "updatedAt": now()}})
    audit(db, admin, "lawyer.delete", "lawyer", "lawyer", lp["_id"], None, client_info(request))


@router.get("/lawyer-decisions")
def lawyer_decisions(p: Page = Depends(), _: dict = Depends(super_admin), db: Database = Depends(get_db)):
    """Who approved / rejected / suspended which lawyer (Super Admin only)."""
    base = [{"$unwind": "$decisions"}]
    total = next(db.lawyer_verifications.aggregate(base + [{"$count": "n"}]), {"n": 0})["n"]
    rows = list(db.lawyer_verifications.aggregate(base + [
        {"$sort": {"decisions.at": -1}}, {"$skip": p.skip}, {"$limit": p.limit},
        {"$lookup": {"from": "lawyers", "localField": "lawyerId", "foreignField": "_id", "as": "l"}}, {"$unwind": "$l"},
        {"$lookup": {"from": "users", "localField": "l.userId", "foreignField": "_id", "as": "lu", "pipeline": [{"$project": {"fullName": 1}}]}},
        {"$lookup": {"from": "users", "localField": "decisions.adminId", "foreignField": "_id", "as": "au", "pipeline": [{"$project": {"fullName": 1}}]}},
        {"$project": {"_id": 0, "verificationId": "$_id", "lawyerId": 1, "lawyer": {"$first": "$lu.fullName"}, "barCouncil": "$l.barCouncil",
                      "enrolmentNo": "$l.enrolmentNo", "city": "$l.city", "decision": "$decisions.decision", "reason": "$decisions.reason",
                      "adminId": "$decisions.adminId", "admin": {"$first": "$au.fullName"}, "adminRole": "$decisions.adminRole", "at": "$decisions.at"}}]))
    return paged(rows, total, p)


@router.get("/applications")
def applications(p: Page = Depends(), status: str | None = None, _: dict = Depends(super_admin), db: Database = Depends(get_db)):
    """Every lawyer application ever sent, with where it stands and who decided it last (Super Admin only)."""
    match = {"status": status} if one_of(status, ["submitted", "approved", "rejected", "documents_requested", "suspended"]) else {}
    rows = list(db.lawyer_verifications.aggregate([
        {"$match": match}, {"$sort": {"createdAt": -1, "_id": 1}}, {"$skip": p.skip}, {"$limit": p.limit},
        {"$lookup": {"from": "lawyers", "localField": "lawyerId", "foreignField": "_id", "as": "l"}},
        {"$lookup": {"from": "users", "localField": "l.userId", "foreignField": "_id", "as": "lu", "pipeline": [{"$project": {"fullName": 1, "email": 1, "deletedAt": 1}}]}},
        {"$addFields": {"last": {"$last": "$decisions"}}},
        {"$lookup": {"from": "users", "localField": "last.adminId", "foreignField": "_id", "as": "au", "pipeline": [{"$project": {"fullName": 1}}]}},
        {"$project": {"lawyerId": 1, "status": 1, "createdAt": 1, "documentCount": {"$size": "$documents"}, "decisionCount": {"$size": "$decisions"},
                      "lawyer": {"$first": "$lu.fullName"}, "email": {"$first": "$lu.email"}, "closed": {"$gt": [{"$first": "$lu.deletedAt"}, None]},
                      "barCouncil": {"$first": "$l.barCouncil"}, "enrolmentNo": {"$first": "$l.enrolmentNo"}, "city": {"$first": "$l.city"},
                      "admin": {"$first": "$au.fullName"}, "reason": "$last.reason", "decidedAt": "$last.at"}}]))
    res = paged(rows, db.lawyer_verifications.count_documents(match), p)
    res["counts"] = {r["_id"]: r["n"] for r in db.lawyer_verifications.aggregate([{"$group": {"_id": "$status", "n": {"$sum": 1}}}])}
    return res


# ---------------------------------------------------------------- reviews (moderation)
@router.get("/reviews")
def all_reviews(p: Page = Depends(), hidden: bool = False, _: dict = Depends(require_permission("moderation.view")), db: Database = Depends(get_db)):
    q = {"isHidden": hidden}
    rows = list(db.reviews.aggregate([
        {"$match": q}, {"$sort": {"createdAt": -1, "_id": 1}}, {"$skip": p.skip}, {"$limit": p.limit},
        {"$lookup": {"from": "lawyers", "localField": "lawyerId", "foreignField": "_id", "as": "l", "pipeline": [{"$project": {"userId": 1}}]}},
        {"$lookup": {"from": "users", "localField": "l.userId", "foreignField": "_id", "as": "lu", "pipeline": [{"$project": {"fullName": 1}}]}},
        {"$addFields": {"lawyer": {"$first": "$lu.fullName"}}}, {"$project": {"l": 0, "lu": 0, "citizenId": 0, "conversationId": 0}}]))
    return paged(rows, db.reviews.count_documents(q), p)


# ---------------------------------------------------------------- platform switches
class PlatformIn(BaseModel):
    citizenSignup: bool | None = None
    lawyerSignup: bool | None = None
    maintenance: bool | None = None


@router.get("/settings")
def get_platform(_: dict = Depends(require_permission("settings.edit")), db: Database = Depends(get_db)):
    return platform(db)


@router.put("/settings")
def set_platform(body: PlatformIn, request: Request, admin: dict = Depends(require_permission("settings.edit")), db: Database = Depends(get_db)):
    upd = body.model_dump(exclude_none=True)
    if not upd:
        raise HTTPException(422, "Nothing to change")
    db.platform_settings.update_one({"_id": "platform"}, {"$set": {**upd, "updatedBy": admin["_id"], "updatedAt": now()}}, upsert=True)
    audit(db, admin, "settings.update", "admin", "platform_settings", "platform", upd, client_info(request))
    return platform(db)


# ---------------------------------------------------------------- administrators (Super Admin only)
class AdminIn(BaseModel):
    fullName: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str
    permissions: list[str] = Field(default_factory=list, max_length=60)

    @field_validator("password")
    @classmethod
    def pw(cls, v):
        p = password_problem(v)
        if p:
            raise ValueError(p)
        return v


class AdminPatch(BaseModel):
    permissions: list[str] | None = Field(None, max_length=60)
    status: str | None = Field(None, pattern="^(active|inactive)$")


def _check_perms(perms: list[str]) -> list[str]:
    bad = [x for x in perms if x not in GRANTABLE]
    if bad:
        raise HTTPException(422, f"These permissions cannot be given to an administrator: {', '.join(bad)}")
    return sorted(set(perms))


@router.get("/admins")
def admins(_: dict = Depends(super_admin), db: Database = Depends(get_db)):
    rows = list(db.administrators.aggregate([
        {"$sort": {"createdAt": 1}},
        {"$lookup": {"from": "users", "localField": "userId", "foreignField": "_id", "as": "u",
                     "pipeline": [{"$project": {"fullName": 1, "email": 1, "status": 1, "security.lastLoginAt": 1}}]}},
        {"$unwind": "$u"}, {"$addFields": {"fullName": "$u.fullName", "email": "$u.email", "lastLoginAt": "$u.security.lastLoginAt"}}, {"$project": {"u": 0}}]))
    return {"items": out(rows), "grantable": GRANTABLE}


@router.post("/admins", status_code=201)
def add_admin(body: AdminIn, request: Request, me: dict = Depends(super_admin), db: Database = Depends(get_db)):
    """Creates a Permissioned Admin. A Super Admin cannot be created through the API."""
    perms = _check_perms(body.permissions)
    t = now()
    user = {"email": body.email.lower(), "phone": None, "passwordHash": hash_password(body.password), "role": "admin", "status": "active",
            "fullName": " ".join(body.fullName.split()), "city": None, "preferredLanguage": "en", "emailVerifiedAt": None, "phoneVerifiedAt": None,
            "security": {"failedLoginCount": 0, "lockedUntil": None, "lastLoginAt": None, "passwordChangedAt": t, "tokenVersion": 0},
            "deletedAt": None, "createdAt": t, "updatedAt": t}
    try:
        user["_id"] = db.users.insert_one(user).inserted_id
    except DuplicateKeyError:
        raise HTTPException(409, "An account with this email already exists")
    adm = {"userId": user["_id"], "roleCode": "admin", "permissions": perms, "status": "active", "createdBy": me["_id"], "createdAt": t, "updatedAt": t}
    try:
        adm["_id"] = db.administrators.insert_one(adm).inserted_id
    except Exception:
        db.users.delete_one({"_id": user["_id"]})          # no admin account without its permissions record
        raise
    audit(db, me, "admin.create", "admin", "administrator", adm["_id"], {"email": user["email"], "permissions": perms}, client_info(request))
    return {**out(adm), "fullName": user["fullName"], "email": user["email"]}


@router.patch("/admins/{aid}")
def update_admin(aid: str, body: AdminPatch, request: Request, me: dict = Depends(super_admin), db: Database = Depends(get_db)):
    adm = found(db.administrators.find_one({"_id": oid(aid, "Administrator")}), "Administrator")
    if adm["roleCode"] == "super_admin":
        raise HTTPException(403, "A Super Admin account cannot be changed here")
    upd = {}
    if body.permissions is not None:
        upd["permissions"] = _check_perms(body.permissions)
    if body.status:
        upd["status"] = body.status
    if not upd:
        raise HTTPException(422, "Nothing to change")
    db.administrators.update_one({"_id": adm["_id"]}, {"$set": {**upd, "updatedAt": now()}})
    if body.status == "inactive":
        revoke_all(db, adm["userId"])
    audit(db, me, "admin.update", "admin", "administrator", adm["_id"], upd, client_info(request))
    return out(db.administrators.find_one({"_id": adm["_id"]}))


# ---------------------------------------------------------------- audit log (read only: there is no update or delete)
def _name_targets(rows: list[dict], db: Database) -> None:
    """targetName: the person behind a user, lawyer or administrator id, so the log can be read without looking up ids."""
    ids = {k: {ObjectId(r["targetId"]) for r in rows if r.get("targetType") == k and ObjectId.is_valid(r.get("targetId") or "")}
           for k in ("user", "lawyer", "administrator")}
    owner = {x["_id"]: x["userId"] for c, k in (("lawyers", "lawyer"), ("administrators", "administrator")) if ids[k]
             for x in db[c].find({"_id": {"$in": list(ids[k])}}, {"userId": 1})}
    names = {u["_id"]: u["fullName"] for u in db.users.find({"_id": {"$in": list(ids["user"] | set(owner.values()))}}, {"fullName": 1})}
    for r in rows:
        if r.get("targetType") in ids and ObjectId.is_valid(r.get("targetId") or ""):
            i = ObjectId(r["targetId"])
            r["targetName"] = names.get(owner.get(i, i))


def _audit_page(p: Page, match: dict, db: Database):
    rows = list(db.audit_logs.aggregate([
        {"$match": match}, {"$sort": {"createdAt": -1}}, {"$skip": p.skip}, {"$limit": p.limit},
        {"$lookup": {"from": "users", "localField": "actorId", "foreignField": "_id", "as": "a", "pipeline": [{"$project": {"fullName": 1, "email": 1}}]}},
        {"$addFields": {"actorName": {"$first": "$a.fullName"}}}, {"$project": {"a": 0, "userAgent": 0}}]))
    _name_targets(rows, db)
    return paged(rows, db.audit_logs.count_documents(match), p)


@router.get("/audit-logs")
def audit_logs(p: Page = Depends(), category: str | None = None, _: dict = Depends(require_permission("audit.view")), db: Database = Depends(get_db)):
    """Admin actions and platform events. Sign-in records of administrators are Super Admin only (activity log)."""
    match: dict = {"category": {"$nin": ["auth"]}}
    if category:
        if category not in AUDIT_CATS or category == "auth":
            raise HTTPException(422, "Unknown category")
        match["category"] = category
    return _audit_page(p, match, db)


@router.get("/activity")
def admin_activity(p: Page = Depends(), actorId: str | None = None, scope: str = Query("admins", pattern="^(admins|all)$"),
                   category: str | None = None, _: dict = Depends(super_admin), db: Database = Depends(get_db)):
    """scope=admins: every action by administrators, sign-ins included. scope=all: citizens and lawyers too (Super Admin only)."""
    match: dict = {}
    if actorId:
        match["actorId"] = oid(actorId, "Administrator")
    elif scope == "admins":
        match["actorId"] = {"$in": [a["userId"] for a in db.administrators.find({}, {"userId": 1})]}
    if one_of(category, AUDIT_CATS, "category"):
        match["category"] = category
    return _audit_page(p, match, db)


# ---------------------------------------------------------------- announcements (in-app delivery)
class AnnouncementIn(BaseModel):
    audience: str = Field(pattern="^(all|citizen|lawyer)$")
    title: str = Field(min_length=3, max_length=160)
    body: str | None = Field(None, max_length=1000)


@router.post("/announcements", status_code=201)
def announce(body: AnnouncementIn, admin: dict = Depends(require_permission("settings.edit")), db: Database = Depends(get_db)):
    roles = ["citizen", "lawyer"] if body.audience == "all" else [body.audience]
    t = now()
    docs = [{"recipientId": u["_id"], "category": "system", "title": body.title, "body": body.body, "link": None, "readAt": None, "createdAt": t}
            for u in db.users.find({"role": {"$in": roles}, "status": "active", "deletedAt": None, "mutedCategories": {"$ne": "system"}}, {"_id": 1})]
    if docs:
        db.notifications.insert_many(docs, ordered=False)
    audit(db, admin, "announcement.send", "admin", "announcement", None, {"audience": body.audience, "title": body.title, "recipients": len(docs)})
    return {"recipients": len(docs)}
