"""My Documents: upload metadata, list, download, delete. A lawyer sees a file only when it was shared in an accepted chat."""
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pymongo.database import Database

from ..db import get_db
from ..deps import current_user
from ..services import storage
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
    if doc["ownerId"] != user["_id"]:
        audit(db, user, "document.view_shared", "document", "document", doc["_id"])
    return Response(data, media_type=doc["mimeType"], headers={
        "Cache-Control": "no-store", "Content-Disposition": f"attachment; filename*=utf-8''{quote(doc['fileName'])}"})


@router.delete("/{doc_id}", status_code=204)
def delete(doc_id: str, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    """The owner deletes the file. Metadata is kept with deletedAt (shared chats then show it as removed)."""
    doc = found(db.case_documents.find_one({"_id": oid(doc_id, "Document"), "ownerId": user["_id"], "deletedAt": None}), "Document")
    db.case_documents.update_one({"_id": doc["_id"]}, {"$set": {"deletedAt": now(), "updatedAt": now()}})
    storage.remove(doc["storage"])
    audit(db, user, "document.delete", "document", "document", doc["_id"])
