"""Collections, $jsonSchema validators and indexes for the pakistan_legal_advisor database.

`ensure_schema(db)` is idempotent: it creates missing collections, updates validators (collMod) and
creates missing indexes. It never drops a collection, an index or a document.
Run it with:  python -m scripts.init_db
"""
from pymongo import ASCENDING as ASC, DESCENDING as DESC, IndexModel
from pymongo.database import Database
from pymongo.errors import OperationFailure

# ---------------------------------------------------------------- enums (shared with the API layer)
ROLES = ["citizen", "lawyer", "admin"]
ADMIN_ROLES = ["super_admin", "admin"]
USER_STATUS = ["pending_verification", "active", "suspended", "deactivated"]
LEGAL_AREAS = ["property", "family"]
DAY = r"^\d{4}-\d{2}-\d{2}$"
BAR_COUNCILS = ["Pakistan Bar Council", "Islamabad Bar Council", "Punjab Bar Council", "Sindh Bar Council",
                "KP Bar Council", "Balochistan Bar Council"]
LAWYER_STATUS = ["pending", "documents_requested", "approved", "rejected", "suspended"]
CASE_STATUS = ["submitted", "under_review", "lawyer_assigned", "in_progress", "resolved", "closed"]
COMPLAINT_KINDS = ["lawyer", "account", "technical", "legal_content", "privacy", "payment", "other"]
COMPLAINT_STATUS = ["open", "in_progress", "resolved", "closed"]
DOC_KINDS = ["rent_agreement", "sale_deed", "sale_agreement", "property_agreement", "marriage", "divorce", "family_dispute", "inheritance", "power_of_attorney",
             "affidavit", "legal_notice", "court_order", "fir", "other"]
