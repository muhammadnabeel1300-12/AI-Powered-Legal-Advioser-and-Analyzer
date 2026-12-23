"""Find a Lawyer (verified only), public profiles, and the lawyer's own profile (FR-07, FR-08, FR-30, FR-31)."""
import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator, model_validator
from pymongo.database import Database

from ..db import get_db
from ..deps import current_user, lawyer_profile
from ..schema import LEGAL_AREAS
from ..services.activity import audit, notify_admins
from ..services.applications import attach_to_application
from ..utils import Page, found, now, oid, out, paged

router = APIRouter(prefix="/api/lawyers", tags=["lawyers"])

PUBLIC = {"userId": 1, "barCouncil": 1, "enrolmentNo": 1, "practiceAreas": 1, "specialization": 1, "experienceYears": 1, "city": 1,
          "languages": 1, "consultationFee": 1, "feeRange": 1, "bio": 1, "ratingAvg": 1, "reviewCount": 1, "verificationStatus": 1,
          "verifiedAt": 1, "createdAt": 1, "officeAddress": 1, "availability": 1, "acceptingRequests": 1}


# approved by an administrator and not hidden by the lawyer (older profiles have no isListed field)
LISTED = {"verificationStatus": "approved", "isListed": {"$ne": False}}
# + the account itself is active. The name comes from users, so it is stored once.
ACTIVE_ACCOUNT = [{"$lookup": {"from": "users", "localField": "userId", "foreignField": "_id", "as": "u",
                               "pipeline": [{"$match": {"status": "active", "deletedAt": None}}, {"$project": {"fullName": 1}}]}},
                  {"$unwind": "$u"}, {"$addFields": {"fullName": "$u.fullName"}}]


def with_names(db: Database, match: dict, sort: list, skip: int = 0, limit: int = 50) -> tuple[list[dict], int]:
    """One page of public lawyer cards and the total. Closed accounts are removed BEFORE counting and paging."""
    r = next(db.lawyers.aggregate([{"$match": match}, *ACTIVE_ACCOUNT, {"$facet": {
        "rows": [{"$sort": dict(sort)}, {"$skip": skip}, {"$limit": limit}, {"$project": {**PUBLIC, "fullName": 1}}],
        "total": [{"$count": "n"}]}}]))
    return r["rows"], r["total"][0]["n"] if r["total"] else 0


@router.get("")
def list_lawyers(p: Page = Depends(), city: str | None = Query(None, max_length=60), area: str | None = Query(None),
                 q: str | None = Query(None, max_length=80), sort: str = Query("rating", pattern="^(rating|experience|fee)$"),
                 _: dict = Depends(current_user), db: Database = Depends(get_db)):
    match: dict = dict(LISTED)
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
    rows, total = with_names(db, match, order + [("_id", 1)], p.skip, p.limit)
    return paged(rows, total, p)


@router.get("/me")
def my_profile(lp: dict = Depends(lawyer_profile), db: Database = Depends(get_db)):
    lp.pop("user", None)
    latest = db.lawyer_verifications.find_one({"lawyerId": lp["_id"]}, sort=[("createdAt", -1)])
    return {**out(lp), "verification": out(latest)}


class Availability(BaseModel):
    days: list[Literal["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]] = Field(max_length=7)
    start: str = Field(alias="from", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    end: str = Field(alias="to", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")

    @model_validator(mode="after")
    def order(self):
        if self.start >= self.end:
            raise ValueError("The end time must be after the start time.")
        return self


class ProfileIn(BaseModel):
    city: str | None = Field(None, min_length=2, max_length=60)
    experienceYears: int | None = Field(None, ge=0, le=70)
    languages: list[str] | None = Field(None, max_length=8)
    consultationFee: int | None = Field(None, ge=0, le=1_000_000)
    bio: str | None = Field(None, max_length=1500)
    practiceAreas: list[str] | None = Field(None, min_length=1, max_length=2)
    specialization: str | None = Field(None, min_length=2, max_length=80)
    officeAddress: str | None = Field(None, max_length=200)
    isListed: bool | None = None
    acceptingRequests: bool | None = None
    availability: Availability | None = None

    @field_validator("practiceAreas")
    @classmethod
    def areas(cls, v):
        if v is not None and any(a not in LEGAL_AREAS for a in v):
            raise ValueError("Practice areas can be property and/or family.")
        return sorted(set(v)) if v else v


@router.patch("/me")
def update_profile(body: ProfileIn, lp: dict = Depends(lawyer_profile), db: Database = Depends(get_db)):
    upd = body.model_dump(exclude_none=True, by_alias=True)
    if "consultationFee" in upd:
        upd["consultationFee"] = {"amount": upd["consultationFee"], "currency": "PKR"}
    if not upd:
        raise HTTPException(422, "Nothing to change")
    upd["updatedAt"] = now()
    db.lawyers.update_one({"_id": lp["_id"]}, {"$set": upd})
    audit(db, lp["user"], "lawyer.profile_update", "lawyer", "lawyer", lp["_id"], {"fields": sorted(k for k in upd if k != "updatedAt")})
    return out(db.lawyers.find_one({"_id": lp["_id"]}))


class VerificationDoc(BaseModel):
    kind: Literal["bar_licence", "cnic_front", "cnic_back", "degree", "photo", "other"] = "other"
    documentId: str


class VerificationDocsIn(BaseModel):
    documents: list[VerificationDoc] = Field(min_length=1, max_length=10)


@router.post("/me/verification", status_code=201)
def submit_verification(body: VerificationDocsIn, lp: dict = Depends(lawyer_profile), db: Database = Depends(get_db)):
    """Attach uploaded documents (owned by the lawyer) to the open application, or open a new one after a decision."""
    docs = []
    for d in body.documents:
        doc_id = oid(d.documentId, "Document")
        if not db.case_documents.find_one({"_id": doc_id, "ownerId": lp["userId"], "deletedAt": None}):
            raise HTTPException(404, "Document not found")
        docs.append({"kind": d.kind, "documentId": doc_id})
    if lp["verificationStatus"] in ("approved", "suspended"):
        raise HTTPException(409, "Your verification is already decided")
    t = now()
    vid = attach_to_application(db, lp, docs)
    db.lawyers.update_one({"_id": lp["_id"]}, {"$set": {"verificationStatus": "pending", "updatedAt": t}})
    audit(db, lp["user"], "lawyer.verification_submit", "lawyer", "lawyer", lp["_id"], {"documents": len(docs)})
    if lp["verificationStatus"] != "pending":        # a new round after a decision: tell the admins once
        notify_admins(db, "lawyers.verify", "verification", "Lawyer sent new documents", f"{lp['user']['fullName']} is waiting for review.", f"/admin/lawyers/{lp['_id']}")
    return {"id": str(vid), "status": "submitted"}


@router.get("/{lawyer_id}")
def public_profile(lawyer_id: str, _: dict = Depends(current_user), db: Database = Depends(get_db)):
    rows, _n = with_names(db, {**LISTED, "_id": oid(lawyer_id, "Lawyer")}, [("_id", 1)], 0, 1)
    lp = found(rows[0] if rows else None, "Lawyer")
    reviews = list(db.reviews.find({"lawyerId": lp["_id"], "isHidden": False}, {"rating": 1, "comment": 1, "createdAt": 1}).sort("createdAt", -1).limit(10))
    return {**out(lp), "reviews": out(reviews)}
