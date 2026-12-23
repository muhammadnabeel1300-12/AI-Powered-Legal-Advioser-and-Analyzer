"""Legal knowledge base: the register of official sources (Acts, Ordinances, Rules) an administrator adds and verifies.
The text itself (legal_sections) is filled by the ingestion pipeline, which is planned; until then a source holds its details and official link."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field, field_validator
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..db import get_db
from ..deps import client_info, current_user, require_permission
from ..schema import KB_STATUS, KB_TYPES, LEGAL_AREAS
from ..services.activity import audit
from ..utils import Page, found, now, oid, one_of, out, paged

router = APIRouter(prefix="/api", tags=["knowledge base"])


class SourceIn(BaseModel):
    title: str = Field(min_length=5, max_length=200)
    type: str
    year: int = Field(ge=1800, le=2100)
    legalArea: Literal["property", "family"]
    officialUrl: str = Field(max_length=500, pattern=r"^https://[^\s/]+\.[^\s]+$")

    @field_validator("title")
    @classmethod
    def title_ok(cls, v):
        v = " ".join(v.split())
        if len(v) < 5:
            raise ValueError("Enter the full title of the law.")
        return v

    @field_validator("type")
    @classmethod
    def type_ok(cls, v):
        if v not in KB_TYPES:
            raise ValueError("Choose the type of source.")
        return v


class SourceStatusIn(BaseModel):
    status: Literal["verified", "retired"]


@router.get("/laws")
def laws(p: Page = Depends(), area: str | None = None, _: dict = Depends(current_user), db: Database = Depends(get_db)):
    """Verified sources only: what everyone signed in may read."""
    q: dict = {"status": "verified"}
    if one_of(area, LEGAL_AREAS, "area"):
        q["legalArea"] = area
    return paged(db.legal_sources.find(q, {"addedBy": 0, "verifiedBy": 0}).sort([("title", 1), ("_id", 1)]).skip(p.skip).limit(p.limit), db.legal_sources.count_documents(q), p)


@router.get("/admin/kb/sources")
def sources(p: Page = Depends(), status: str | None = Query(None), _: dict = Depends(require_permission("kb.view")), db: Database = Depends(get_db)):
    q = {"status": status} if one_of(status, KB_STATUS) else {}
    return paged(db.legal_sources.find(q).sort([("createdAt", -1), ("_id", 1)]).skip(p.skip).limit(p.limit), db.legal_sources.count_documents(q), p)


@router.post("/admin/kb/sources", status_code=201)
def add_source(body: SourceIn, request: Request, admin: dict = Depends(require_permission("kb.add")), db: Database = Depends(get_db)):
    t = now()
    doc = {**body.model_dump(), "status": "awaiting_review", "sectionCount": 0, "addedBy": admin["_id"], "verifiedBy": None, "verifiedAt": None, "createdAt": t, "updatedAt": t}
    try:
        doc["_id"] = db.legal_sources.insert_one(doc).inserted_id
    except DuplicateKeyError:
        raise HTTPException(409, "This source is already in the list")
    audit(db, admin, "source.add", "admin", "legal_source", doc["_id"], {"title": doc["title"]}, client_info(request))
    return out(doc)


@router.post("/admin/kb/sources/{sid}/status")
def set_source_status(sid: str, body: SourceStatusIn, request: Request, admin: dict = Depends(require_permission("kb.view")), db: Database = Depends(get_db)):
    if ("kb.verify" if body.status == "verified" else "kb.retire") not in admin["permissions"]:
        raise HTTPException(403, "Your admin account does not have permission for this action. Ask the Super Admin.")
    src = found(db.legal_sources.find_one({"_id": oid(sid, "Source")}), "Source")
    frm = ["awaiting_review", "retired"] if body.status == "verified" else ["awaiting_review", "verified"]
    t = now()
    upd = {"status": body.status, "updatedAt": t, **({"verifiedBy": admin["_id"], "verifiedAt": t} if body.status == "verified" else {})}
    if not db.legal_sources.update_one({"_id": src["_id"], "status": {"$in": frm}}, {"$set": upd}).modified_count:
        raise HTTPException(409, f"This source is already {src['status'].replace('_', ' ')}")
    audit(db, admin, "source.verify" if body.status == "verified" else "source.retire", "admin", "legal_source", src["_id"], {"title": src["title"]}, client_info(request))
    return out(db.legal_sources.find_one({"_id": src["_id"]}))
