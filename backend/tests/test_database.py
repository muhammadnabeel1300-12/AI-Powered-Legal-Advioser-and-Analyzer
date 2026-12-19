"""Connectivity, every collection, validators and indexes."""
import pytest
from bson import ObjectId
from pymongo.errors import DuplicateKeyError, WriteError

from app.db import ping
from app.schema import IX, V
from app.security import hash_password
from app.utils import now


def test_connectivity(db):
    info = ping()
    assert info["ok"] and info["database"] == "pakistan_legal_advisor_test"


def test_every_collection_exists_with_validator(db):
    opts = {c["name"]: c["options"] for c in db.list_collections()}
    for name in V:
        assert name in opts, name
        assert "$jsonSchema" in opts[name]["validator"], name
        assert opts[name]["validationAction"] == "error"


def test_indexes_created(db):
    for name, models in IX.items():
        have = {i["name"] for i in db[name].list_indexes()}
        for m in models:
            assert m.document["name"] in have, f"{name}.{m.document['name']}"


def _user(**over):
    t = now()
    doc = {"email": f"{ObjectId()}@example.com", "passwordHash": hash_password("Aa1!aaaa"), "role": "citizen", "status": "active",
           "fullName": "Valid Name", "security": {"failedLoginCount": 0, "tokenVersion": 0}, "createdAt": t, "updatedAt": t}
    doc.update(over)
    return doc


def test_users_validator(db):
    db.users.insert_one(_user())
    with pytest.raises(WriteError):
        db.users.insert_one(_user(password="plain-text"))              # plain password field forbidden
    with pytest.raises(WriteError):
        db.users.insert_one(_user(passwordHash="not-bcrypt" * 6))      # only bcrypt hashes
    with pytest.raises(WriteError):
        db.users.insert_one(_user(role="root"))
    with pytest.raises(WriteError):
        db.users.insert_one(_user(phone="03001234567"))                # must be stored normalised +92...
    with pytest.raises(WriteError):
        db.users.insert_one(_user(email="no-at-sign"))


def test_unique_email(db):
    d = _user(email="dup@example.com")
    db.users.insert_one(d)
    with pytest.raises(DuplicateKeyError):
        db.users.insert_one(_user(email="dup@example.com"))


def test_payment_validator_rejects_card_data(db):
    t = now()
    base = {"reference": "PAY-TEST-0001", "payerId": ObjectId(), "purpose": "consultation", "amountMinor": 200000, "currency": "PKR",
            "provider": "jazzcash", "status": "initiated", "statusHistory": [], "createdAt": t, "updatedAt": t}
    with pytest.raises(WriteError):
        db.payments.insert_one({**base, "cardNumber": "4111111111111111"})
    with pytest.raises(WriteError):
        db.payments.insert_one({**base, "amountMinor": 12.5})          # money is integer paisa
    with pytest.raises(WriteError):
        db.payments.insert_one({**base, "currency": "USD"})
    db.payments.insert_one(base)


@pytest.mark.parametrize("coll,bad", [
    ("cases", {"caseNumber": "X-1", "ownerId": ObjectId(), "title": "Valid title", "legalArea": "criminal", "status": "submitted", "statusHistory": []}),
    ("case_documents", {"ownerId": ObjectId(), "fileName": "a.exe", "mimeType": "application/x-msdownload", "sizeBytes": 10, "sha256": "0" * 64,
                        "storage": {"provider": "local", "key": "abcdefghijkl"}}),
    ("appointments", {"lawyerId": ObjectId(), "citizenId": ObjectId(), "scheduledAt": now(), "durationMinutes": 5, "mode": "online", "status": "requested"}),
    ("conversations", {"citizenId": ObjectId(), "lawyerId": ObjectId(), "participants": [ObjectId()], "status": "pending", "problem": "short",
                       "source": "find_lawyer", "consent": {"sharedItems": [], "grantedAt": now()}}),
    ("messages", {"conversationId": ObjectId(), "senderId": ObjectId(), "body": "x" * 4001}),
    ("ai_sessions", {"userId": ObjectId(), "mode": "magic", "title": "t", "status": "active", "messageCount": 0}),
    ("ai_messages", {"sessionId": ObjectId(), "userId": ObjectId(), "role": "system", "content": "x"}),
    ("legal_analyses", {"userId": ObjectId(), "documentId": ObjectId(), "status": "done"}),
    ("subscriptions", {"userId": ObjectId(), "planCode": "gold", "status": "active"}),
    ("notifications", {"recipientId": ObjectId(), "category": "spam", "title": "t"}),
    ("reviews", {"lawyerId": ObjectId(), "citizenId": ObjectId(), "conversationId": ObjectId(), "rating": 6, "isHidden": False}),
    ("audit_logs", {"action": "x", "category": "unknown"}),
    ("lawyer_verifications", {"lawyerId": ObjectId(), "status": "maybe", "documents": [], "decisions": []}),
    ("lawyers", {"userId": ObjectId(), "barCouncil": "Moon Bar", "enrolmentNo": "A-1", "practiceAreas": ["family"], "experienceYears": 3,
                 "city": "Lahore", "verificationStatus": "approved", "ratingAvg": 0.0, "reviewCount": 0}),
    ("administrators", {"userId": ObjectId(), "roleCode": "god", "permissions": [], "status": "active"}),
    ("auth_tokens", {"userId": ObjectId(), "purpose": "refresh", "tokenHash": "plain-token", "expiresAt": now()}),
])
def test_validators_reject_bad_documents(db, coll, bad):
    t = now()
    doc = {**bad, "createdAt": t}
    if coll not in ("messages", "ai_messages", "notifications", "audit_logs", "auth_tokens"):
        doc["updatedAt"] = t
    with pytest.raises(WriteError):
        db[coll].insert_one(doc)
