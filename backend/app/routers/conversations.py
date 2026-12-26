"""Consultation requests and the private chat (FR-09..FR-11, FR-24, FR-32).
Pending -> accepted (chat opens) | declined | cancelled; accepted -> closed. Messages only while accepted."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..db import get_db
from ..deps import citizen, current_user, must_be_approved, verified_lawyer
from ..schema import APPT_MODE, CONV_SOURCE, CONV_STATUS, SHARE_ITEMS
from ..services.activity import audit, notify
from ..utils import Page, found, now, oid, one_of, out, paged
from .lawyers import LISTED

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


class RequestIn(BaseModel):
    lawyerId: str
    problem: str = Field(min_length=15, max_length=2000)
    source: str = Field("find_lawyer")
    caseId: str | None = None
    sharedItems: list[str] = Field(default_factory=lambda: ["case_summary"], max_length=4)
    preferredMode: str | None = None
    preferredTime: str | None = Field(None, max_length=80)


class MessageIn(BaseModel):
    body: str = Field("", max_length=4000)
    documentIds: list[str] = Field(default_factory=list, max_length=5)


class ReasonIn(BaseModel):
    reason: str | None = Field(None, max_length=500)


def _mine(db: Database, user: dict, conv_id: str) -> dict:
    return found(db.conversations.find_one({"_id": oid(conv_id, "Conversation"), "participants": user["_id"]}), "Conversation")


def _citizen_card(conv: dict, u: dict) -> dict:
    """What the lawyer sees of the citizen. City and contact details only with the citizen's consent, and only while the chat is open."""
    card = {"memberSince": u.get("createdAt")}
    consent = conv["consent"]
    if conv["status"] == "accepted" and "contact_details" in consent["sharedItems"] and not consent.get("revokedAt"):
        card |= {"city": u.get("city"), "email": u.get("email"), "phone": u.get("phone")}
    return card


def _read_state(db: Database, rows: list[dict], me) -> list[dict]:
    """unread: messages waiting for this person. seenAt: the newest of this person's own messages that the other one has read."""
    mine = {"$eq": ["$senderId", me]}
    read = {"$gt": ["$readAt", None]}
    state = {x["_id"]: x for x in db.messages.aggregate([
        {"$match": {"conversationId": {"$in": [r["_id"] for r in rows]}}},
        {"$group": {"_id": "$conversationId", "unread": {"$sum": {"$cond": [{"$or": [mine, read]}, 0, 1]}},
                    "seenAt": {"$max": {"$cond": [{"$and": [mine, read]}, "$createdAt", None]}}}}])}
    for r in rows:
        r["unread"], r["seenAt"] = state.get(r["_id"], {}).get("unread", 0), state.get(r["_id"], {}).get("seenAt")
    return rows


def _decorate(db: Database, rows: list[dict]) -> list[dict]:
    """Add names (citizen, lawyer) and the lawyer card without copying them into every conversation."""
    users = {u["_id"]: u for u in db.users.find({"_id": {"$in": list({p for r in rows for p in r["participants"]})}}, {"fullName": 1, "city": 1, "email": 1, "phone": 1, "createdAt": 1})}
    lawyers = {lp["_id"]: lp for lp in db.lawyers.find({"_id": {"$in": [r["lawyerId"] for r in rows]}},
                                                       {"userId": 1, "specialization": 1, "city": 1, "experienceYears": 1, "consultationFee": 1, "ratingAvg": 1, "barCouncil": 1})}
    cases = {c["_id"]: c["caseNumber"] for c in db.cases.find({"_id": {"$in": [r["caseId"] for r in rows if r.get("caseId")]}}, {"caseNumber": 1})}
    reviewed = {x["conversationId"] for x in db.reviews.find({"conversationId": {"$in": [r["_id"] for r in rows]}}, {"conversationId": 1})}
    for r in rows:
        lp = lawyers.get(r["lawyerId"], {})
        r["reviewed"] = r["_id"] in reviewed
        r["caseNumber"] = cases.get(r.get("caseId"))
        r["citizenName"] = users.get(r["citizenId"], {}).get("fullName")
        r["citizen"] = _citizen_card(r, users.get(r["citizenId"], {}))
        r["lawyer"] = {**lp, "fullName": users.get(lp.get("userId"), {}).get("fullName")}
    return rows


