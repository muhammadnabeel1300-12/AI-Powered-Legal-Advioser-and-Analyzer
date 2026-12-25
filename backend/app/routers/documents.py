"""My Documents: upload metadata, list, download, delete. A lawyer sees a file only when it was shared in an accepted chat."""
import json
from urllib.parse import quote

from bson.binary import Binary
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field
from pymongo.database import Database

from ..db import get_db
from ..deps import current_user
from ..schema import DOC_KINDS
from ..security import take
from ..services import doc_analysis, doc_reader, law_search, storage, vault
from ..services.activity import audit
from ..utils import Page, found, now, oid, out, paged

router = APIRouter(prefix="/api/documents", tags=["documents"])
LIST = {"storage": 0, "sha256": 0}


@router.post("", status_code=201)
async def upload(file: UploadFile = File(...), purpose: str = Form("personal"), caseId: str | None = Form(None),
                 user: dict = Depends(current_user), db: Database = Depends(get_db)):
    if user["role"] == "admin":
        raise HTTPException(403, "Admins do not upload documents")
    if purpose not in ("personal", "case", "chat", "verification", "ai_analysis"):
        raise HTTPException(422, "Unknown purpose")
    case_id = None
    if caseId:
        case = found(db.cases.find_one({"_id": oid(caseId, "Case"), "ownerId": user["_id"]}) or
                     db.cases.find_one({"caseNumber": caseId.upper(), "ownerId": user["_id"]}), "Case")
        case_id = case["_id"]
    doc = await store_document(db, user, file, purpose, case_id)
    return out({k: v for k, v in doc.items() if k not in LIST})


async def store_document(db: Database, user: dict, file: UploadFile, purpose: str, case_id=None) -> dict:
    """Checks and writes the file, then its metadata. A failed insert leaves no file behind."""
    meta = await storage.save_upload(file, scans_only=purpose == "verification")
    t = now()
    doc = {"ownerId": user["_id"], "caseId": case_id, "purpose": purpose, **meta, "sharedWith": [], "analysisStatus": "none",
           "deletedAt": None, "createdAt": t, "updatedAt": t}
    try:
        doc["_id"] = db.case_documents.insert_one(doc).inserted_id
    except Exception:
        storage.remove(meta["storage"])
        raise
    audit(db, user, "document.upload", "document", "document", doc["_id"], {"mimeType": meta["mimeType"], "sizeBytes": meta["sizeBytes"]})
    return doc


@router.get("")
def my_documents(p: Page = Depends(), user: dict = Depends(current_user), db: Database = Depends(get_db)):
    q = {"ownerId": user["_id"], "deletedAt": None}
    return paged(db.case_documents.find(q, LIST).sort("createdAt", -1).skip(p.skip).limit(p.limit), db.case_documents.count_documents(q), p)


def readable(db: Database, user: dict, doc_id) -> dict:
    """Owner; a chat partner it was shared with (chat still accepted, consent not revoked); or an admin checking verification files."""
    doc = found(db.case_documents.find_one({"_id": oid(doc_id, "Document"), "deletedAt": None}), "Document")
    if doc["ownerId"] == user["_id"]:
        return doc
    for s in doc.get("sharedWith", []):
        if s["userId"] == user["_id"] and db.conversations.find_one({"_id": s["conversationId"], "status": "accepted", "consent.revokedAt": None}):
            return doc
    if user["role"] == "admin" and doc.get("purpose") == "verification" and "lawyers.verify" in user["permissions"]:
        return doc
    raise HTTPException(404, "Document not found")


