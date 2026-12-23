"""Reviews after a consultation (FR-12). The lawyer's rating is recalculated from visible reviews."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..db import get_db
from ..deps import citizen, lawyer_profile, require_permission
from ..services.activity import audit, notify
from ..utils import Page, found, now, oid, out, paged

router = APIRouter(prefix="/api/reviews", tags=["reviews"])


class ReviewIn(BaseModel):
    conversationId: str
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(None, max_length=1000)


class HideIn(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


def recalc(db: Database, lawyer_id):
    agg = list(db.reviews.aggregate([{"$match": {"lawyerId": lawyer_id, "isHidden": False}},
                                     {"$group": {"_id": None, "avg": {"$avg": "$rating"}, "n": {"$sum": 1}}}]))
    avg, n = (round(agg[0]["avg"], 2), agg[0]["n"]) if agg else (0.0, 0)
    db.lawyers.update_one({"_id": lawyer_id}, {"$set": {"ratingAvg": float(avg), "reviewCount": n, "updatedAt": now()}})


@router.post("", status_code=201)
def add_review(body: ReviewIn, user: dict = Depends(citizen), db: Database = Depends(get_db)):
    conv = found(db.conversations.find_one({"_id": oid(body.conversationId, "Consultation"), "citizenId": user["_id"],
                                            "status": {"$in": ["accepted", "closed"]}}), "Consultation")
    t = now()
    doc = {"lawyerId": conv["lawyerId"], "citizenId": user["_id"], "conversationId": conv["_id"], "rating": body.rating,
           "comment": (body.comment or "").strip() or None, "isHidden": False, "hiddenBy": None, "hiddenReason": None, "createdAt": t, "updatedAt": t}
    try:
        doc["_id"] = db.reviews.insert_one(doc).inserted_id
    except DuplicateKeyError:
        raise HTTPException(409, "You have already reviewed this consultation")
    recalc(db, conv["lawyerId"])
    lp = db.lawyers.find_one({"_id": conv["lawyerId"]}, {"userId": 1})
    notify(db, lp["userId"], "system", "New review received", f"A client rated you {body.rating} star{'s' if body.rating > 1 else ''}.", "/lawyer/reviews")
    return out(doc)


@router.get("/me")
def my_reviews(p: Page = Depends(), lp: dict = Depends(lawyer_profile), db: Database = Depends(get_db)):
    q = {"lawyerId": lp["_id"], "isHidden": False}
    return paged(db.reviews.find(q, {"citizenId": 0}).sort("createdAt", -1).skip(p.skip).limit(p.limit), db.reviews.count_documents(q), p)


@router.post("/{rid}/hide")
def hide(rid: str, body: HideIn, admin: dict = Depends(require_permission("moderation.remove")), db: Database = Depends(get_db)):
    rv = found(db.reviews.find_one({"_id": oid(rid, "Review")}), "Review")
    if rv["isHidden"]:
        raise HTTPException(409, "This review is already removed")
    db.reviews.update_one({"_id": rv["_id"]}, {"$set": {"isHidden": True, "hiddenBy": admin["_id"], "hiddenReason": body.reason, "updatedAt": now()}})
    recalc(db, rv["lawyerId"])
    audit(db, admin, "review.hide", "admin", "review", rv["_id"], {"reason": body.reason})
    return {"hidden": True}