@router.post("", status_code=201)
def request_consultation(body: RequestIn, user: dict = Depends(citizen), db: Database = Depends(get_db)):
    if body.source not in CONV_SOURCE or any(i not in SHARE_ITEMS for i in body.sharedItems) or (body.preferredMode and body.preferredMode not in APPT_MODE):
        raise HTTPException(422, "Check the request details")
    lp = found(db.lawyers.find_one({"_id": oid(body.lawyerId, "Lawyer"), **LISTED}), "Lawyer")
    found(db.users.find_one({"_id": lp["userId"], "status": "active", "deletedAt": None}, {"_id": 1}), "Lawyer")
    if lp.get("acceptingRequests") is False:
        raise HTTPException(409, "This lawyer is not taking new requests at the moment. Please choose another lawyer.")
    case_id = None
    if body.caseId:
        c = db.cases.find_one({"ownerId": user["_id"], "deletedAt": None, "$or": [{"caseNumber": body.caseId.upper()}] + ([{"_id": oid(body.caseId)}] if len(body.caseId) == 24 else [])})
        case_id = found(c, "Case")["_id"]
    t = now()
    doc = {"citizenId": user["_id"], "lawyerId": lp["_id"], "participants": [user["_id"], lp["userId"]], "status": "pending",
           "problem": body.problem.strip(), "source": body.source, "caseId": case_id, "preferredMode": body.preferredMode,
           "preferredTime": body.preferredTime, "consent": {"sharedItems": sorted(set(body.sharedItems)), "grantedAt": t, "revokedAt": None},
           "declineReason": None, "acceptedAt": None, "lastMessageAt": None, "createdAt": t, "updatedAt": t}
    try:
        doc["_id"] = db.conversations.insert_one(doc).inserted_id
    except DuplicateKeyError:
        raise HTTPException(409, "You already have an open request with this lawyer.")
    notify(db, lp["userId"], "requests", "New consultation request", f"{user['fullName']}: {body.problem[:120]}", f"/lawyer/messages?c={doc['_id']}")
    audit(db, user, "conversation.request", "conversation", "conversation", doc["_id"], {"lawyerId": str(lp["_id"])})
    return out(_decorate(db, [doc])[0])