@router.get("/{doc_id}/download")
def download(doc_id: str, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    doc = readable(db, user, doc_id)
    data = storage.read(doc["storage"])
    if data is None:
        raise HTTPException(410, "The file is no longer stored")
    audit(db, user, "document.view_shared" if doc["ownerId"] != user["_id"] else "document.download", "document", "document", doc["_id"])
    return Response(data, media_type=doc["mimeType"], headers={
        "Cache-Control": "no-store", "Content-Disposition": f"attachment; filename*=utf-8''{quote(doc['fileName'])}"})


@router.delete("/{doc_id}", status_code=204)
def delete(doc_id: str, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """The owner deletes the file. Metadata is kept with deletedAt (shared chats then show it as removed)."""
    doc = found(db.case_documents.find_one({"_id": oid(doc_id, "Document"), "ownerId": user["_id"], "deletedAt": None}), "Document")
    db.case_documents.update_one({"_id": doc["_id"]}, {"$set": {"deletedAt": now(), "updatedAt": now()}})
    storage.remove(doc["storage"])
    db.document_analyses.delete_one({"documentId": doc["_id"]})
    audit(db, user, "document.delete", "document", "document", doc["_id"])


# ---------------------------------------------------------------- what is in a document (only the owner can ask)
class AnalyseIn(BaseModel):
    kind: str | None = None                                       # the owner corrects the type
    scanText: str | None = Field(None, max_length=60_000)         # text the owner's own browser read from a scan or photo


class QuestionIn(BaseModel):
    question: str = Field(min_length=2, max_length=500)


class DocPatch(BaseModel):
    category: str


def _own(db: Database, user: dict, doc_id: str) -> dict:
    return found(db.case_documents.find_one({"_id": oid(doc_id, "Document"), "ownerId": user["_id"], "deletedAt": None}), "Document")


def _kind(value: str | None) -> str | None:
    if value and value not in DOC_KINDS:
        raise HTTPException(422, "Unknown document type")
    return value or None


def _limit(db: Database, user: dict, what: str, n: int):
    if not take(db, f"doc-{what}:{user['_id']}", n, 3600):
        raise HTTPException(429, "You reached the hourly limit. Please try again later.")


def _save(db: Database, doc: dict, source: str, payload: dict):
    raw, label = json.dumps(payload).encode(), f"analysis:{doc['_id']}"
    sealed = vault.ready()
    t = now()
    db.document_analyses.update_one({"documentId": doc["_id"]}, {
        "$set": {"ownerId": doc["ownerId"], "source": source, "payload": Binary(vault.seal(raw, label) if sealed else raw), "encrypted": sealed, "generator": doc_analysis.NAME, "updatedAt": t},
        "$setOnInsert": {"createdAt": t}}, upsert=True)


def _load(db: Database, doc: dict) -> tuple[dict, dict] | None:
    rec = db.document_analyses.find_one({"documentId": doc["_id"]})
    if not rec:
        return None
    raw = bytes(rec["payload"])
    if rec["encrypted"]:
        raw = vault.unseal(raw, f"analysis:{doc['_id']}") if vault.ready() else None
    return (rec, json.loads(raw)) if raw else None                # a lost key: the owner can analyse the file again


def _view(db: Database, doc: dict, rec: dict, payload: dict) -> dict:
    """The laws are looked up now, not stored: a law that is no longer verified disappears."""
    text = "\n".join(p["text"] for p in payload["pages"])[:60_000]
    res = law_search.search(db, text, law_search.place_in(text), document=True)
    return out({"status": "completed", "source": rec["source"], "analysedAt": rec["updatedAt"], "category": doc.get("category"), **payload["result"],
                "laws": res["sections"], "lawStatus": res["status"]})


@router.post("/{doc_id}/analyse")
def analyse(doc_id: str, body: AnalyseIn, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """Finds the main points with fixed rules. status no_text: the file is a picture and the browser has to read it first."""
    doc = _own(db, user, doc_id)
    kind = _kind(body.kind)
    _limit(db, user, "analyse", 40)
    pages, source = [], "file"
    if body.scanText:
        pages, source = doc_reader.from_scan(body.scanText), "scan"
    else:
        data = storage.read(doc["storage"])
        if data is None:
            raise HTTPException(410, "The file is no longer stored")
        pages = doc_reader.pages(data, doc["mimeType"])
        had = None if pages else _load(db, doc)                  # a scan that was read before
        if had:
            pages, source = had[1]["pages"], had[0]["source"]
    if not pages:
        return {"status": "no_text"}
    if not kind and doc.get("categoryBy") == "user":
        kind = doc["category"]
    result = doc_analysis.analyse(pages, kind)
    _save(db, doc, source, {"pages": pages, "result": result})
    change = {"analysisStatus": "completed", "category": result["kind"], "categoryBy": "user" if kind else "rules", "updatedAt": now()}
    db.case_documents.update_one({"_id": doc["_id"]}, {"$set": change})
    audit(db, user, "document.analyse", "document", "document", doc["_id"], {"kind": result["kind"], "source": source})
    return _view(db, {**doc, **change}, *_load(db, doc))


@router.get("/{doc_id}/analysis")
def analysis(doc_id: str, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    doc = _own(db, user, doc_id)
    got = _load(db, doc)
    return _view(db, doc, *got) if got else {"status": "none"}


@router.post("/{doc_id}/ask")
def ask(doc_id: str, body: QuestionIn, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """The passages of the document that answer the question, word for word with the page. Nothing is written by a language model."""
    doc = _own(db, user, doc_id)
    _limit(db, user, "ask", 120)
    got = _load(db, doc)
    if not got:
        raise HTTPException(409, "Analyse the document first.")
    hits = doc_analysis.answer(got[1]["pages"], body.question)
    return {"status": "found" if hits else "not_found", "passages": hits}


@router.get("/{doc_id}")
def one(doc_id: str, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    return out({k: v for k, v in _own(db, user, doc_id).items() if k not in LIST})


@router.patch("/{doc_id}")
def set_category(doc_id: str, body: DocPatch, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    doc = _own(db, user, doc_id)
    change = {"category": _kind(body.category), "categoryBy": "user", "updatedAt": now()}
    if not change["category"]:
        raise HTTPException(422, "Unknown document type")
    db.case_documents.update_one({"_id": doc["_id"]}, {"$set": change})
    return out({k: v for k, v in {**doc, **change}.items() if k not in LIST})


ACTIONS = {"document.upload": "Uploaded", "document.download": "Downloaded", "document.view_shared": "Opened", "document.analyse": "Analysed", "document.share": "Shared"}


@router.get("/{doc_id}/history")
def history(doc_id: str, p: Page = Depends(), user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """Who opened the file and when. Only for the owner."""
    doc = _own(db, user, doc_id)
    q = {"targetType": "document", "targetId": str(doc["_id"]), "action": {"$in": list(ACTIONS)}}
    rows = list(db.audit_logs.find(q).sort("createdAt", -1).skip(p.skip).limit(p.limit))
    names = {u["_id"]: u["fullName"] for u in db.users.find({"_id": {"$in": [r["actorId"] for r in rows]}}, {"fullName": 1})}
    return paged([{"at": r["createdAt"], "action": ACTIONS[r["action"]], "by": "You" if r["actorId"] == user["_id"] else "An administrator" if r["actorRole"] in ("super_admin", "admin") else names.get(r["actorId"], "Deleted account")}
                  for r in rows], db.audit_logs.count_documents(q), p)
