"""Audit log (append-only) and in-app notifications."""
from bson import ObjectId
from pymongo.database import Database

from ..utils import now


def audit(db: Database, actor: dict | None, action: str, category: str, target_type: str | None = None,
          target_id=None, details=None, info: dict | None = None):
    """Insert only. There is no API that updates or deletes audit entries."""
    db.audit_logs.insert_one({
        "actorId": actor["_id"] if actor else None,
        "actorRole": (actor.get("admin", {}).get("roleCode") or actor["role"]) if actor else None,
        "action": action, "category": category,
        "targetType": target_type, "targetId": str(target_id) if target_id is not None else None,
        "details": details, **(info or {}), "createdAt": now(),
    })


def notify(db: Database, recipient_id: ObjectId, category: str, title: str, body: str | None = None, link: str | None = None):
    if db.users.find_one({"_id": recipient_id, "mutedCategories": category}, {"_id": 1}):
        return                      # the person switched this category off in Settings
    db.notifications.insert_one({"recipientId": recipient_id, "category": category, "title": title[:160],
                                 "body": (body or "")[:1000] or None, "link": link, "readAt": None, "createdAt": now()})


def notify_admins(db: Database, permission: str, category: str, title: str, body: str, link: str):
    """Every active admin who can act on it (Super Admins always)."""
    for adm in db.administrators.find({"status": "active", "$or": [{"roleCode": "super_admin"}, {"permissions": permission}]}, {"userId": 1}):
        notify(db, adm["userId"], category, title, body, link)