@router.get("")
def my_conversations(p: Page = Depends(), status: str | None = None, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    q: dict = {"participants": user["_id"]}
    if one_of(status, CONV_STATUS):
        q["status"] = status
    rows = list(db.conversations.find(q).sort([("updatedAt", -1), ("_id", 1)]).skip(p.skip).limit(p.limit))
    return paged(_read_state(db, _decorate(db, rows), user["_id"]), db.conversations.count_documents(q), p)


@router.get("/{conv_id}")
def get_conversation(conv_id: str, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """The conversation with its newest 500 messages. Reading it here marks nothing as read: the page says so with /read."""
    conv = _read_state(db, _decorate(db, [_mine(db, user, conv_id)]), user["_id"])[0]
    msgs = list(db.messages.find({"conversationId": conv["_id"]}).sort([("createdAt", -1), ("_id", -1)]).limit(500))[::-1]
    return {**out(conv), "messages": out(msgs)}


@router.post("/{conv_id}/read")
def mark_read(conv_id: str, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """The person has the chat open: the other one's messages and the notifications about this chat are read."""
    conv = _mine(db, user, conv_id)
    t = now()
    n = db.messages.update_many({"conversationId": conv["_id"], "senderId": {"$ne": user["_id"]}, "readAt": None}, {"$set": {"readAt": t}}).modified_count
    portal = "user" if user["role"] == "citizen" else "lawyer"
    db.notifications.update_many({"recipientId": user["_id"], "readAt": None, "link": f"/{portal}/messages?c={conv['_id']}"}, {"$set": {"readAt": t}})
    return {"read": n}


def _transition(db: Database, conv: dict, frm: list[str], to: dict, actor: dict, action: str):
    res = db.conversations.update_one({"_id": conv["_id"], "status": {"$in": frm}}, {"$set": {**to, "updatedAt": now()}})
    if not res.modified_count:
        raise HTTPException(409, f"This request is already {conv['status']}")
    audit(db, actor, action, "conversation", "conversation", conv["_id"], {"to": to.get("status")})


@router.post("/{conv_id}/accept")
def accept(conv_id: str, lp: dict = Depends(verified_lawyer), db: Database = Depends(get_db)):
    conv = found(db.conversations.find_one({"_id": oid(conv_id, "Conversation"), "lawyerId": lp["_id"]}), "Conversation")
    t = now()
    _transition(db, conv, ["pending"], {"status": "accepted", "acceptedAt": t, "lastMessageAt": t}, lp["user"], "conversation.accept")
    db.messages.insert_one({"conversationId": conv["_id"], "senderId": lp["userId"], "body": "Assalam o Alaikum. I have accepted your request and read your summary. You can share any documents here.",
                            "attachments": [], "readAt": None, "createdAt": t})
    if conv.get("caseId"):        # the case gets its lawyer
        db.cases.update_one({"_id": conv["caseId"], "lawyerId": None, "status": {"$in": ["submitted", "under_review"]}},
                            {"$set": {"lawyerId": lp["_id"], "conversationId": conv["_id"], "status": "lawyer_assigned", "updatedAt": t},
                             "$push": {"statusHistory": {"status": "lawyer_assigned", "note": "Lawyer accepted the consultation", "byUserId": lp["userId"], "at": t}}})
    notify(db, conv["citizenId"], "lawyer_responses", f"{lp['user']['fullName']} accepted your request", "You can now chat and share documents.",
           f"/user/messages?c={conv['_id']}")
    return get_conversation(conv_id, lp["user"], db)


@router.post("/{conv_id}/decline")
def decline(conv_id: str, body: ReasonIn, lp: dict = Depends(verified_lawyer), db: Database = Depends(get_db)):
    conv = found(db.conversations.find_one({"_id": oid(conv_id, "Conversation"), "lawyerId": lp["_id"]}), "Conversation")
    _transition(db, conv, ["pending"], {"status": "declined", "declineReason": body.reason}, lp["user"], "conversation.decline")
    notify(db, conv["citizenId"], "lawyer_responses", f"{lp['user']['fullName']} declined your request", body.reason or "You can ask another verified lawyer.", f"/user/messages?c={conv['_id']}")
    return {"status": "declined"}


@router.post("/{conv_id}/cancel")
def cancel(conv_id: str, user: dict = Depends(citizen), db: Database = Depends(get_db)):
    conv = _mine(db, user, conv_id)
    _transition(db, conv, ["pending"], {"status": "cancelled"}, user, "conversation.cancel")
    return {"status": "cancelled"}


@router.post("/{conv_id}/close")
def close(conv_id: str, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    conv = _mine(db, user, conv_id)
    _transition(db, conv, ["accepted"], {"status": "closed"}, user, "conversation.close")
    return {"status": "closed"}


@router.post("/{conv_id}/consent/revoke")
def revoke_consent(conv_id: str, user: dict = Depends(citizen), db: Database = Depends(get_db)):
    """FR-10: the lawyer immediately loses access to shared documents."""
    conv = _mine(db, user, conv_id)
    db.conversations.update_one({"_id": conv["_id"]}, {"$set": {"consent.revokedAt": now(), "updatedAt": now()}})
    audit(db, user, "conversation.consent_revoke", "conversation", "conversation", conv["_id"])
    return {"revoked": True}


@router.post("/{conv_id}/consent/grant")
def grant_consent(conv_id: str, user: dict = Depends(citizen), db: Database = Depends(get_db)):
    """The citizen shares again after stopping."""
    conv = _mine(db, user, conv_id)
    if conv["status"] != "accepted":
        raise HTTPException(409, "You can share only while the consultation is open")
    db.conversations.update_one({"_id": conv["_id"]}, {"$set": {"consent.revokedAt": None, "consent.grantedAt": now(), "updatedAt": now()}})
    audit(db, user, "conversation.consent_grant", "conversation", "conversation", conv["_id"])
    return {"revoked": False}


@router.post("/{conv_id}/messages", status_code=201)
def send_message(conv_id: str, body: MessageIn, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    must_be_approved(db, user)
    conv = _mine(db, user, conv_id)
    if conv["status"] != "accepted":
        raise HTTPException(409, "Messages open after the lawyer accepts your request.")
    if not body.body.strip() and not body.documentIds:
        raise HTTPException(422, "Write a message or attach a document")
    t = now()
    attachments = []
    for d in body.documentIds:
        doc = found(db.case_documents.find_one({"_id": oid(d, "Document"), "ownerId": user["_id"], "deletedAt": None}), "Document")
        other = next(p for p in conv["participants"] if p != user["_id"])
        if user["role"] == "citizen" and conv["consent"].get("revokedAt"):
            raise HTTPException(409, "You stopped sharing with this lawyer. Give consent again to share documents.")
        db.case_documents.update_one({"_id": doc["_id"], "sharedWith.conversationId": {"$ne": conv["_id"]}},
                                     {"$push": {"sharedWith": {"conversationId": conv["_id"], "userId": other, "sharedAt": t}}, "$set": {"updatedAt": t}})
        attachments.append({"documentId": doc["_id"], "fileName": doc["fileName"]})
    msg = {"conversationId": conv["_id"], "senderId": user["_id"], "body": body.body.strip(), "attachments": attachments, "readAt": None, "createdAt": t}
    msg["_id"] = db.messages.insert_one(msg).inserted_id
    db.conversations.update_one({"_id": conv["_id"]}, {"$set": {"lastMessageAt": t, "updatedAt": t}})
    other = next(p for p in conv["participants"] if p != user["_id"])
    link = f"/lawyer/messages?c={conv['_id']}" if user["role"] == "citizen" else f"/user/messages?c={conv['_id']}"
    cat = "documents" if attachments else ("lawyer_responses" if user["role"] == "lawyer" else "requests")
    notify(db, other, cat, f"New message from {user['fullName']}", (body.body or "Shared a document privately")[:140], link)
    if attachments:
        for a in attachments:
            audit(db, user, "document.share", "document", "document", a["documentId"], {"conversationId": str(conv["_id"])})
    return out(msg)
