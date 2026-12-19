"""The signed-in user's own profile."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..db import get_db
from ..deps import current_user
from ..services.auth_service import normalize_phone, public_user
from ..services.activity import audit
from ..utils import now

router = APIRouter(prefix="/api/users", tags=["users"])


class ProfileIn(BaseModel):
    fullName: str | None = Field(None, min_length=2, max_length=100)
    city: str | None = Field(None, max_length=60)
    preferredLanguage: str | None = Field(None, pattern="^(en|ur)$")
    phone: str | None = None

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
    if "phone" in upd and upd["phone"] != user.get("phone"):
        upd["phoneVerifiedAt"] = None
    try:
        db.users.update_one({"_id": user["_id"]}, {"$set": {**upd, "updatedAt": now()}})
    except DuplicateKeyError:
        raise HTTPException(409, "This phone number is used by another account")
    audit(db, user, "user.profile_update", "user", "user", user["_id"], {"fields": sorted(upd)})
    return public_user(db, db.users.find_one({"_id": user["_id"]}))
