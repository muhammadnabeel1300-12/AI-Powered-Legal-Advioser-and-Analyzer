"""Complaints and problems reported by citizens and lawyers, answered by administrators."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from pymongo.database import Database

from ..db import get_db
from ..deps import current_user, require_permission
from ..schema import COMPLAINT_KINDS, COMPLAINT_STATUS
from ..security import take
from ..services.activity import audit, notify, notify_admins
from ..utils import Page, found, next_seq, now, oid, one_of, out, paged

router = APIRouter(tags=["complaints"])
OPEN = ["open", "in_progress"]


class ComplaintIn(BaseModel):
    kind: str
    subject: str = Field(min_length=5, max_length=120)
    body: str = Field(min_length=15, max_length=3000)
    lawyerId: str | None = None                # only a lawyer this citizen has a request with

    @field_validator("subject", "body")
    @classmethod
    def trimmed(cls, v, info):
        v = v.strip()
        if len(v) < (5 if info.field_name == "subject" else 15):
            raise ValueError("Please write a little more.")
        return v


class ReplyIn(BaseModel):
    text: str = Field(min_length=2, max_length=3000)


class HandleIn(BaseModel):
    status: str | None = None
    reply: str | None = Field(None, min_length=2, max_length=3000)


def _mine(db: Database, user: dict, cid: str) -> dict:
    return found(db.complaints.find_one({"_id": oid(cid, "Complaint"), "userId": user["_id"]}), "Complaint")


def _show(c: dict) -> dict:
    """What the person who complained sees: never the name of the administrator."""
    return out({**{k: v for k, v in c.items() if k != "handledBy"}, "replies": [{"from": r["from"], "text": r["text"], "at": r["at"]} for r in c["replies"]]})


@router.post("/api/complaints", status_code=201)
def create(body: ComplaintIn, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    if user["role"] == "admin":
        raise HTTPException(403, "Administrators answer complaints; they do not send them.")
    if body.kind not in COMPLAINT_KINDS:
        raise HTTPException(422, "Choose what the complaint is about.")
    lawyer = None
    if body.lawyerId:
        lawyer = oid(body.lawyerId, "Lawyer")
        if not db.conversations.find_one({"citizenId": user["_id"], "lawyerId": lawyer}, {"_id": 1}):
            raise HTTPException(422, "You can only complain about a lawyer you sent a request to.")
    if not take(db, f"complaint:{user['_id']}", 5, 86400):
        raise HTTPException(429, "You sent five complaints today. Add a message to one of them, or try again tomorrow.")
    t = now()
    c = {"number": f"CP-{next_seq(db, 'complaints', 1000)}", "userId": user["_id"], "userRole": user["role"], "kind": body.kind, "lawyerId": lawyer,
         "subject": body.subject, "body": body.body, "status": "open", "replies": [], "handledBy": None, "closedAt": None, "createdAt": t, "updatedAt": t}
    c["_id"] = db.complaints.insert_one(c).inserted_id
    audit(db, user, "complaint.create", "system", "complaint", c["_id"], {"number": c["number"], "kind": body.kind})
    notify_admins(db, "complaints.view", "system", f"New complaint {c['number']}", body.subject, "/admin/complaints")
    return _show(c)


@router.get("/api/complaints")
def mine(p: Page = Depends(), user: dict = Depends(current_user), db: Database = Depends(get_db)):
    q = {"userId": user["_id"]}
    return paged([_show(c) for c in db.complaints.find(q).sort("createdAt", -1).skip(p.skip).limit(p.limit)], db.complaints.count_documents(q), p)


@router.post("/api/complaints/{cid}/replies", status_code=201)
def reply(cid: str, body: ReplyIn, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """The person adds something. A complaint that was marked solved opens again."""
    c = _mine(db, user, cid)
    if c["status"] == "closed":
        raise HTTPException(409, "This complaint is closed. Please send a new one.")
    if not body.text.strip():
        raise HTTPException(422, "Write a message.")
    if len(c["replies"]) >= 100 or not take(db, f"complaint-reply:{user['_id']}", 30, 3600):
        raise HTTPException(429, "Too many messages. Please try again later.")
    t = now()
    status = "in_progress" if c["status"] == "resolved" else c["status"]
    db.complaints.update_one({"_id": c["_id"]}, {"$push": {"replies": {"from": "user", "byId": user["_id"], "text": body.text.strip(), "at": t}}, "$set": {"status": status, "closedAt": None, "updatedAt": t}})
    notify_admins(db, "complaints.view", "system", f"New message on {c['number']}", body.text.strip()[:140], "/admin/complaints")
    return _show(db.complaints.find_one({"_id": c["_id"]}))


# ---------------------------------------------------------------- administrators
@router.get("/api/admin/complaints")
def all_complaints(p: Page = Depends(), status: str | None = None, _: dict = Depends(require_permission("complaints.view")), db: Database = Depends(get_db)):
    q = {"status": one_of(status, COMPLAINT_STATUS)} if status else {}
    rows = list(db.complaints.find(q).sort("createdAt", -1).skip(p.skip).limit(p.limit))
    people = {u["_id"]: u for u in db.users.find({"_id": {"$in": [i for c in rows for i in [c["userId"], c["handledBy"], *[r["byId"] for r in c["replies"]]] if i]}}, {"fullName": 1, "email": 1})}
    lawyers = {x["_id"]: x["userId"] for x in db.lawyers.find({"_id": {"$in": [c["lawyerId"] for c in rows if c["lawyerId"]]}}, {"userId": 1})}
    people |= {u["_id"]: u for u in db.users.find({"_id": {"$in": list(lawyers.values())}}, {"fullName": 1, "email": 1})}
    name = lambda i: people.get(i, {}).get("fullName")                                          # noqa: E731
    items = [{**c, "userName": name(c["userId"]), "userEmail": people.get(c["userId"], {}).get("email"), "lawyerName": name(lawyers.get(c["lawyerId"])), "handledByName": name(c["handledBy"]),
              "replies": [{**r, "byName": name(r["byId"])} for r in c["replies"]]} for c in rows]
    counts = {r["_id"]: r["n"] for r in db.complaints.aggregate([{"$group": {"_id": "$status", "n": {"$sum": 1}}}])}
    return {**paged(items, db.complaints.count_documents(q), p), "counts": counts}


@router.patch("/api/admin/complaints/{cid}")
def handle(cid: str, body: HandleIn, admin: dict = Depends(require_permission("complaints.manage")), db: Database = Depends(get_db)):
    c = found(db.complaints.find_one({"_id": oid(cid, "Complaint")}), "Complaint")
    if not body.status and not (body.reply or "").strip():
        raise HTTPException(422, "Write a reply or choose a status.")
    status = one_of(body.status, COMPLAINT_STATUS) or ("in_progress" if c["status"] == "open" else c["status"])
    t = now()
    change = {"$set": {"status": status, "handledBy": admin["_id"], "closedAt": None if status in OPEN else c["closedAt"] or t, "updatedAt": t}}
    if (body.reply or "").strip():
        change["$push"] = {"replies": {"from": "admin", "byId": admin["_id"], "text": body.reply.strip(), "at": t}}
    db.complaints.update_one({"_id": c["_id"]}, change)
    audit(db, admin, "complaint.handle", "admin", "complaint", c["_id"], {"number": c["number"], "from": c["status"], "to": status, "replied": "$push" in change})
    portal = "lawyer" if c["userRole"] == "lawyer" else "user"
    if "$push" in change or status != c["status"]:
        notify(db, c["userId"], "system", f"Your complaint {c['number']} was updated", body.reply or f"New status: {status.replace('_', ' ')}", f"/{portal}/complaints")
    return out(db.complaints.find_one({"_id": c["_id"]}))
