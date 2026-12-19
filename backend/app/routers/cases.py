"""Cases: create, list, track, status updates (FR-25..FR-28, FR-33)."""
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from pymongo.database import Database

from ..db import get_db
from ..deps import citizen, current_user
from ..schema import CASE_STATUS, LEGAL_AREAS
from ..services.activity import audit, notify
from ..utils import Page, found, next_seq, now, oid, out, paged

router = APIRouter(prefix="/api/cases", tags=["cases"])
CASE_START = 2042          # the prototype's sample cases end at PK-2041


class CaseIn(BaseModel):
    title: str = Field(min_length=5, max_length=160)
    legalArea: str = Field(pattern="^(property|family)$")
    topic: str | None = Field(None, max_length=80)
    facts: str | None = Field(None, max_length=5000)
    checklist: list[str] = Field(default_factory=list, max_length=40)


class StatusIn(BaseModel):
    status: str
    note: str | None = Field(None, max_length=1000)


class ChecklistIn(BaseModel):
    items: list[dict] = Field(max_length=40)      # [{item, isAvailable}]


def _scope(user: dict, db: Database) -> dict:
    """Which cases this user may see. Admins need cases.view."""
    if user["role"] == "citizen":
        return {"ownerId": user["_id"]}
    if user["role"] == "lawyer":
        lp = db.lawyers.find_one({"userId": user["_id"]}, {"_id": 1})
        return {"lawyerId": lp["_id"] if lp else None}
    if "cases.view" in user["permissions"]:
        return {}
    raise HTTPException(403, "Your admin account does not have permission for this action. Ask the Super Admin.")


def _get(db: Database, user: dict, ref: str) -> dict:
    q = {"caseNumber": ref.upper()} if ref.upper().startswith("PK-") else {"_id": oid(ref, "Case")}
    return found(db.cases.find_one({**q, **_scope(user, db), "deletedAt": None}), "Case")


@router.post("", status_code=201)
def create_case(body: CaseIn, user: dict = Depends(citizen), db: Database = Depends(get_db)):
    t = now()
    doc = {"caseNumber": f"PK-{next_seq(db, 'case', CASE_START - 1)}", "ownerId": user["_id"], "lawyerId": None, "conversationId": None,
           "title": body.title.strip(), "legalArea": body.legalArea, "topic": body.topic, "facts": body.facts, "status": "submitted",
           "statusHistory": [{"status": "submitted", "note": "Case created", "byUserId": user["_id"], "at": t}],
           "checklist": [{"item": i.strip()[:160], "isAvailable": False} for i in body.checklist if i.strip()],
           "closedAt": None, "deletedAt": None, "createdAt": t, "updatedAt": t}
    doc["_id"] = db.cases.insert_one(doc).inserted_id
    audit(db, user, "case.create", "case", "case", doc["caseNumber"])
    return out(doc)


@router.get("")
def list_cases(p: Page = Depends(), status: str | None = Query(None), area: str | None = Query(None),
               user: dict = Depends(current_user), db: Database = Depends(get_db)):
    q = {**_scope(user, db), "deletedAt": None}
    if status:
        if status not in CASE_STATUS:
            raise HTTPException(422, "Unknown status")
        q["status"] = status
    if area:
        if area not in LEGAL_AREAS:
            raise HTTPException(422, "Area must be property or family")
        q["legalArea"] = area
    total = db.cases.count_documents(q)
    rows = list(db.cases.aggregate([
        {"$match": q}, {"$sort": {"updatedAt": -1}}, {"$skip": p.skip}, {"$limit": p.limit},
        {"$lookup": {"from": "lawyers", "localField": "lawyerId", "foreignField": "_id", "as": "lw", "pipeline": [{"$project": {"userId": 1}}]}},
        {"$lookup": {"from": "users", "localField": "lw.userId", "foreignField": "_id", "as": "lu", "pipeline": [{"$project": {"fullName": 1}}]}},
        {"$lookup": {"from": "users", "localField": "ownerId", "foreignField": "_id", "as": "ou", "pipeline": [{"$project": {"fullName": 1}}]}},
        {"$addFields": {"lawyerName": {"$first": "$lu.fullName"}, "ownerName": {"$first": "$ou.fullName"}}},
        {"$project": {"lw": 0, "lu": 0, "ou": 0, "facts": 0}},
    ]))
    return paged(rows, total, p)


@router.get("/{ref}")
def get_case(ref: str, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    return out(_get(db, user, ref))


# allowed moves: lawyer moves the case forward; the owner may close; admins (cases.view) only read
FLOW = {"submitted": {"under_review", "closed"}, "under_review": {"lawyer_assigned", "closed"}, "lawyer_assigned": {"in_progress", "closed"},
        "in_progress": {"resolved", "closed"}, "resolved": {"closed", "in_progress"}, "closed": set()}


@router.post("/{ref}/status")
def change_status(ref: str, body: StatusIn, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    if user["role"] == "admin":
        raise HTTPException(403, "Admins can view cases but not change them")
    case = _get(db, user, ref)
    if body.status not in FLOW[case["status"]]:
        raise HTTPException(409, f"A case that is {case['status'].replace('_', ' ')} cannot move to {body.status.replace('_', ' ')}")
    if user["role"] == "citizen" and body.status != "closed":
        raise HTTPException(403, "Only your lawyer can move the case forward. You can close it.")
    t = now()
    entry = {"status": body.status, "note": body.note, "byUserId": user["_id"], "at": t}
    upd = {"$set": {"status": body.status, "updatedAt": t, **({"closedAt": t} if body.status == "closed" else {})}, "$push": {"statusHistory": entry}}
    db.cases.update_one({"_id": case["_id"], "status": case["status"]}, upd)
    audit(db, user, "case.status", "case", "case", case["caseNumber"], {"from": case["status"], "to": body.status})
    if user["_id"] != case["ownerId"]:
        notify(db, case["ownerId"], "case_updates", f"Case status changed to {body.status.replace('_', ' ').title()}",
               f"{case['caseNumber']} · {case['title']}", f"/user/cases/{case['caseNumber']}")
    return out(db.cases.find_one({"_id": case["_id"]}))


@router.put("/{ref}/checklist")
def set_checklist(ref: str, body: ChecklistIn, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    case = _get(db, user, ref)
    if user["_id"] != case["ownerId"]:
        raise HTTPException(403, "Only the case owner can change the checklist")
    items = [{"item": str(i.get("item", "")).strip()[:160], "isAvailable": bool(i.get("isAvailable"))} for i in body.items if str(i.get("item", "")).strip()]
    db.cases.update_one({"_id": case["_id"]}, {"$set": {"checklist": items, "updatedAt": now()}})
    return out(db.cases.find_one({"_id": case["_id"]}))
