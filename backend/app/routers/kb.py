"""Legal knowledge base: the register of official sources (Acts, Ordinances, Rules) an administrator adds and verifies.
The text (legal_sections) is loaded with scripts/load_laws.py, or uploaded here from the official file. An administrator reads it and
marks the law verified; only then can citizens read it and the assistant search it. A replaced text is kept as a version."""
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from pydantic import BaseModel, Field, field_validator
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..db import get_db
from ..deps import client_info, current_user, require_permission
from ..schema import DAY, KB_PLACES, KB_STATUS, KB_TYPES, SOURCE_AREAS
from ..services import file_check, law_search, law_text
from ..services.activity import audit
from ..security import take
from ..utils import Page, found, now, oid, one_of, out, paged

router = APIRouter(prefix="/api", tags=["knowledge base"])


class SourceIn(BaseModel):
    title: str = Field(min_length=5, max_length=200)
    type: str
    year: int = Field(ge=1800, le=2100)
    legalArea: Literal["property", "family", "general"]
    officialUrl: str = Field(max_length=500, pattern=r"^https://[^\s/]+\.[^\s]+$")
    appliesIn: str = "pakistan"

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


    @field_validator("appliesIn")
    @classmethod
    def place_ok(cls, v):
        if v not in KB_PLACES:
            raise ValueError("Choose where the law applies.")
        return v


class Amendment(BaseModel):
    law: str = Field(min_length=3, max_length=250)
    year: int = Field(ge=1800, le=2100)


class SourcePatch(BaseModel):
    note: str | None = Field(None, max_length=600)
    textDate: str | None = Field(None, pattern=DAY)
    amendments: list[Amendment] | None = Field(None, max_length=300)


class SourceStatusIn(BaseModel):
    status: Literal["verified", "retired"]


@router.get("/laws")
def laws(p: Page = Depends(), area: str | None = None, place: str | None = None, type: str | None = None, year: int | None = None, _: dict = Depends(current_user), db: Database = Depends(get_db)):
    """Verified sources only: what everyone signed in may read."""
    q: dict = {"status": "verified"}
    if one_of(area, SOURCE_AREAS, "area"):
        q["legalArea"] = area
    if one_of(place, list(law_search.PLACES), "place"):
        q["appliesIn"] = {"$in": [s for s, places in law_search.SCOPES.items() if place in places] + [None]}
    if one_of(type, KB_TYPES, "type"):
        q["type"] = type
    if year:
        q["year"] = year
    return paged(db.legal_sources.find(q, {"addedBy": 0, "verifiedBy": 0}).sort([("title", 1), ("_id", 1)]).skip(p.skip).limit(p.limit), db.legal_sources.count_documents(q), p)


def _sections(db: Database, src: dict) -> dict:
    return {**out(src), "sections": [{"sectionNo": s["no"], "heading": s["heading"], "text": s["text"], "page": s["page"]} for s in law_text.current(db, src["_id"])]}


