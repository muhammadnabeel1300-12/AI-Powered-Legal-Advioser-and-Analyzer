"""The signed-in user's own profile."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, field_validator
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..db import get_db
from ..deps import current_user
from ..security import check_password, rate_limit
from ..services.accounts import close_account
from ..services.activity import audit
from ..services.auth_service import clear_cookie, normalize_phone, public_user
from ..utils import now, out

router = APIRouter(prefix="/api/users", tags=["users"])


class ProfileIn(BaseModel):
    fullName: str | None = Field(None, min_length=2, max_length=100)
    city: str | None = Field(None, max_length=60)
    preferredLanguage: str | None = Field(None, pattern="^(en|ur)$")
    phone: str | None = None
    # "system" (security and account notices) cannot be switched off
    mutedCategories: list[Literal["case_updates", "lawyer_responses", "documents", "requests", "verification"]] | None = Field(None, max_length=5)

    @field_validator("phone")
    @classmethod
    def phone_ok(cls, v):
        if v in (None, ""):
            return None
        p = normalize_phone(v)
        if not p:
            raise ValueError("Enter a Pakistani mobile number, for example 0300 1234567.")
        return p


@router.patch("/me")
def update_me(body: ProfileIn, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    upd = body.model_dump(exclude_none=True)
    if not upd:
        raise HTTPException(422, "Nothing to change")
    if "mutedCategories" in upd:
        upd["mutedCategories"] = sorted(set(upd["mutedCategories"]))
    if "fullName" in upd:
        upd["fullName"] = " ".join(upd["fullName"].split())
        if len(upd["fullName"]) < 2:
            raise HTTPException(422, "Enter your full name.")
    if "phone" in upd and upd["phone"] != user.get("phone"):
        upd["phoneVerifiedAt"] = None
    try:
        db.users.update_one({"_id": user["_id"]}, {"$set": {**upd, "updatedAt": now()}})
    except DuplicateKeyError:
        raise HTTPException(409, "This phone number is used by another account")
    audit(db, user, "user.profile_update", "user", "user", user["_id"], {"fields": sorted(upd)})
    return public_user(db, db.users.find_one({"_id": user["_id"]}))


@router.get("/me/export")
def export_me(user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """Everything the platform stores about this person, as JSON (files are downloaded from My Documents)."""
    uid = user["_id"]
    lp = db.lawyers.find_one({"userId": uid})
    mine = {"lawyerId": lp["_id"]} if lp else {"citizenId": uid}
    convs = list(db.conversations.find({"participants": uid}, {"participants": 0}))
    return out({
        "exportedAt": now(), "profile": public_user(db, user),
        "cases": list(db.cases.find({"ownerId": uid, "deletedAt": None})),
        "documents": list(db.case_documents.find({"ownerId": uid, "deletedAt": None}, {"storage": 0, "sha256": 0})),
        "consultations": convs, "messages": list(db.messages.find({"conversationId": {"$in": [c["_id"] for c in convs]}}).sort("createdAt", 1)),
        "appointments": list(db.appointments.find(mine)),
        "payments": list(db.payments.find({"payeeLawyerId": lp["_id"]} if lp else {"payerId": uid})),
        "aiConversations": list(db.ai_sessions.find({"userId": uid})), "aiMessages": list(db.ai_messages.find({"userId": uid}, {"display": 0})),
        "complaints": list(db.complaints.find({"userId": uid}, {"handledBy": 0, "replies.byId": 0})),
        "notifications": list(db.notifications.find({"recipientId": uid})),
    })


class DeleteIn(BaseModel):
    password: str = Field(min_length=1, max_length=128)


@router.post("/me/delete", dependencies=[Depends(rate_limit("delete-me", 5, 600))])
def delete_me(body: DeleteIn, response: Response, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """Closes the caller's own account after a password check. Administrators are managed by the Super Admin."""
    if user["role"] == "admin":
        raise HTTPException(403, "Administrators are managed in Admin Management")
    if user.get("passwordSet") is False:
        raise HTTPException(400, "Choose a password first under Password and security, then delete the account with it.")
    if not check_password(body.password, user["passwordHash"]):
        raise HTTPException(400, "Your password is not correct.")
    audit(db, user, "user.delete_own_account", "user", "user", user["_id"])
    close_account(db, user)
    clear_cookie(response)
    return {"deleted": True}
