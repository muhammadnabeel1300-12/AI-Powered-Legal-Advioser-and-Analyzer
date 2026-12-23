"""Appointments between a citizen and a lawyer with an accepted consultation (FR-34)."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..db import get_db
from ..deps import current_user, must_be_approved
from ..schema import APPT_MODE, APPT_STATUS
from ..services.activity import audit, notify
from ..utils import Page, found, now, oid, one_of, out, paged

router = APIRouter(prefix="/api/appointments", tags=["appointments"])


class AppointmentIn(BaseModel):
    conversationId: str
    scheduledAt: datetime
    durationMinutes: int = Field(30, ge=15, le=240)
    mode: str = Field("online")
    notes: str | None = Field(None, max_length=1000)


class StatusIn(BaseModel):
    status: str = Field(pattern="^(confirmed|completed|cancelled|no_show)$")
    reason: str | None = Field(None, max_length=500)


def _scope(db: Database, user: dict) -> dict:
    if user["role"] == "citizen":
        return {"citizenId": user["_id"]}
    if user["role"] == "lawyer":
        lp = db.lawyers.find_one({"userId": user["_id"]}, {"_id": 1})
        return {"lawyerId": lp["_id"] if lp else None}
    raise HTTPException(403, "Appointments belong to citizens and lawyers")


@router.post("", status_code=201)
def book(body: AppointmentIn, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    if body.mode not in APPT_MODE:
        raise HTTPException(422, "Mode must be online, in person or phone")
    must_be_approved(db, user)
    conv = found(db.conversations.find_one({"_id": oid(body.conversationId, "Consultation"), "participants": user["_id"], "status": "accepted"}),
                 "Accepted consultation")
    when = body.scheduledAt if body.scheduledAt.tzinfo else body.scheduledAt.replace(tzinfo=timezone.utc)
    if when < now() + timedelta(minutes=30):
        raise HTTPException(422, "Choose a time at least 30 minutes from now")
    if when > now() + timedelta(days=180):
        raise HTTPException(422, "Choose a time within the next 6 months")
    when = when.replace(second=0, microsecond=0)
    t = now()
    by_lawyer = user["role"] == "lawyer"
    doc = {"lawyerId": conv["lawyerId"], "citizenId": conv["citizenId"], "caseId": conv.get("caseId"), "conversationId": conv["_id"],
           "scheduledAt": when, "durationMinutes": body.durationMinutes, "mode": body.mode,
           "status": "confirmed" if by_lawyer else "requested", "notes": body.notes, "cancelledBy": None, "cancelReason": None,
           "createdAt": t, "updatedAt": t}
    try:
        doc["_id"] = db.appointments.insert_one(doc).inserted_id
    except DuplicateKeyError:
        raise HTTPException(409, "The lawyer already has an appointment at this time. Choose another time.")
    other = conv["citizenId"] if by_lawyer else next(p for p in conv["participants"] if p != user["_id"])
    notify(db, other, "lawyer_responses" if by_lawyer else "requests", "Appointment " + ("scheduled" if by_lawyer else "requested"),
           f"{when:%a %d %b %Y, %H:%M} UTC, {body.mode.replace('_', ' ')}", "/user/appointments" if by_lawyer else "/lawyer/appointments")
    audit(db, user, "appointment.create", "appointment", "appointment", doc["_id"])
    return out(doc)


@router.get("")
def list_appointments(p: Page = Depends(), frm: datetime | None = Query(None, alias="from"), to: datetime | None = Query(None),
                      status: str | None = None, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    q = _scope(db, user)
    if frm or to:
        q["scheduledAt"] = {**({"$gte": frm} if frm else {}), **({"$lt": to} if to else {})}
    if one_of(status, APPT_STATUS):
        q["status"] = status
    rows = list(db.appointments.aggregate([
        {"$match": q}, {"$sort": {"scheduledAt": 1}}, {"$skip": p.skip}, {"$limit": p.limit},
        {"$lookup": {"from": "users", "localField": "citizenId", "foreignField": "_id", "as": "c", "pipeline": [{"$project": {"fullName": 1}}]}},
        {"$lookup": {"from": "lawyers", "localField": "lawyerId", "foreignField": "_id", "as": "l", "pipeline": [{"$project": {"userId": 1}}]}},
        {"$lookup": {"from": "users", "localField": "l.userId", "foreignField": "_id", "as": "lu", "pipeline": [{"$project": {"fullName": 1}}]}},
        {"$addFields": {"citizenName": {"$first": "$c.fullName"}, "lawyerName": {"$first": "$lu.fullName"}}},
        {"$project": {"c": 0, "l": 0, "lu": 0}},
    ]))
    return paged(rows, db.appointments.count_documents(q), p)


ALLOWED = {"requested": {"confirmed", "cancelled"}, "confirmed": {"completed", "cancelled", "no_show"}}


@router.patch("/{appt_id}")
def change_status(appt_id: str, body: StatusIn, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    appt = found(db.appointments.find_one({"_id": oid(appt_id, "Appointment"), **_scope(db, user)}), "Appointment")
    if body.status != "cancelled":
        must_be_approved(db, user)
    if body.status not in ALLOWED.get(appt["status"], set()):
        raise HTTPException(409, f"An appointment that is {appt['status']} cannot become {body.status}")
    if user["role"] == "citizen" and body.status != "cancelled":
        raise HTTPException(403, "Only the lawyer can confirm or complete an appointment")
    upd = {"status": body.status, "updatedAt": now()}
    if body.status == "cancelled":
        upd |= {"cancelledBy": user["_id"], "cancelReason": body.reason}
    if not db.appointments.update_one({"_id": appt["_id"], "status": appt["status"]}, {"$set": upd}).modified_count:
        raise HTTPException(409, "The appointment was changed at the same moment. Reload the page and try again.")
    lp = db.lawyers.find_one({"_id": appt["lawyerId"]}, {"userId": 1})
    other = lp["userId"] if user["role"] == "citizen" else appt["citizenId"]
    notify(db, other, "requests" if user["role"] == "citizen" else "lawyer_responses", f"Appointment {body.status.replace('_', ' ')}",
           f"{appt['scheduledAt']:%a %d %b %Y, %H:%M} UTC" + (f". Reason: {body.reason}" if body.reason else ""),
           "/lawyer/appointments" if user["role"] == "citizen" else "/user/appointments")
    audit(db, user, f"appointment.{body.status}", "appointment", "appointment", appt["_id"])
    return out(db.appointments.find_one({"_id": appt["_id"]}))
