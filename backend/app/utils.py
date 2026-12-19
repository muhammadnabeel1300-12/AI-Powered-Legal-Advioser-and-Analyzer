"""Small helpers: ids, time, JSON output, paging, sequence numbers."""
from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import HTTPException, Query
from pymongo import ReturnDocument
from pymongo.database import Database


def now() -> datetime:
    # Mongo stores milliseconds; trim here so values read back compare equal
    d = datetime.now(timezone.utc)
    return d.replace(microsecond=d.microsecond // 1000 * 1000)


def oid(value: Any, what: str = "Item") -> ObjectId:
    """Parse a path/body id. A malformed id is a 404, never a 500."""
    if isinstance(value, ObjectId):
        return value
    try:
        return ObjectId(str(value))
    except Exception:
        raise HTTPException(404, f"{what} not found")


def found(doc, what: str = "Item"):
    if doc is None:
        raise HTTPException(404, f"{what} not found")
    return doc


def out(value: Any) -> Any:
    """Mongo document -> JSON-safe dict: _id -> id, ObjectId -> str, datetime -> ISO-8601 (UTC)."""
    if isinstance(value, list):
        return [out(v) for v in value]
    if isinstance(value, dict):
        return {("id" if k == "_id" else k): out(v) for k, v in value.items() if k not in ("passwordHash", "tokenHash")}
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, datetime):
        return (value if value.tzinfo else value.replace(tzinfo=timezone.utc)).isoformat()
    return value


class Page:
    """?page=1&limit=20 (limit max 100)."""

    def __init__(self, page: int = Query(1, ge=1, le=10_000), limit: int = Query(20, ge=1, le=100)):
        self.page, self.limit, self.skip = page, limit, (page - 1) * limit


def paged(cursor_or_list, total: int, p: Page) -> dict:
    return {"items": out(list(cursor_or_list)), "page": p.page, "limit": p.limit, "total": total,
            "pages": max(1, -(-total // p.limit))}


def next_seq(db: Database, name: str, start: int = 0) -> int:
    """Atomic counter (counters collection) for human-readable numbers such as PK-2042."""
    doc = db.counters.find_one_and_update({"_id": name}, {"$inc": {"seq": 1}}, upsert=True, return_document=ReturnDocument.AFTER)
    if doc["seq"] < start:     # first use: jump to the starting number
        doc = db.counters.find_one_and_update({"_id": name, "seq": {"$lt": start}}, {"$set": {"seq": start}},
                                              return_document=ReturnDocument.AFTER) or db.counters.find_one({"_id": name})
    return doc["seq"]
