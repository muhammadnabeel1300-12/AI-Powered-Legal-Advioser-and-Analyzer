"""Helpers for qa/qa_api_integration.py so it runs on an EMPTY database (no seed_dev). Development only.

    python -m scripts.qa_fixture super-admin --email qa.super.123@example.com --password Qa@test2026
    python -m scripts.qa_fixture purge          # remove every QA account (qa.*@example.com) and everything linked to it

Only accounts whose e-mail starts with "qa." and ends with "@example.com" are ever removed.
"""
import argparse
import re
import sys

from app.config import settings
from app.db import get_db
from app.schema import ensure_schema, seed_rbac
from app.security import hash_password
from app.services.storage import remove
from app.utils import now
from scripts.guard import local_only

QA_EMAIL = re.compile(r"^qa\.[^@]+@example\.com$")
QA_NAME = re.compile(r"^Adv\. QA ")          # QA lawyers are named "Adv. QA ..."


def super_admin(email: str, password: str):
    if not QA_EMAIL.match(email):
        sys.exit("QA super admins must use an e-mail like qa.super.<run>@example.com")
    local_only("make a QA administrator")
    db = get_db()
    ensure_schema(db)
    seed_rbac(db, now())
    if db.users.find_one({"email": email}):
        print(f"{email} exists")
        return
    t = now()
    uid = db.users.insert_one({
        "email": email, "phone": None, "passwordHash": hash_password(password), "role": "admin", "status": "active", "fullName": "QA Super Admin",
        "city": None, "preferredLanguage": "en", "emailVerifiedAt": t, "phoneVerifiedAt": None,
        "security": {"failedLoginCount": 0, "lockedUntil": None, "lastLoginAt": None, "passwordChangedAt": t, "tokenVersion": 0},
        "deletedAt": None, "createdAt": t, "updatedAt": t}).inserted_id
    db.administrators.insert_one({"userId": uid, "roleCode": "super_admin", "permissions": [], "status": "active", "createdBy": None, "createdAt": t, "updatedAt": t})
    print(f"created {email}")


def purge():
    db = get_db()
    users = [u["_id"] for u in db.users.find({"email": QA_EMAIL}, {"_id": 1})]
    lawyers = [x["_id"] for x in db.lawyers.find({"userId": {"$in": users}}, {"_id": 1})]
    convs = [c["_id"] for c in db.conversations.find({"$or": [{"citizenId": {"$in": users}}, {"lawyerId": {"$in": lawyers}}]}, {"_id": 1})]
    sessions = [s["_id"] for s in db.ai_sessions.find({"userId": {"$in": users}}, {"_id": 1})]
    for d in db.case_documents.find({"ownerId": {"$in": users}}, {"storage": 1}):
        if d.get("storage", {}).get("key"):
            remove(d["storage"])
    plan = [
        ("messages", {"conversationId": {"$in": convs}}), ("conversations", {"_id": {"$in": convs}}),
        ("ai_messages", {"$or": [{"sessionId": {"$in": sessions}}, {"userId": {"$in": users}}]}), ("ai_sessions", {"_id": {"$in": sessions}}),
        ("legal_analyses", {"userId": {"$in": users}}), ("document_analyses", {"ownerId": {"$in": users}}), ("complaints", {"userId": {"$in": users}}), ("case_documents", {"ownerId": {"$in": users}}),
        ("cases", {"$or": [{"ownerId": {"$in": users}}, {"lawyerId": {"$in": lawyers}}]}),
        ("appointments", {"$or": [{"citizenId": {"$in": users}}, {"lawyerId": {"$in": lawyers}}]}),
        ("payments", {"$or": [{"payerId": {"$in": users}}, {"payeeLawyerId": {"$in": lawyers}}]}),
        ("reviews", {"$or": [{"citizenId": {"$in": users}}, {"lawyerId": {"$in": lawyers}}]}),
        ("lawyer_verifications", {"lawyerId": {"$in": lawyers}}), ("lawyers", {"_id": {"$in": lawyers}}),
        ("subscriptions", {"userId": {"$in": users}}), ("auth_tokens", {"userId": {"$in": users}}),
        ("notifications", {"$or": [{"recipientId": {"$in": users}}, {"body": QA_NAME}]}),   # also "New lawyer registration" alerts about QA lawyers
        ("audit_logs", {"$or": [{"actorId": {"$in": users}}, {"targetId": {"$in": [str(i) for i in users + lawyers + convs]}}]}),   # audit stores target ids as strings
        ("administrators", {"userId": {"$in": users}}), ("users", {"_id": {"$in": users}}),
    ]
    for coll, q in plan:
        n = db[coll].delete_many(q).deleted_count
        if n:
            print(f"  {coll}: {n} removed")
    print(f"QA data removed ({len(users)} accounts)")


def main():
    if settings.app_env == "production":
        sys.exit("Refusing: QA fixtures are for development databases only.")
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("super-admin")
    s.add_argument("--email", required=True)
    s.add_argument("--password", required=True)
    sub.add_parser("purge")
    a = ap.parse_args()
    super_admin(a.email.lower(), a.password) if a.cmd == "super-admin" else purge()


if __name__ == "__main__":
    main()
