"""Cases: create, list, track, status updates (FR-25..FR-28, FR-33)."""
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..db import get_db
from ..deps import citizen, current_user, must_be_approved, verified_lawyer
from ..schema import CASE_STATUS, LEGAL_AREAS
from ..services.activity import audit, notify
from ..utils import Page, found, next_seq, now, oid, one_of, out, paged

router = APIRouter(prefix="/api/cases", tags=["cases"])
CASE_START = 2042


class CaseIn(BaseModel):
    title: str = Field(min_length=5, max_length=160)
    legalArea: str = Field(pattern="^(property|family)$")
    topic: str | None = Field(None, max_length=80)
    facts: str | None = Field(None, max_length=5000)
    checklist: list[str] = Field(default_factory=list, max_length=40)
    clientRequestId: str | None = Field(None, min_length=8, max_length=64)      # one per opened form: sending it twice makes one case

    @field_validator("title")
    @classmethod
    def title_ok(cls, v):
        v = " ".join(v.split())
        if len(v) < 5:
            raise ValueError("Give the case a short title (at least 5 characters).")
        return v


class StatusIn(BaseModel):
    status: str
    note: str | None = Field(None, max_length=1000)


class ChecklistItem(BaseModel):
    item: str = Field(min_length=2, max_length=160)
    isAvailable: bool = False


class ChecklistIn(BaseModel):
    items: list[ChecklistItem] = Field(max_length=40)


# adds lawyerName and ownerName, so names are stored only in users
NAMES = [
    {"$lookup": {"from": "lawyers", "localField": "lawyerId", "foreignField": "_id", "as": "lw", "pipeline": [{"$project": {"userId": 1}}]}},
    {"$lookup": {"from": "users", "localField": "lw.userId", "foreignField": "_id", "as": "lu", "pipeline": [{"$project": {"fullName": 1}}]}},
    {"$lookup": {"from": "users", "localField": "ownerId", "foreignField": "_id", "as": "ou", "pipeline": [{"$project": {"fullName": 1}}]}},
    {"$addFields": {"lawyerName": {"$first": "$lu.fullName"}, "ownerName": {"$first": "$ou.fullName"}}},
    {"$project": {"lw": 0, "lu": 0, "ou": 0}}]


def _scope(user: dict, db: Database) -> dict:
    """Which cases this user may see. Admins need cases.view."""
    if user["role"] == "citizen":
        return {"ownerId": user["_id"]}
    if user["role"] == "lawyer":
        lp = db.lawyers.find_one({"userId": user["_id"]}, {"_id": 1})
        # FR-10: a case disappears for the lawyer while the client has stopped sharing
        off = db.conversations.distinct("_id", {"lawyerId": lp["_id"], "consent.revokedAt": {"$ne": None}}) if lp else []
        return {"lawyerId": lp["_id"] if lp else None, "conversationId": {"$nin": off}}
    if "cases.view" in user["permissions"]:
        return {}
    raise HTTPException(403, "Your admin account does not have permission for this action. Ask the Super Admin.")


def _get(db: Database, user: dict, ref: str) -> dict:
    q = {"caseNumber": ref.upper()} if ref.upper().startswith("PK-") else {"_id": oid(ref, "Case")}
    return found(db.cases.find_one({**q, **_scope(user, db), "deletedAt": None}), "Case")


@router.post("", status_code=201)
def create_case(body: CaseIn, user: dict = Depends(citizen), db: Database = Depends(get_db)):
    if body.clientRequestId:
        same = db.cases.find_one({"ownerId": user["_id"], "clientRequestId": body.clientRequestId})
        if same:
            return out(same)
    t = now()
    doc = {**({"clientRequestId": body.clientRequestId} if body.clientRequestId else {}), "caseNumber": f"PK-{next_seq(db, 'case', CASE_START)}", "ownerId": user["_id"], "lawyerId": None, "conversationId": None,
           "title": body.title, "legalArea": body.legalArea, "topic": body.topic, "facts": body.facts, "status": "submitted",
           "statusHistory": [{"status": "submitted", "note": "Case created", "byUserId": user["_id"], "at": t}],
           "checklist": [{"item": i.strip()[:160], "isAvailable": False} for i in body.checklist if len(i.strip()) > 1],
           "closedAt": None, "deletedAt": None, "createdAt": t, "updatedAt": t}
    try:
        doc["_id"] = db.cases.insert_one(doc).inserted_id
    except DuplicateKeyError:
        same = db.cases.find_one({"ownerId": user["_id"], "clientRequestId": body.clientRequestId}) if body.clientRequestId else None
        if not same:
            raise
        return out(same)
    audit(db, user, "case.create", "case", "case", doc["caseNumber"])
    return out(doc)