@router.get("/laws/search")
def search_laws(q: str = Query(min_length=2, max_length=300), mode: Literal["both", "words", "meaning"] = "both", area: str | None = None, place: str | None = None,
                type: str | None = None, year: int | None = None, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """Sections of verified laws, by words, by meaning or both, with filters."""
    one_of(area, SOURCE_AREAS, "area"), one_of(place, list(law_search.PLACES), "place"), one_of(type, KB_TYPES, "type")
    if not take(db, f"law-search:{user['_id']}", 60, 60):
        raise HTTPException(429, "Too many searches. Wait one minute and try again.")
    items = law_search.library(db, q, mode, area, place, type, year)
    return {"items": items, "total": len(items), "mode": mode}


@router.get("/laws/{sid}/sections")
def read_law(sid: str, _: dict = Depends(current_user), db: Database = Depends(get_db)):
    return _sections(db, found(db.legal_sources.find_one({"_id": oid(sid, "Law"), "status": "verified"}, {"addedBy": 0, "verifiedBy": 0}), "Law"))


@router.get("/admin/kb/sources/{sid}/sections")
def source_text(sid: str, _: dict = Depends(require_permission("kb.view")), db: Database = Depends(get_db)):
    return _sections(db, found(db.legal_sources.find_one({"_id": oid(sid, "Source")}), "Source"))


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


@router.patch("/admin/kb/sources/{sid}")
def edit_source(sid: str, body: SourcePatch, request: Request, admin: dict = Depends(require_permission("kb.add")), db: Database = Depends(get_db)):
    """Note, date of the text and amending laws. The text itself changes only through an upload."""
    src = found(db.legal_sources.find_one({"_id": oid(sid, "Source")}), "Source")
    upd = body.model_dump(exclude_unset=True)
    if not upd:
        raise HTTPException(422, "Nothing to change")
    if "amendments" in upd:
        upd["amendments"] = upd["amendments"] or []
    db.legal_sources.update_one({"_id": src["_id"]}, {"$set": {**upd, "updatedAt": now()}})
    audit(db, admin, "source.edit", "admin", "legal_source", src["_id"], {"title": src["title"], "fields": sorted(upd)}, client_info(request))
    return out(db.legal_sources.find_one({"_id": src["_id"]}))


MAX_LAW = 4 * 1024 * 1024      # the hosting accepts requests up to 4.5 MB


@router.post("/admin/kb/sources/{sid}/text")
async def upload_text(sid: str, request: Request, file: UploadFile = File(...), save: bool = Form(False), textDate: str | None = Form(None, pattern=DAY), reason: str | None = Form(None, max_length=300),
                      admin: dict = Depends(require_permission("kb.add")), db: Database = Depends(get_db)):
    """Without save: shows what would be stored and what changes. With save: stores it, keeps the old text as a version, and the law awaits review again."""
    src = found(db.legal_sources.find_one({"_id": oid(sid, "Source")}), "Source")
    data = await file.read(MAX_LAW + 1)
    if not data:
        raise HTTPException(422, "The file is empty.")
    if len(data) > MAX_LAW:
        raise HTTPException(413, "The file is larger than 4 MB.")
    mime = None
    if not (file.filename or "").lower().endswith(".json"):
        mime = file_check.check(data, file.filename or "")
        if mime in (file_check.JPG, file_check.PNG):
            raise HTTPException(415, "Use a PDF, Word, TXT or JSON file.")
    try:
        secs, notes = law_text.read(data, mime)
    except ValueError as e:
        raise HTTPException(422, str(e))
    diff = law_text.compare(law_text.current(db, src["_id"]), secs)
    res = {"saved": False, "sectionCount": len(secs), "notes": notes, "changes": diff,
           "sections": [{"sectionNo": s["no"], "heading": s["heading"], "start": s["text"][:160], "length": len(s["text"])} for s in secs]}
    if not save:
        return res
    if not any(diff.values()):
        raise HTTPException(409, "This is the same text as before. Nothing was changed.")
    version = law_text.replace(db, src, secs, reason, admin["_id"], **({"textDate": textDate} if textDate else {}))
    audit(db, admin, "source.text", "admin", "legal_source", src["_id"], {"title": src["title"], "version": version, "sections": len(secs), **{k: len(v) for k, v in diff.items()}}, client_info(request))
    return {**res, "saved": True, "version": version}


@router.get("/admin/kb/sources/{sid}/versions")
def versions(sid: str, _: dict = Depends(require_permission("kb.view")), db: Database = Depends(get_db)):
    src = found(db.legal_sources.find_one({"_id": oid(sid, "Source")}), "Source")
    rows = db.legal_source_versions.aggregate([{"$match": {"sourceId": src["_id"]}}, {"$sort": {"version": -1}},
                                               {"$project": {"_id": 0, "version": 1, "textDate": 1, "wasVerified": 1, "reason": 1, "replacedAt": 1, "sectionCount": {"$size": "$sections"}}}])
    return {"current": src.get("version") or 1, "items": list(rows)}


@router.get("/admin/kb/sources/{sid}/versions/{no}")
def version(sid: str, no: int, _: dict = Depends(require_permission("kb.view")), db: Database = Depends(get_db)):
    """An earlier text, with what the text after it changed."""
    src = found(db.legal_sources.find_one({"_id": oid(sid, "Source")}), "Source")
    v = found(db.legal_source_versions.find_one({"sourceId": src["_id"], "version": no}), "Version")
    after = db.legal_source_versions.find_one({"sourceId": src["_id"], "version": no + 1})
    return {"version": no, "textDate": v.get("textDate"), "replacedAt": v["replacedAt"], "reason": v.get("reason"),
            "changes": law_text.compare(v["sections"], after["sections"] if after else law_text.current(db, src["_id"])),
            "sections": [{"sectionNo": s["no"], "heading": s.get("heading"), "text": s["text"], "page": s.get("page")} for s in v["sections"]]}
