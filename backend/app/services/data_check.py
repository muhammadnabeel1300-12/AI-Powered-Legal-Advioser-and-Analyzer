"""Looks for duplicate, orphaned or contradictory records. Read only. Used by scripts/check_data.py and the System page of the Super Admin."""
from ..schema import V

# collection -> the fields that together must be unique (optional filter: only among these documents)
UNIQUE = [
    ("users", ["email"], {}), ("users", ["phone"], {"phone": {"$type": "string"}}),
    ("lawyers", ["userId"], {}), ("lawyers", ["barCouncil", "enrolmentNo"], {}), ("administrators", ["userId"], {}),
    ("roles", ["code"], {}), ("permissions", ["code"], {}), ("cases", ["caseNumber"], {}),
    ("cases", ["ownerId", "title", "facts", "legalArea"], {"deletedAt": None}),          # the same form sent twice
    ("lawyer_verifications", ["lawyerId"], {"status": "submitted"}),
    ("conversations", ["citizenId", "lawyerId"], {"status": {"$in": ["pending", "accepted"]}}),
    ("appointments", ["lawyerId", "scheduledAt"], {"status": {"$in": ["requested", "confirmed"]}}),
    ("payments", ["reference"], {}), ("complaints", ["number"], {}), ("payments", ["payerId", "serviceRef.id"], {"status": {"$in": ["initiated", "pending", "succeeded"]}}),
    ("reviews", ["conversationId"], {}), ("notifications", ["recipientId", "title", "body", "createdAt"], {}),
    ("messages", ["conversationId", "senderId", "body", "createdAt"], {}), ("auth_tokens", ["tokenHash"], {}),
]
# collection, field -> collection it must point to
REFS = [
    ("lawyers", "userId", "users"), ("administrators", "userId", "users"), ("cases", "ownerId", "users"), ("cases", "lawyerId", "lawyers"),
    ("cases", "conversationId", "conversations"), ("case_documents", "ownerId", "users"), ("case_documents", "caseId", "cases"),
    ("appointments", "lawyerId", "lawyers"), ("appointments", "citizenId", "users"), ("appointments", "conversationId", "conversations"),
    ("conversations", "citizenId", "users"), ("conversations", "lawyerId", "lawyers"), ("conversations", "participants", "users"),
    ("conversations", "caseId", "cases"), ("messages", "conversationId", "conversations"), ("messages", "senderId", "users"),
    ("ai_sessions", "userId", "users"), ("ai_messages", "sessionId", "ai_sessions"), ("legal_analyses", "documentId", "case_documents"), ("complaints", "userId", "users"), ("complaints", "lawyerId", "lawyers"),
    ("document_analyses", "documentId", "case_documents"),
    ("payments", "payerId", "users"), ("payments", "payeeLawyerId", "lawyers"), ("subscriptions", "userId", "users"),
    ("notifications", "recipientId", "users"), ("reviews", "lawyerId", "lawyers"), ("reviews", "citizenId", "users"),
    ("reviews", "conversationId", "conversations"), ("lawyer_verifications", "lawyerId", "lawyers"),
    ("lawyer_verifications", "documents.documentId", "case_documents"), ("auth_tokens", "userId", "users"), ("audit_logs", "actorId", "users"),
]


def problems(db) -> list[str]:
    bad = []
    for coll, fields, match in UNIQUE:
        for g in db[coll].aggregate([{"$match": match}, {"$group": {"_id": {f.replace(".", "_"): f"${f}" for f in fields}, "n": {"$sum": 1}, "ids": {"$push": "$_id"}}},
                                     {"$match": {"n": {"$gt": 1}}}]):
            bad.append(f"duplicate in {coll} on {'+'.join(fields)}: {g['n']} records {[str(i) for i in g['ids']][:5]}")
    for coll, field, target in REFS:
        ids = [i for i in db[coll].distinct(field) if i is not None]
        have = set(db[target].distinct("_id", {"_id": {"$in": ids}}))
        bad += [f"orphan: {coll}.{field} points to a missing {target} record {i}" for i in ids if i not in have]
    for role, coll in (("lawyer", "lawyers"), ("admin", "administrators")):
        have = set(db[coll].distinct("userId"))
        bad += [f"{role} account {u['_id']} has no {coll} record" for u in db.users.find({"role": role}, {"_id": 1}) if u["_id"] not in have]
    for coll, schema in V.items():          # stored before a rule existed, or written around the API
        n = db[coll].count_documents({"$nor": [{"$jsonSchema": schema}]})
        if n:
            bad.append(f"{n} record(s) in {coll} do not match the collection's rules")
    for lp in db.lawyers.find({}, {"ratingAvg": 1, "reviewCount": 1}):
        n = db.reviews.count_documents({"lawyerId": lp["_id"], "isHidden": False})
        if n != lp["reviewCount"]:
            bad.append(f"lawyer {lp['_id']} shows {lp['reviewCount']} reviews but has {n}")
    return bad