DOC_MIME = ["application/pdf", "image/jpeg", "image/png", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"]
APPT_STATUS = ["requested", "confirmed", "completed", "cancelled", "no_show"]
APPT_MODE = ["online", "in_person", "phone"]
CONV_STATUS = ["pending", "accepted", "declined", "cancelled", "closed"]
CONV_SOURCE = ["ai_chat", "find_lawyer", "profile"]
SHARE_ITEMS = ["case_summary", "ai_guidance", "documents", "contact_details"]
AI_MODES = ["agent", "chat"]
PAY_PROVIDERS = ["jazzcash", "easypaisa", "payfast", "bank_transfer", "offline"]
PAY_STATUS = ["initiated", "pending", "succeeded", "failed", "cancelled", "refunded", "partially_refunded"]
PAY_PURPOSE = ["consultation", "appointment", "subscription"]
SUB_PLANS = ["free", "lawyer_basic", "lawyer_pro"]
SUB_STATUS = ["trialing", "active", "past_due", "cancelled", "expired"]
NOTIF_CATS = ["case_updates", "lawyer_responses", "documents", "requests", "verification", "system"]
AUDIT_CATS = ["auth", "user", "lawyer", "admin", "case", "document", "conversation", "appointment", "payment", "ai", "system"]
TOKEN_PURPOSE = ["refresh", "verify_account", "reset_password", "registration_upload"]
VERIF_DOC_KINDS = ["bar_licence", "cnic_front", "cnic_back", "degree", "photo", "other"]
KB_TYPES = ["Act", "Ordinance", "Rules", "Judgment", "Constitution", "Code", "Order"]
SOURCE_AREAS = LEGAL_AREAS + ["general"]      # general: laws such as the Constitution or the Penal Code, searched only when a question is about them
KB_PLACES = ["punjab", "islamabad", "sindh", "kp", "balochistan", "pakistan", "punjab_version"]      # punjab_version: a federal Act as adapted for Punjab
KB_STATUS = ["awaiting_review", "verified", "retired"]
DECISIONS = ["approved", "rejected", "documents_requested", "suspended", "reinstated"]

# ---------------------------------------------------------------- tiny helpers for readable schemas
OID, STR, DATE, BOOL, INT = "objectId", "string", "date", "bool", "int"
NUM = ["int", "long", "double", "decimal"]


def t(bson, **kw):
    return {"bsonType": bson, **kw}


def opt(bson, **kw):
    """Optional value that may also be null."""
    b = bson if isinstance(bson, list) else [bson]
    return {"bsonType": b + ["null"], **kw}


def s(min_len=0, max_len=None, **kw):
    d = {"bsonType": STR, "minLength": min_len, **kw}
    if max_len:
        d["maxLength"] = max_len
    return d


def e(values, nullable=False):
    return {"enum": values + ([None] if nullable else [])}


def arr(items, max_items=None, **kw):
    d = {"bsonType": "array", "items": items, **kw}
    if max_items:
        d["maxItems"] = max_items
    return d


def obj(required, props, extra=True):
    d = {"bsonType": "object", "required": required, "properties": props}
    if not extra:
        d["additionalProperties"] = False
    return d


def forbid(*fields):
    """The document must never contain these fields (plain passwords, card data ...)."""
    return {"not": {"anyOf": [{"required": [f]} for f in fields]}}


TS = {"createdAt": t(DATE), "updatedAt": t(DATE)}
EMAIL = s(5, 254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE = {"bsonType": STR, "pattern": r"^\+92[0-9]{10}$"}

# ---------------------------------------------------------------- validators
V: dict[str, dict] = {}

V["users"] = {**obj(["email", "passwordHash", "role", "status", "fullName", "security", "createdAt", "updatedAt"], {
    "email": EMAIL,
    "phone": opt(STR, pattern=r"^\+92[0-9]{10}$"),
    "passwordHash": s(50, 200, pattern=r"^\$2[aby]\$"),            # bcrypt only
    "role": e(ROLES),
    "status": e(USER_STATUS),
    "fullName": s(2, 100),
    "city": opt(STR, maxLength=60),
    "preferredLanguage": e(["en", "ur"], nullable=True),
    "avatarDocumentId": opt(OID),
    "googleId": opt(STR, maxLength=64),          # the account number Google uses, only for people who sign in with Google
    "twoFactor": opt("object"),                  # {secret (encrypted), enabledAt, lastStep, recovery: [hashes]}
    "passwordSet": opt("bool"),                  # false: signed up with Google and has not chosen a password
    "emailVerifiedAt": opt(DATE),
    "phoneVerifiedAt": opt(DATE),
    "security": obj(["failedLoginCount", "tokenVersion"], {
        "failedLoginCount": t(INT, minimum=0),
        "lockedUntil": opt(DATE),
        "lastLoginAt": opt(DATE),
        "passwordChangedAt": opt(DATE),
        "mustChangePassword": opt("bool"),       # a starting password somebody else knows: the portal asks for a new one
        "tokenVersion": t(INT, minimum=0),
    }),
    "mutedCategories": arr(e(NOTIF_CATS), 6, uniqueItems=True),      # notification types the person switched off
    "deletedAt": opt(DATE),
    **TS,
}), **forbid("password", "plainPassword", "cnic")}

V["lawyers"] = obj(["userId", "barCouncil", "enrolmentNo", "practiceAreas", "experienceYears", "city", "verificationStatus",
                    "ratingAvg", "reviewCount", "createdAt", "updatedAt"], {
    "userId": t(OID),
    "barCouncil": e(BAR_COUNCILS),
    "enrolmentNo": s(3, 40, pattern=r"^[A-Za-z0-9/\-]+$"),
    "practiceAreas": arr(e(LEGAL_AREAS), 2, minItems=1, uniqueItems=True),
    "specialization": opt(STR, maxLength=80),
    "experienceYears": t(INT, minimum=0, maximum=70),
    "city": s(2, 60),
    "languages": arr(s(2, 30), 8),
    "consultationFee": obj(["amount", "currency"], {"amount": t(INT, minimum=0, maximum=1_000_000), "currency": e(["PKR"])}),
    "feeRange": opt("object"),
    "bio": opt(STR, maxLength=1500),
    "officeAddress": opt(STR, maxLength=200),
    "isListed": t(BOOL),                      # false: hidden from Find a Lawyer by the lawyer
    "acceptingRequests": t(BOOL),             # false: the profile shows, new requests are refused
    "availability": opt("object"),            # {days: ["Mon", ...], from: "09:00", to: "17:00"}
    "verificationStatus": e(LAWYER_STATUS),
    "verifiedAt": opt(DATE),
    "ratingAvg": t(NUM, minimum=0, maximum=5),
    "reviewCount": t(INT, minimum=0),
    **TS,
})

V["administrators"] = obj(["userId", "roleCode", "permissions", "status", "createdAt", "updatedAt"], {
    "userId": t(OID),
    "roleCode": e(ADMIN_ROLES),
    "permissions": arr(s(3, 60, pattern=r"^[a-z_]+\.[a-z_]+$"), 60, uniqueItems=True),
    "status": e(["active", "inactive"]),
    "createdBy": opt(OID),
    **TS,
})

V["roles"] = obj(["code", "name", "permissions", "isSystem", "createdAt", "updatedAt"], {
    "code": s(3, 40, pattern=r"^[a-z_]+$"), "name": s(3, 60), "description": opt(STR, maxLength=300),
    "portal": e(["user", "lawyer", "admin"]), "permissions": arr(t(STR), 100, uniqueItems=True), "isSystem": t(BOOL), **TS,
})

V["permissions"] = obj(["code", "module", "action", "label", "superAdminOnly", "createdAt"], {
    "code": s(3, 60, pattern=r"^[a-z_]+\.[a-z_]+$"), "module": s(2, 30), "action": s(2, 30), "label": s(2, 80),
    "superAdminOnly": t(BOOL), "createdAt": t(DATE),
})

STATUS_ENTRY = obj(["status", "at"], {"status": e(CASE_STATUS), "note": opt(STR, maxLength=1000), "byUserId": opt(OID), "at": t(DATE)})
V["cases"] = obj(["caseNumber", "ownerId", "title", "legalArea", "status", "statusHistory", "createdAt", "updatedAt"], {
    "caseNumber": s(6, 20, pattern=r"^PK-[0-9]{4,}$"),
    "ownerId": t(OID),
    "lawyerId": opt(OID),
    "conversationId": opt(OID),
    "clientRequestId": opt(STR, maxLength=64),   # one id per opened form: sending it twice makes one case
    "title": s(5, 160),
    "legalArea": e(LEGAL_AREAS),
    "topic": opt(STR, maxLength=80),
    "facts": opt(STR, maxLength=5000),
    "status": e(CASE_STATUS),
    "statusHistory": arr(STATUS_ENTRY, 200),
    "checklist": arr(obj(["item", "isAvailable"], {"item": s(2, 160), "isAvailable": t(BOOL)}), 40),
    "closedAt": opt(DATE),
    "deletedAt": opt(DATE),
    **TS,
})

V["case_documents"] = obj(["ownerId", "fileName", "mimeType", "sizeBytes", "sha256", "storage", "createdAt", "updatedAt"], {
    "ownerId": t(OID),
    "caseId": opt(OID),
    "purpose": e(["personal", "case", "chat", "verification", "ai_analysis"]),
    "fileName": s(1, 200),
    "mimeType": e(DOC_MIME),
    "sizeBytes": t(["int", "long"], minimum=1, maximum=5 * 1024 * 1024),
    "sha256": s(64, 64, pattern=r"^[a-f0-9]{64}$"),
    "storage": obj(["provider", "key"], {"provider": e(["local", "gridfs", "s3", "azure_blob"]), "key": s(10, 200), "encrypted": opt("bool")}),
    "sharedWith": arr(obj(["conversationId", "userId", "sharedAt"], {"conversationId": t(OID), "userId": t(OID), "sharedAt": t(DATE)}), 50),
    "analysisStatus": e(["none", "pending", "completed", "failed"]),
    "category": e(DOC_KINDS, nullable=True), "categoryBy": e(["rules", "user"], nullable=True),
    "deletedAt": opt(DATE),
    **TS,
})

V["complaints"] = obj(["number", "userId", "userRole", "kind", "subject", "body", "status", "replies", "createdAt", "updatedAt"], {
    "number": s(5, 20, pattern=r"^CP-[0-9]+$"),
    "userId": t(OID), "userRole": e(["citizen", "lawyer"]), "lawyerId": opt(OID),
    "kind": e(COMPLAINT_KINDS), "subject": s(5, 120), "body": s(15, 3000), "status": e(COMPLAINT_STATUS),
    "replies": arr(obj(["from", "byId", "text", "at"], {"from": e(["user", "admin"]), "byId": t(OID), "text": s(1, 3000), "at": t(DATE)}), 1000),
    "handledBy": opt(OID), "closedAt": opt(DATE),
    **TS,
})

# failures of the server itself, for the System page. No personal data; each record deletes itself after 30 days.
V["server_errors"] = obj(["requestId", "method", "path", "error", "at", "expiresAt"], {
    "requestId": s(8, 40), "method": s(3, 10), "path": s(1, 200), "error": s(1, 200), "at": t(DATE), "expiresAt": t(DATE)})

# what the rules found in a document, with its text. Encrypted like the file, and deleted with it.
V["document_analyses"] = obj(["documentId", "ownerId", "source", "payload", "encrypted", "generator", "createdAt", "updatedAt"], {
    "documentId": t(OID), "ownerId": t(OID),
    "source": e(["file", "scan"]),
    "payload": t("binData"), "encrypted": t("bool"),
    "generator": t("object"),
    **TS,
})

V["appointments"] = obj(["lawyerId", "citizenId", "scheduledAt", "durationMinutes", "mode", "status", "createdAt", "updatedAt"], {
    "lawyerId": t(OID), "citizenId": t(OID), "caseId": opt(OID), "conversationId": opt(OID),
    "scheduledAt": t(DATE),
    "durationMinutes": t(INT, minimum=15, maximum=240),
    "mode": e(APPT_MODE),
    "status": e(APPT_STATUS),
    "notes": opt(STR, maxLength=1000),
    "cancelledBy": opt(OID), "cancelReason": opt(STR, maxLength=500),
    **TS,
})

V["conversations"] = obj(["citizenId", "lawyerId", "participants", "status", "problem", "source", "consent", "createdAt", "updatedAt"], {
    "citizenId": t(OID),
    "lawyerId": t(OID),                       # lawyers._id
    "participants": arr(t(OID), 2, minItems=2),  # [citizen user id, lawyer user id] for fast "my chats" queries
    "status": e(CONV_STATUS),
    "problem": s(15, 2000),
    "source": e(CONV_SOURCE),
    "caseId": opt(OID),
    "preferredMode": e(APPT_MODE, nullable=True),
    "preferredTime": opt(STR, maxLength=80),
    "consent": obj(["sharedItems", "grantedAt"], {"sharedItems": arr(e(SHARE_ITEMS), 4), "grantedAt": t(DATE), "revokedAt": opt(DATE)}),
    "declineReason": opt(STR, maxLength=500),
    "acceptedAt": opt(DATE),
    "lastMessageAt": opt(DATE),
    **TS,
})

V["messages"] = obj(["conversationId", "senderId", "body", "createdAt"], {
    "conversationId": t(OID), "senderId": t(OID),
    "body": s(0, 4000),
    "attachments": arr(obj(["documentId", "fileName"], {"documentId": t(OID), "fileName": s(1, 200)}), 5),
    "readAt": opt(DATE),
    "createdAt": t(DATE),
})

V["ai_sessions"] = obj(["userId", "mode", "title", "status", "messageCount", "createdAt", "updatedAt"], {
    "userId": t(OID), "userRole": e(["citizen", "lawyer"], nullable=True),       # none: a citizen's conversation from before lawyers had a chat
    "mode": e(AI_MODES), "title": s(1, 120),
    "legalArea": e(LEGAL_AREAS, nullable=True), "topic": opt(STR, maxLength=80), "caseId": opt(OID),
    "status": e(["active", "archived"]), "messageCount": t(INT, minimum=0), "lastMessageAt": opt(DATE),
    "uiState": opt("object"),                 # small client view state (mode, area, follow-up step); no document text
    **TS,
})

STEP = obj(["name", "status"], {"name": s(2, 60), "tool": opt(STR, maxLength=60), "status": e(["ok", "skipped", "failed"]),
                                "durationMs": opt(INT, minimum=0), "summary": opt(STR, maxLength=500)})
V["ai_messages"] = obj(["sessionId", "userId", "role", "content", "createdAt"], {
    "sessionId": t(OID), "userId": t(OID),
    "role": e(["user", "assistant"]),
    "content": s(0, 20000),
    "citations": arr(obj(["act", "section"], {"act": s(2, 160), "section": s(1, 40), "quote": opt(STR, maxLength=600)}), 30),
    "attachments": arr(t(OID), 5),
    "display": opt("object"),                 # how the client redraws the message (cards, follow-up questions)
    "agentRun": opt("object"),                # {generator, steps: [STEP], startedAt, durationMs}
    "feedback": opt("object"),                # {helpful: bool, at: date}
    "createdAt": t(DATE),
})

V["legal_analyses"] = obj(["userId", "documentId", "status", "createdAt", "updatedAt"], {
    "userId": t(OID), "documentId": t(OID), "sessionId": opt(OID), "caseId": opt(OID),
    "status": e(["pending", "completed", "failed"]),
    "extractionMethod": e(["text_layer", "ocr", "none"], nullable=True),
    "applicableSections": arr(obj(["act", "section", "reason", "matchScore"], {
        "act": s(2, 160), "section": s(1, 40), "heading": opt(STR, maxLength=200), "reason": s(2, 1000),
        "matchScore": t(NUM, minimum=0, maximum=100)}), 30),
    "summary": opt(STR, maxLength=3000),
    "generator": opt("object"),
    "failureReason": opt(STR, maxLength=500),
    "completedAt": opt(DATE),
    **TS,
})

PAY_HIST = obj(["status", "at", "source"], {"status": e(PAY_STATUS), "at": t(DATE), "source": e(["system", "provider_webhook", "admin", "user"]),
                                            "note": opt(STR, maxLength=300)})
V["payments"] = {**obj(["reference", "payerId", "purpose", "amountMinor", "currency", "provider", "status", "statusHistory", "createdAt", "updatedAt"], {
    "reference": s(8, 40, pattern=r"^PAY-[A-Z0-9\-]+$"),
    "payerId": t(OID), "payeeLawyerId": opt(OID),
    "purpose": e(PAY_PURPOSE),
    "serviceRef": opt("object"),              # {type: appointment|conversation|subscription, id: ObjectId}
    "amountMinor": t(["int", "long"], minimum=1),   # paisa, never floating point
    "currency": e(["PKR"]),
    "provider": e(PAY_PROVIDERS),
    "providerTxnId": opt(STR, maxLength=100),
    "status": e(PAY_STATUS),
    "statusHistory": arr(PAY_HIST, 50),
    "refunds": arr(obj(["amountMinor", "status", "createdAt"], {"amountMinor": t(["int", "long"], minimum=1), "reason": opt(STR, maxLength=300),
                                                                "status": e(["requested", "succeeded", "failed"]), "providerRefundId": opt(STR, maxLength=100),
                                                                "createdAt": t(DATE)}), 20),
    "failureReason": opt(STR, maxLength=300),
    "paidAt": opt(DATE),
    **TS,
}), **forbid("cardNumber", "cvv", "cvc", "pan", "expiry", "pin", "otp")}

V["subscriptions"] = obj(["userId", "planCode", "status", "createdAt", "updatedAt"], {
    "userId": t(OID), "planCode": e(SUB_PLANS), "status": e(SUB_STATUS),
    "provider": e(PAY_PROVIDERS, nullable=True), "providerSubscriptionId": opt(STR, maxLength=100),
    "currentPeriodStart": opt(DATE), "currentPeriodEnd": opt(DATE), "cancelAt": opt(DATE),
    **TS,
})

V["notifications"] = obj(["recipientId", "category", "title", "createdAt"], {
    "recipientId": t(OID), "category": e(NOTIF_CATS), "title": s(1, 160), "body": opt(STR, maxLength=1000),
    "link": opt(STR, maxLength=300, pattern=r"^/"), "readAt": opt(DATE), "createdAt": t(DATE),
})

V["reviews"] = obj(["lawyerId", "citizenId", "conversationId", "rating", "isHidden", "createdAt", "updatedAt"], {
    "lawyerId": t(OID), "citizenId": t(OID), "conversationId": t(OID),
    "rating": t(INT, minimum=1, maximum=5), "comment": opt(STR, maxLength=1000),
    "isHidden": t(BOOL), "hiddenBy": opt(OID), "hiddenReason": opt(STR, maxLength=300), **TS,
})

V["audit_logs"] = obj(["action", "category", "createdAt"], {
    "actorId": opt(OID), "actorRole": opt(STR, maxLength=20),
    "action": s(3, 60), "category": e(AUDIT_CATS),
    "targetType": opt(STR, maxLength=40), "targetId": opt(STR, maxLength=60),
    "details": opt(["object", "string"]),
    "ip": opt(STR, maxLength=64), "userAgent": opt(STR, maxLength=300),
    "createdAt": t(DATE),
})

V["lawyer_verifications"] = obj(["lawyerId", "status", "documents", "decisions", "createdAt", "updatedAt"], {
    "lawyerId": t(OID),
    "status": e(["submitted", "approved", "rejected", "documents_requested", "suspended"]),
    "documents": arr(obj(["kind", "documentId"], {"kind": e(VERIF_DOC_KINDS), "documentId": t(OID)}), 10),
    "decisions": arr(obj(["decision", "adminId", "at"], {"decision": e(DECISIONS), "reason": opt(STR, maxLength=1000),
                                                         "adminId": t(OID), "adminRole": opt(STR), "at": t(DATE)}), 100),
    **TS,
})

V["auth_tokens"] = obj(["userId", "purpose", "tokenHash", "expiresAt", "createdAt"], {
    "userId": t(OID), "purpose": e(TOKEN_PURPOSE),
    "tokenHash": s(64, 64, pattern=r"^[a-f0-9]{64}$"),   # SHA-256 / HMAC of the token, never the token itself
    "familyId": opt(STR, maxLength=64),
    "attempts": opt(INT, minimum=0),
    "expiresAt": t(DATE), "usedAt": opt(DATE), "revokedAt": opt(DATE),
    "userAgent": opt(STR, maxLength=300), "createdAt": t(DATE),
})

V["platform_settings"] = obj(["_id"], {"_id": e(["platform"]), "citizenSignup": t(BOOL), "lawyerSignup": t(BOOL), "maintenance": t(BOOL),
                                      "updatedBy": opt(OID), "updatedAt": t(DATE)})

# private notes of the lawyer on a case: a separate collection, so they can never be sent with the case to the client
V["case_notes"] = obj(["caseId", "lawyerId", "body", "createdAt"], {
    "caseId": t(OID), "lawyerId": t(OID), "body": s(1, 2000), "createdAt": t(DATE),
})

# legal knowledge base: the official sources, and their sections (filled by the ingestion pipeline, planned)
V["legal_sources"] = obj(["title", "type", "year", "legalArea", "officialUrl", "status", "sectionCount", "createdAt", "updatedAt"], {
    "title": s(5, 200), "type": e(KB_TYPES), "year": t(INT, minimum=1800, maximum=2100), "legalArea": e(SOURCE_AREAS),
    "officialUrl": s(10, 500, pattern=r"^https://"), "status": e(KB_STATUS), "sectionCount": t(INT, minimum=0),
    "appliesIn": e(KB_PLACES, nullable=True),
    "version": opt(INT, minimum=1), "textDate": opt(STR, pattern=DAY),      # which text we hold, and the date printed on the official file
    "note": opt(STR, maxLength=600),                                       # what is left out, or that the official site marks the text "Under Review"
    "amendments": arr(obj(["law", "year"], {"law": s(3, 250), "year": t(INT, minimum=1800, maximum=2100)}, extra=False), 300),
    "addedBy": opt(OID), "verifiedBy": opt(OID), "verifiedAt": opt(DATE), **TS,
})
V["legal_sections"] = obj(["sourceId", "sectionNo", "text", "createdAt", "updatedAt"], {
    "sourceId": t(OID), "sectionNo": s(1, 40), "heading": opt(STR, maxLength=300), "text": s(1, 20000),
    "chunkIndex": opt(INT, minimum=0), "vectorId": opt(STR, maxLength=80), "page": opt(INT, minimum=1), **TS,
})
# the text a law had before it was replaced; written once, never changed
V["legal_source_versions"] = obj(["sourceId", "version", "sections", "replacedAt"], {
    "sourceId": t(OID), "version": t(INT, minimum=1), "textDate": opt(STR), "wasVerified": opt("bool"), "reason": opt(STR, maxLength=300),
    "sections": arr(obj(["no", "text"], {"no": s(1, 40), "heading": opt(STR), "text": s(1, 20000), "page": opt(INT)})),
    "replacedBy": opt(OID), "replacedAt": t(DATE),
})

V["rate_limits"] = obj(["_id", "n", "expiresAt"], {"_id": s(64, 64), "n": t(["int", "long"], minimum=1), "expiresAt": t(DATE)})      # _id: keyed hash, never the address
V["counters"] = obj(["_id", "seq"], {"_id": t(STR), "seq": t(["int", "long"], minimum=0)})

# ---------------------------------------------------------------- indexes
ACTIVE_CONV = {"status": {"$in": ["pending", "accepted"]}}
IX: dict[str, list[IndexModel]] = {
    "users": [
        IndexModel([("email", ASC)], unique=True, name="uniq_email"),
        IndexModel([("phone", ASC)], unique=True, name="uniq_phone", partialFilterExpression={"phone": {"$type": "string"}}),
        IndexModel([("googleId", ASC)], unique=True, name="uniq_google", partialFilterExpression={"googleId": {"$type": "string"}}),
        IndexModel([("role", ASC), ("status", ASC), ("createdAt", DESC)], name="role_status_created"),
    ],
    "lawyers": [
        IndexModel([("userId", ASC)], unique=True, name="uniq_user"),
        IndexModel([("barCouncil", ASC), ("enrolmentNo", ASC)], unique=True, name="uniq_enrolment"),
        IndexModel([("verificationStatus", ASC), ("city", ASC), ("ratingAvg", DESC)], name="listing"),
        IndexModel([("practiceAreas", ASC), ("verificationStatus", ASC)], name="area_status"),
    ],
    "administrators": [IndexModel([("userId", ASC)], unique=True, name="uniq_user")],
    "roles": [IndexModel([("code", ASC)], unique=True, name="uniq_code")],
    "permissions": [IndexModel([("code", ASC)], unique=True, name="uniq_code")],
    "cases": [
        IndexModel([("caseNumber", ASC)], unique=True, name="uniq_case_number"),
        IndexModel([("ownerId", ASC), ("updatedAt", DESC)], name="owner_recent"),
        IndexModel([("lawyerId", ASC), ("status", ASC), ("updatedAt", DESC)], name="lawyer_status_recent"),
        IndexModel([("status", ASC), ("createdAt", DESC)], name="status_created"),
        IndexModel([("ownerId", ASC), ("clientRequestId", ASC)], unique=True, name="uniq_form_submission",
                   partialFilterExpression={"clientRequestId": {"$type": "string"}}),
    ],
    "case_documents": [
        IndexModel([("ownerId", ASC), ("deletedAt", ASC), ("createdAt", DESC)], name="owner_recent"),
        IndexModel([("caseId", ASC)], name="case", partialFilterExpression={"caseId": {"$type": "objectId"}}),
        IndexModel([("sharedWith.userId", ASC)], name="shared_with_user"),
    ],
    "complaints": [IndexModel([("number", ASC)], unique=True, name="uniq_number"), IndexModel([("userId", ASC), ("createdAt", DESC)], name="user_recent"),
                   IndexModel([("status", ASC), ("createdAt", DESC)], name="status_recent")],
    "server_errors": [IndexModel([("at", DESC)], name="recent"), IndexModel([("expiresAt", ASC)], expireAfterSeconds=0, name="ttl_expire")],
    "document_analyses": [IndexModel([("documentId", ASC)], unique=True, name="uniq_document"), IndexModel([("ownerId", ASC)], name="owner")],
    "appointments": [
        IndexModel([("lawyerId", ASC), ("scheduledAt", ASC)], name="lawyer_date"),
        IndexModel([("citizenId", ASC), ("scheduledAt", DESC)], name="citizen_date"),
        IndexModel([("lawyerId", ASC), ("scheduledAt", ASC)], unique=True, name="no_double_booking",
                   partialFilterExpression={"status": {"$in": ["requested", "confirmed"]}}),
    ],
    "conversations": [
        IndexModel([("participants", ASC), ("updatedAt", DESC)], name="participant_recent"),
        IndexModel([("lawyerId", ASC), ("status", ASC), ("createdAt", DESC)], name="lawyer_inbox"),
        IndexModel([("citizenId", ASC), ("lawyerId", ASC)], unique=True, name="one_open_request_per_lawyer",
                   partialFilterExpression=ACTIVE_CONV),
    ],
    "messages": [IndexModel([("conversationId", ASC), ("createdAt", ASC)], name="conversation_time")],
    "ai_sessions": [IndexModel([("userId", ASC), ("status", ASC), ("updatedAt", DESC)], name="owner_recent")],
    "ai_messages": [IndexModel([("sessionId", ASC), ("createdAt", ASC)], name="session_time")],
    "legal_analyses": [
        IndexModel([("userId", ASC), ("createdAt", DESC)], name="owner_recent"),
        IndexModel([("documentId", ASC)], name="document"),
    ],
    "payments": [
        IndexModel([("reference", ASC)], unique=True, name="uniq_reference"),
        IndexModel([("provider", ASC), ("providerTxnId", ASC)], unique=True, name="uniq_provider_txn",
                   partialFilterExpression={"providerTxnId": {"$type": "string"}}),
        IndexModel([("payerId", ASC), ("createdAt", DESC)], name="payer_recent"),
        IndexModel([("payerId", ASC), ("serviceRef.id", ASC)], unique=True, name="one_live_payment_per_service",
                   partialFilterExpression={"status": {"$in": ["initiated", "pending", "succeeded"]}}),
        IndexModel([("payeeLawyerId", ASC), ("status", ASC), ("createdAt", DESC)], name="payee_status_recent"),
    ],
    "subscriptions": [
        IndexModel([("userId", ASC), ("status", ASC)], name="user_status"),
        IndexModel([("userId", ASC)], unique=True, name="one_live_subscription",
                   partialFilterExpression={"status": {"$in": ["trialing", "active", "past_due"]}}),
    ],
    "notifications": [IndexModel([("recipientId", ASC), ("readAt", ASC), ("createdAt", DESC)], name="inbox")],
    "reviews": [
        IndexModel([("conversationId", ASC)], unique=True, name="one_review_per_consultation"),
        IndexModel([("lawyerId", ASC), ("isHidden", ASC), ("createdAt", DESC)], name="lawyer_visible"),
    ],
    "audit_logs": [
        IndexModel([("createdAt", DESC)], name="recent"),
        IndexModel([("actorId", ASC), ("createdAt", DESC)], name="actor_recent"),
        IndexModel([("category", ASC), ("createdAt", DESC)], name="category_recent"),
        IndexModel([("targetType", ASC), ("targetId", ASC)], name="target"),
    ],
    "lawyer_verifications": [
        IndexModel([("lawyerId", ASC), ("createdAt", DESC)], name="lawyer_recent"),
        IndexModel([("status", ASC), ("createdAt", ASC)], name="queue"),
        IndexModel([("lawyerId", ASC)], unique=True, name="one_open_application", partialFilterExpression={"status": "submitted"}),
        IndexModel([("decisions.adminId", ASC)], name="decided_by"),
    ],
    "auth_tokens": [
        IndexModel([("tokenHash", ASC)], unique=True, name="uniq_hash"),
        IndexModel([("userId", ASC), ("purpose", ASC)], name="user_purpose"),
        IndexModel([("familyId", ASC)], name="family", partialFilterExpression={"familyId": {"$type": "string"}}),
        IndexModel([("expiresAt", ASC)], expireAfterSeconds=0, name="ttl_expire"),
    ],
    "case_notes": [IndexModel([("caseId", ASC), ("lawyerId", ASC), ("createdAt", DESC)], name="case_lawyer_recent")],
    "legal_sources": [
        IndexModel([("title", ASC), ("year", ASC)], unique=True, name="uniq_title_year"),
        IndexModel([("status", ASC), ("legalArea", ASC), ("title", ASC)], name="library"),
    ],
    "legal_sections": [
        IndexModel([("sourceId", ASC), ("sectionNo", ASC), ("chunkIndex", ASC)], unique=True, name="uniq_section_chunk"),
        IndexModel([("heading", "text"), ("text", "text")], name="text_search"),
    ],
    "legal_source_versions": [IndexModel([("sourceId", ASC), ("version", DESC)], unique=True, name="uniq_source_version")],
    "rate_limits": [IndexModel([("expiresAt", ASC)], expireAfterSeconds=0, name="ttl_expire")],
    "counters": [],
    "platform_settings": [],
}

# ---------------------------------------------------------------- RBAC catalogue
# module -> actions. `admins.*` and `payments.refund` are Super Admin only and can never be granted.
PERMISSION_MODULES = {
    "users": ["view", "suspend", "delete"],
    "lawyers": ["view", "verify", "suspend", "delete"],
    "cases": ["view"],
    "complaints": ["view", "manage"],
    "documents": ["view"],
    "moderation": ["view", "remove"],
    "kb": ["view", "add", "verify", "retire"],
    "ai": ["view"],
    "reports": ["view", "export"],
    "audit": ["view"],
    "settings": ["edit"],
    "payments": ["view", "refund"],
    "admins": ["view", "manage"],
}
SUPER_ONLY = {"admins.view", "admins.manage", "payments.refund"}
ALL_PERMISSIONS = [f"{m}.{a}" for m, acts in PERMISSION_MODULES.items() for a in acts]
GRANTABLE = [p for p in ALL_PERMISSIONS if p not in SUPER_ONLY]

ROLE_DEFS = [
    {"code": "citizen", "name": "Citizen", "portal": "user", "description": "Asks the AI, manages own cases, documents and consultations.",
     "permissions": ["self.profile", "self.cases", "self.documents", "self.ai", "self.consultations", "self.appointments", "self.payments", "self.reviews"]},
    {"code": "lawyer", "name": "Lawyer", "portal": "lawyer", "description": "Verified professional. Handles consultations, cases and appointments.",
     "permissions": ["self.profile", "lawyer.requests", "lawyer.cases", "lawyer.appointments", "lawyer.earnings", "self.documents", "self.ai"]},
    {"code": "admin", "name": "Permissioned Admin", "portal": "admin", "description": "Only the modules a Super Admin granted.", "permissions": []},
    {"code": "super_admin", "name": "Super Admin", "portal": "admin", "description": "Full access, manages administrators.", "permissions": ALL_PERMISSIONS},
]


def ensure_schema(db: Database) -> dict:
    """Create / update collections, validators and indexes. Returns a short report."""
    existing = set(db.list_collection_names())
    report = {"created": [], "updated": [], "indexes": 0}
    for name, schema in V.items():
        opts = {"validator": {"$jsonSchema": schema}, "validationLevel": "strict", "validationAction": "error"}
        if name not in existing:
            db.create_collection(name, **opts)
            report["created"].append(name)
        else:
            db.command({"collMod": name, **opts})
            report["updated"].append(name)
        if IX.get(name):
            try:
                report["indexes"] += len(db[name].create_indexes(IX[name]))
            except OperationFailure as err:      # an index with the same name but other options: report, never drop
                raise RuntimeError(f"Index problem on {name}: {err}") from err
    return report


def seed_rbac(db: Database, now) -> None:
    """Roles and permissions are reference data: upsert them (safe to run many times)."""
    for code in ALL_PERMISSIONS + [p for r in ROLE_DEFS for p in r["permissions"] if p not in ALL_PERMISSIONS]:
        module, action = code.split(".")
        db.permissions.update_one({"code": code}, {"$setOnInsert": {
            "code": code, "module": module, "action": action, "label": f"{module.title()}: {action.replace('_', ' ')}",
            "superAdminOnly": code in SUPER_ONLY, "createdAt": now}}, upsert=True)
    for r in ROLE_DEFS:
        db.roles.update_one({"code": r["code"]}, {"$set": {**r, "isSystem": True, "updatedAt": now}, "$setOnInsert": {"createdAt": now}}, upsert=True)