@router.get("")
def list_cases(p: Page = Depends(), status: str | None = Query(None), area: str | None = Query(None),
               user: dict = Depends(current_user), db: Database = Depends(get_db)):
    q = {**_scope(user, db), "deletedAt": None}
    if one_of(status, CASE_STATUS):
        q["status"] = status
    if area:
        if area not in LEGAL_AREAS:
            raise HTTPException(422, "Area must be property or family")
        q["legalArea"] = area
    total = db.cases.count_documents(q)
    rows = list(db.cases.aggregate([
        {"$match": q}, {"$sort": {"updatedAt": -1, "_id": 1}}, {"$skip": p.skip}, {"$limit": p.limit}, *NAMES, {"$project": {"facts": 0}}]))
    return paged(rows, total, p)


@router.get("/{ref}")
def get_case(ref: str, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    case = _get(db, user, ref)
    case = next(db.cases.aggregate([{"$match": {"_id": case["_id"]}}, *NAMES]))
    if user["role"] == "admin":
        case.pop("facts", None)          # what happened stays between the citizen and the lawyer
    return out(case)


# allowed moves: lawyer moves the case forward; the owner may close; admins (cases.view) only read
FLOW = {"submitted": {"under_review", "closed"}, "under_review": {"lawyer_assigned", "closed"}, "lawyer_assigned": {"in_progress", "closed"},
        "in_progress": {"resolved", "closed"}, "resolved": {"closed", "in_progress"}, "closed": set()}


@router.post("/{ref}/status")
def change_status(ref: str, body: StatusIn, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    if user["role"] == "admin":
        raise HTTPException(403, "Admins can view cases but not change them")
    must_be_approved(db, user)
    case = _get(db, user, ref)
    if body.status not in FLOW[case["status"]]:
        raise HTTPException(409, f"A case that is {case['status'].replace('_', ' ')} cannot move to {body.status.replace('_', ' ')}")
    if user["role"] == "citizen" and body.status != "closed":
        raise HTTPException(403, "Only your lawyer can move the case forward. You can close it.")
    t = now()
    entry = {"status": body.status, "note": body.note, "byUserId": user["_id"], "at": t}
    upd = {"$set": {"status": body.status, "updatedAt": t, **({"closedAt": t} if body.status == "closed" else {})}, "$push": {"statusHistory": entry}}
    if not db.cases.update_one({"_id": case["_id"], "status": case["status"]}, upd).modified_count:
        raise HTTPException(409, "The case was changed at the same moment. Reload the page and try again.")
    audit(db, user, "case.status", "case", "case", case["caseNumber"], {"from": case["status"], "to": body.status})
    if user["_id"] != case["ownerId"]:
        notify(db, case["ownerId"], "case_updates", f"Case status changed to {body.status.replace('_', ' ').title()}",
               f"{case['caseNumber']} · {case['title']}", f"/user/cases/{case['caseNumber']}")
    return out(db.cases.find_one({"_id": case["_id"]}))


class NoteIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


@router.get("/{ref}/notes")
def my_notes(ref: str, lp: dict = Depends(verified_lawyer), db: Database = Depends(get_db)):
    """The lawyer's private notes. The client never sees them."""
    case = _get(db, lp["user"], ref)
    return {"items": out(list(db.case_notes.find({"caseId": case["_id"], "lawyerId": lp["_id"]}).sort("createdAt", -1).limit(200)))}


@router.post("/{ref}/notes", status_code=201)
def add_note(ref: str, body: NoteIn, lp: dict = Depends(verified_lawyer), db: Database = Depends(get_db)):
    case = _get(db, lp["user"], ref)
    if not body.body.strip():
        raise HTTPException(422, "Write the note first")
    doc = {"caseId": case["_id"], "lawyerId": lp["_id"], "body": body.body.strip(), "createdAt": now()}
    doc["_id"] = db.case_notes.insert_one(doc).inserted_id
    return out(doc)


@router.put("/{ref}/checklist")
def set_checklist(ref: str, body: ChecklistIn, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    case = _get(db, user, ref)
    if user["_id"] != case["ownerId"]:
        raise HTTPException(403, "Only the case owner can change the checklist")
    items = [{"item": i.item.strip(), "isAvailable": i.isAvailable} for i in body.items if len(i.item.strip()) > 1]
    db.cases.update_one({"_id": case["_id"]}, {"$set": {"checklist": items, "updatedAt": now()}})
    return out(db.cases.find_one({"_id": case["_id"]}))
