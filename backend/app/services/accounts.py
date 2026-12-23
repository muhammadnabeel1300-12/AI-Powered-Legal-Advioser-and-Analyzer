"""Closing an account (by its owner or an admin) without leaving anyone waiting on it. Records stay for the audit trail."""
from pymongo.database import Database

from ..utils import now
from .activity import notify
from .auth_service import revoke_all


def close_account(db: Database, user: dict) -> None:
    """Soft delete: hidden everywhere, signed out, open requests/chats closed, future appointments cancelled, cases released."""
    t = now()
    db.users.update_one({"_id": user["_id"]}, {"$set": {"status": "deactivated", "deletedAt": t, "updatedAt": t}})
    revoke_all(db, user["_id"])
    lp = db.lawyers.find_one({"userId": user["_id"]}) if user["role"] == "lawyer" else None
    side = "lawyer" if lp else "citizen"
    for c in db.conversations.find({"participants": user["_id"], "status": {"$in": ["pending", "accepted"]}}):
        to = "closed" if c["status"] == "accepted" else "declined" if lp else "cancelled"
        db.conversations.update_one({"_id": c["_id"], "status": c["status"]}, {"$set": {"status": to, "updatedAt": t}})
        for other in c["participants"]:
            if other != user["_id"]:
                notify(db, other, "lawyer_responses" if lp else "requests", "Consultation closed", f"The {side}'s account was closed.",
                       "/user/lawyers" if lp else "/lawyer/requests")
    who = {"lawyerId": lp["_id"]} if lp else {"citizenId": user["_id"]}
    db.appointments.update_many({**who, "status": {"$in": ["requested", "confirmed"]}, "scheduledAt": {"$gt": t}},
                                {"$set": {"status": "cancelled", "cancelledBy": user["_id"], "cancelReason": f"The {side}'s account was closed", "updatedAt": t}})
    if lp:
        db.cases.update_many({"lawyerId": lp["_id"], "status": {"$in": ["lawyer_assigned", "in_progress"]}},
                             {"$set": {"lawyerId": None, "conversationId": None, "status": "under_review", "updatedAt": t},
                              "$push": {"statusHistory": {"status": "under_review", "note": "The lawyer's account was closed. You can choose another lawyer.",
                                                          "byUserId": None, "at": t}}})
