"""In-app notifications for every portal: list, read/unread, delete."""
from fastapi import APIRouter, Depends, HTTPException, Query
from pymongo.database import Database

from ..db import get_db
from ..deps import current_user
from ..schema import NOTIF_CATS
from ..utils import Page, now, oid, paged

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("")
def my_notifications(p: Page = Depends(), unread: bool = False, category: str | None = Query(None),
                     user: dict = Depends(current_user), db: Database = Depends(get_db)):
    q: dict = {"recipientId": user["_id"]}
    if unread:
        q["readAt"] = None
    if category:
        if category not in NOTIF_CATS:
            raise HTTPException(422, "Unknown category")
        q["category"] = category
    res = paged(db.notifications.find(q).sort("createdAt", -1).skip(p.skip).limit(p.limit), db.notifications.count_documents(q), p)
    res["unread"] = db.notifications.count_documents({"recipientId": user["_id"], "readAt": None})
    return res


def _one(db: Database, user: dict, nid: str, upd: dict):
    res = db.notifications.update_one({"_id": oid(nid, "Notification"), "recipientId": user["_id"]}, upd)
    if not res.matched_count:
        raise HTTPException(404, "Notification not found")


@router.post("/{nid}/read")
def mark_read(nid: str, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    _one(db, user, nid, {"$set": {"readAt": now()}})
    return {"ok": True}


@router.post("/{nid}/unread")
def mark_unread(nid: str, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    _one(db, user, nid, {"$set": {"readAt": None}})
    return {"ok": True}


@router.post("/read-all")
def read_all(user: dict = Depends(current_user), db: Database = Depends(get_db)):
    n = db.notifications.update_many({"recipientId": user["_id"], "readAt": None}, {"$set": {"readAt": now()}}).modified_count
    return {"updated": n}


@router.delete("/{nid}", status_code=204)
def delete(nid: str, user: dict = Depends(current_user), db: Database = Depends(get_db)):
    res = db.notifications.delete_one({"_id": oid(nid, "Notification"), "recipientId": user["_id"]})
    if not res.deleted_count:
        raise HTTPException(404, "Notification not found")
