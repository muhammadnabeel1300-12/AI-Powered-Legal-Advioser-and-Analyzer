"""For administrators: the state of the database and the server, and which documents are stored (never their names or contents)."""
import time
from datetime import timedelta

from fastapi import APIRouter, Depends
from pymongo.database import Database
from pymongo.errors import OperationFailure

from ..config import settings
from ..db import get_db
from ..deps import require_permission, super_admin
from ..schema import DOC_KINDS, V
from ..services import vault
from ..services.data_check import problems
from ..utils import Page, now, one_of, out, paged

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/system")
def system(_: dict = Depends(super_admin), db: Database = Depends(get_db)):
    t0 = time.perf_counter()
    db.command("ping")
    ping = round((time.perf_counter() - t0) * 1000, 1)
    t, day = now(), now() - timedelta(days=1)
    names = set(db.list_collection_names())
    collections = []
    for name in sorted(n for n in names if not n.startswith("system.")):
        try:
            st = next(db[name].aggregate([{"$collStats": {"storageStats": {}}}]))["storageStats"]
            collections.append({"name": name, "records": st["count"], "bytes": st["size"], "indexBytes": st["totalIndexSize"], "indexes": st["nindexes"]})
        except (OperationFailure, StopIteration, KeyError):          # not allowed on this server: at least the number of records
            collections.append({"name": name, "records": db[name].estimated_document_count(), "bytes": None, "indexBytes": None, "indexes": None})
    size = db.command("dbStats")
    return out({
        "database": settings.mongodb_db, "version": db.client.server_info()["version"], "pingMs": ping, "environment": settings.app_env,
        "bytes": size["dataSize"] + size["indexSize"], "storageBytes": size["storageSize"] + size["indexSize"], "collections": collections,
        "missingCollections": sorted(set(V) - names),
        "files": {"stored": db.case_documents.count_documents({"deletedAt": None}), "encrypted": db.case_documents.count_documents({"deletedAt": None, "storage.encrypted": True}), "encryptionOn": vault.ready()},
        "security": {"failedLogins": db.audit_logs.count_documents({"category": "auth", "action": {"$in": ["auth.login_failed", "auth.2fa_failed"]}, "createdAt": {"$gte": day}}),
                     "lockedAccounts": db.users.count_documents({"security.lockedUntil": {"$gt": t}}),
                     "adminsWithoutTwoFactor": db.users.count_documents({"role": "admin", "status": "active", "deletedAt": None, "twoFactor.enabledAt": None})},
        "errors": list(db.server_errors.find({}, {"_id": 0}).sort("at", -1).limit(20)),
        "errorsToday": db.server_errors.count_documents({"at": {"$gte": day}})})


@router.get("/system/check")
def check(_: dict = Depends(super_admin), db: Database = Depends(get_db)):
    """Looks for duplicate, orphaned or invalid records. Changes nothing."""
    bad = problems(db)
    return {"checkedAt": out(now()), "problems": bad[:100], "total": len(bad)}


@router.get("/documents")
def documents(p: Page = Depends(), category: str | None = None, _: dict = Depends(require_permission("documents.view")), db: Database = Depends(get_db)):
    """Counts and facts about the stored files. File names and contents are private to their owners."""
    q = {"deletedAt": None}
    if category:
        q["category"] = one_of(category, DOC_KINDS, "document type")
    rows = list(db.case_documents.aggregate([
        {"$match": q}, {"$sort": {"createdAt": -1}}, {"$skip": p.skip}, {"$limit": p.limit},
        {"$lookup": {"from": "users", "localField": "ownerId", "foreignField": "_id", "as": "u", "pipeline": [{"$project": {"role": 1}}]}},
        {"$project": {"category": 1, "purpose": 1, "mimeType": 1, "sizeBytes": 1, "analysisStatus": 1, "createdAt": 1, "encrypted": {"$ifNull": ["$storage.encrypted", False]},
                      "shares": {"$size": {"$ifNull": ["$sharedWith", []]}}, "ownerRole": {"$first": "$u.role"}}}]))
    group = lambda f: {str(r["_id"]): r["n"] for r in db.case_documents.aggregate([{"$match": {"deletedAt": None}}, {"$group": {"_id": f"${f}", "n": {"$sum": 1}}}])}      # noqa: E731
    total = next(db.case_documents.aggregate([{"$match": {"deletedAt": None}}, {"$group": {"_id": None, "n": {"$sum": 1}, "bytes": {"$sum": "$sizeBytes"}}}]), {"n": 0, "bytes": 0})
    return {**paged(rows, db.case_documents.count_documents(q), p),
            "totals": {"files": total["n"], "bytes": total["bytes"], "analysed": db.case_documents.count_documents({"deletedAt": None, "analysisStatus": "completed"}), "byCategory": group("category"), "byType": group("mimeType")}}
