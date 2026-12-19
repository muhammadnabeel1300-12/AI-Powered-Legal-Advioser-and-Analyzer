"""Find a Lawyer (verified only), public profiles, and the lawyer's own profile (FR-07, FR-08, FR-30, FR-31)."""
import re

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from pymongo.database import Database

from ..db import get_db
from ..deps import current_user, lawyer_profile
from ..schema import LEGAL_AREAS
from ..services.activity import audit
from ..utils import Page, found, now, oid, out, paged

router = APIRouter(prefix="/api/lawyers", tags=["lawyers"])

PUBLIC = {"userId": 1, "barCouncil": 1, "enrolmentNo": 1, "practiceAreas": 1, "specialization": 1, "experienceYears": 1, "city": 1,
          "languages": 1, "consultationFee": 1, "feeRange": 1, "bio": 1, "ratingAvg": 1, "reviewCount": 1, "verificationStatus": 1,
          "verifiedAt": 1, "createdAt": 1}


def with_names(db: Database, match: dict, sort: list, skip: int = 0, limit: int = 50) -> list[dict]:
    """Lawyer profiles + the name from users ($lookup), so the name is stored once."""
    pipe = [{"$match": match}, {"$sort": dict(sort)}, {"$skip": skip}, {"$limit": limit},
            {"$lookup": {"from": "users", "localField": "userId", "foreignField": "_id", "as": "u",
                         "pipeline": [{"$project": {"fullName": 1, "status": 1}}]}},
            {"$unwind": "$u"}, {"$match": {"u.status": {"$ne": "deactivated"}}},
            {"$addFields": {"fullName": "$u.fullName"}}, {"$project": {**PUBLIC, "fullName": 1}}]
    return list(db.lawyers.aggregate(pipe))


@router.get("")
def list_lawyers(p: Page = Depends(), city: str | None = Query(None, max_length=60), area: str | None = Query(None),
                 q: str | None = Query(None, max_length=80), sort: str = Query("rating", pattern="^(rating|experience|fee)$"),
                 _: dict = Depends(current_user), db: Database = Depends(get_db)):
    match: dict = {"verificationStatus": "approved"}
    if city and city.lower() != "all":
        match["city"] = re.compile(f"^{re.escape(city)}$", re.I)
    if area:
        if area not in LEGAL_AREAS:
            raise HTTPException(422, "Area must be property or family")
        match["practiceAreas"] = area
    if q:
        ids = [u["_id"] for u in db.users.find({"role": "lawyer", "fullName": re.compile(re.escape(q), re.I)}, {"_id": 1}).limit(200)]
        match["$or"] = [{"userId": {"$in": ids}}, {"specialization": re.compile(re.escape(q), re.I)}]
    order = {"rating": [("ratingAvg", -1), ("reviewCount", -1)], "experience": [("experienceYears", -1)], "fee": [("consultationFee.amount", 1)]}[sort]
    total = db.lawyers.count_documents(match)
    return paged(with_names(db, match, order + [("_id", 1)], p.skip, p.limit), total, p)


@router.get("/me")
def my_profile(lp: dict = Depends(lawyer_profile), db: Database = Depends(get_db)):
    lp.pop("user", None)
    latest = db.lawyer_verifications.find_one({"lawyerId": lp["_id"]}, sort=[("createdAt", -1)])
    return {**out(lp), "verification": out(latest)}


class ProfileIn(BaseModel):
    city: str | None = Field(None, min_length=2, max_length=60)
    experienceYears: int | None = Field(None, ge=0, le=70)
    languages: list[str] | None = Field(None, max_length=8)
    consultationFee: int | None = Field(None, ge=0, le=1_000_000)
    bio: str | None = Field(None, max_length=1500)
    practiceAreas: list[str] | None = Field(None, min_length=1, max_length=2)

    @field_validator("practiceAreas")
    @classmethod
    def areas(cls, v):
        if v is not None and any(a not in LEGAL_AREAS for a in v):
            raise ValueError("Practice areas can be property and/or family.")
        return sorted(set(v)) if v else v


@router.patch("/me")
def update_profile(body: ProfileIn, lp: dict = Depends(lawyer_profile), db: Database = Depends(get_db)):
    upd = {k: v for k, v in body.model_dump(exclude_none=True).items()}
    if "consultationFee" in upd:
        upd["consultationFee"] = {"amount": upd["consultationFee"], "currency": "PKR"}
    if not upd:
        raise HTTPException(422, "Nothing to change")
    upd["updatedAt"] = now()
    db.lawyers.update_one({"_id": lp["_id"]}, {"$set": upd})
    audit(db, lp["user"], "lawyer.profile_update", "lawyer", "lawyer", lp["_id"], {"fields": sorted(k for k in upd if k != "updatedAt")})
    return out(db.lawyers.find_one({"_id": lp["_id"]}))


class VerificationDocsIn(BaseModel):
    documents: list[dict] = Field(min_length=1, max_length=10)   # [{kind, documentId}]


@router.post("/me/verification", status_code=201)
def submit_verification(body: VerificationDocsIn, lp: dict = Depends(lawyer_profile), db: Database = Depends(get_db)):
    """Attach uploaded documents (owned by the lawyer) to a new verification request."""
    docs = []
    for d in body.documents:
        doc_id = oid(d.get("documentId"), "Document")
        if not db.case_documents.find_one({"_id": doc_id, "ownerId": lp["userId"], "deletedAt": None}):
            raise HTTPException(404, "Document not found")
        docs.append({"kind": d.get("kind", "other"), "documentId": doc_id})
    if lp["verificationStatus"] in ("approved", "suspended"):
        raise HTTPException(409, "Your verification is already decided")
    t = now()
    vid = db.lawyer_verifications.insert_one({"lawyerId": lp["_id"], "status": "submitted", "documents": docs, "decisions": [], "createdAt": t, "updatedAt": t}).inserted_id
    db.lawyers.update_one({"_id": lp["_id"]}, {"$set": {"verificationStatus": "pending", "updatedAt": t}})
    audit(db, lp["user"], "lawyer.verification_submit", "lawyer", "lawyer_verification", vid)
    return {"id": str(vid), "status": "submitted"}


@router.get("/{lawyer_id}")
def public_profile(lawyer_id: str, _: dict = Depends(current_user), db: Database = Depends(get_db)):
    rows = with_names(db, {"_id": oid(lawyer_id, "Lawyer"), "verificationStatus": "approved"}, [("_id", 1)], 0, 1)
    lp = found(rows[0] if rows else None, "Lawyer")
    reviews = list(db.reviews.find({"lawyerId": lp["_id"], "isHidden": False}, {"rating": 1, "comment": 1, "createdAt": 1}).sort("createdAt", -1).limit(10))
    return {**out(lp), "reviews": out(reviews)}
