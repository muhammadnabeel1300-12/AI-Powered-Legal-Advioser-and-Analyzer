"""Fictional demo data for DEVELOPMENT only (same demo logins the front end lists). Refuses to run in production.

    python -m scripts.seed_dev

Safe to run again: accounts are matched by e-mail and only created when missing. Nothing is deleted.
All names, numbers and cases are invented. Never put real people or real legal matters here.
"""
import sys
from datetime import timedelta

from app.config import settings
from app.db import get_db
from app.schema import ensure_schema, seed_rbac
from app.security import hash_password
from app.utils import next_seq, now
from scripts.guard import local_only

# demo passwords are public in the README; they exist only in a development database
CITIZEN_PW, LAWYER_PW, ADMIN_PW = "Citizen@123", "Lawyer@123", "Admin@123"

LAWYERS = [  # name, email, phone, area, city, years, bar, enrol, fee, status, rating, reviews, languages
    ("Adv. Sana Imtiaz", "sana@example.com", "+923211234567", "family", "Islamabad", 12, "Islamabad Bar Council", "ICT-2014-1104", 2000, "approved", 4.8, 64, ["English", "Urdu"]),
    ("Adv. Daniyal Qureshi", "daniyal@example.com", "+923211234568", "property", "Lahore", 9, "Punjab Bar Council", "PB-2017-1141", 2500, "approved", 4.6, 41, ["Urdu", "Punjabi"]),
    ("Adv. Mariam Chaudhry", "mariam.c@example.com", "+923211234569", "family", "Karachi", 15, "Sindh Bar Council", "SB-2011-1178", 3000, "pending", 0, 0, ["English", "Urdu", "Sindhi"]),
    ("Adv. Haris Javed", "haris@example.com", "+923211234570", "property", "Karachi", 7, "Punjab Bar Council", "PB-2019-1215", 3000, "approved", 4.4, 23, ["Urdu", "Punjabi"]),
    ("Adv. Nimra Sheikh", "nimra@example.com", "+923211234571", "family", "Lahore", 6, "Punjab Bar Council", "PB-2020-1252", 1500, "pending", 0, 0, ["English", "Urdu"]),
    ("Adv. Rehan Abbasi", "rehan@example.com", "+923211234572", "property", "Islamabad", 18, "Islamabad Bar Council", "ICT-2008-1289", 3500, "approved", 4.7, 72, ["English", "Urdu"]),
    ("Adv. Fatima Zahra", "fatima@example.com", "+923211234573", "family", "Peshawar", 11, "KP Bar Council", "KP-2015-1326", 1800, "rejected", 0, 0, ["Urdu", "Pashto"]),
    ("Adv. Imran Gill", "imran@example.com", "+923211234574", "property", "Multan", 8, "Punjab Bar Council", "PB-2018-1363", 2200, "suspended", 4.2, 11, ["Urdu", "Punjabi", "Saraiki"]),
]
BIO = {"family": "Focuses on khula, maintenance, guardianship and custody matters, with a calm, plain-language approach to sensitive family disputes.",
       "property": "Handles tenancy, eviction, possession and title disputes, helping clients understand documents before they reach court."}
ADMIN_PERMS = {"maryam@example.com": ["users.view", "users.suspend", "lawyers.view", "lawyers.verify", "cases.view", "kb.view", "kb.verify",
                                      "kb.retire", "reports.view", "audit.view"],
               "usman@example.com": ["cases.view", "reports.view"]}


def user(db, email, name, role, pw, phone=None, city=None, status="active"):
    found = db.users.find_one({"email": email})
    if found:
        return found, False
    t = now()
    doc = {"email": email, "phone": phone, "passwordHash": hash_password(pw), "role": role, "status": status, "fullName": name, "city": city,
           "preferredLanguage": "en", "emailVerifiedAt": t, "phoneVerifiedAt": t if phone else None,
           "security": {"failedLoginCount": 0, "lockedUntil": None, "lastLoginAt": None, "passwordChangedAt": t, "tokenVersion": 0},
           "deletedAt": None, "createdAt": t, "updatedAt": t}
    doc["_id"] = db.users.insert_one(doc).inserted_id
    return doc, True


def main():
    if settings.app_env != "development":
        sys.exit(f"Refusing to seed: APP_ENV is '{settings.app_env}', demo data is for development only.")
    local_only("add demo data")
    db = get_db()
    ensure_schema(db)
    seed_rbac(db, now())
    t = now()
    made = 0

    # administrators
    for email, name, role, status in [("admin@example.com", "Hamza Rauf", "super_admin", "active"),
                                      ("maryam@example.com", "Maryam Khalid", "admin", "active"),
                                      ("usman@example.com", "Usman Tariq", "admin", "inactive")]:
        u, new = user(db, email, name, "admin", ADMIN_PW)
        made += new
        db.administrators.update_one({"userId": u["_id"]}, {"$setOnInsert": {"userId": u["_id"], "roleCode": role, "permissions": ADMIN_PERMS.get(email, []),
                                                                            "status": status, "createdBy": None, "createdAt": t, "updatedAt": t}}, upsert=True)
    super_id = db.users.find_one({"email": "admin@example.com"})["_id"]

    # citizens
    citizen, new = user(db, "ali@example.com", "Muhammad Ali", "citizen", CITIZEN_PW, "+923001234567", "Islamabad")
    made += new
    for name, email, city in [("Ayesha Malik", "ayesha.malik@example.com", "Lahore"), ("Bilal Ahmed", "bilal.ahmed@example.com", "Karachi")]:
        made += user(db, email, name, "citizen", CITIZEN_PW, None, city)[1]

    # lawyers
    lawyer_ids = {}
    for name, email, phone, area, city, yrs, bar, enrol, fee, status, rating, reviews, langs in LAWYERS:
        u, new = user(db, email, name, "lawyer", LAWYER_PW, phone, city)
        made += new
        lp = db.lawyers.find_one({"userId": u["_id"]})
        if not lp:
            lp = {"userId": u["_id"], "barCouncil": bar, "enrolmentNo": enrol, "practiceAreas": [area],
                  "specialization": "Family Law" if area == "family" else "Property Disputes", "experienceYears": yrs, "city": city,
                  "languages": langs, "consultationFee": {"amount": fee, "currency": "PKR"}, "feeRange": {"min": fee * 2, "max": fee * 4},
                  "bio": BIO[area], "verificationStatus": status, "verifiedAt": t if status == "approved" else None,
                  "ratingAvg": float(rating), "reviewCount": reviews, "createdAt": t, "updatedAt": t}
            lp["_id"] = db.lawyers.insert_one(lp).inserted_id
            decisions = [] if status == "pending" else [{"decision": {"approved": "approved", "rejected": "rejected", "suspended": "suspended"}[status],
                                                         "reason": None if status == "approved" else "Sample decision (demo data)",
                                                         "adminId": super_id, "adminRole": "super_admin", "at": t}]
            db.lawyer_verifications.insert_one({"lawyerId": lp["_id"], "status": "submitted" if status == "pending" else status,
                                                "documents": [], "decisions": decisions, "createdAt": t, "updatedAt": t})
        lawyer_ids[email] = lp

    # one active case for the demo citizen, handled by Adv. Daniyal Qureshi (matches the front-end story)
    if not db.cases.find_one({"ownerId": citizen["_id"]}):
        daniyal = lawyer_ids["daniyal@example.com"]
        conv_id = db.conversations.insert_one({
            "citizenId": citizen["_id"], "lawyerId": daniyal["_id"], "participants": [citizen["_id"], daniyal["userId"]], "status": "accepted",
            "problem": "My landlord gave me a verbal notice to vacate my shop within a week. I have a written agreement and my rent is paid.",
            "source": "ai_chat", "caseId": None, "preferredMode": "online", "preferredTime": None,
            "consent": {"sharedItems": ["case_summary", "ai_guidance"], "grantedAt": t - timedelta(days=2), "revokedAt": None},
            "declineReason": None, "acceptedAt": t - timedelta(days=2), "lastMessageAt": t - timedelta(hours=3),
            "createdAt": t - timedelta(days=2), "updatedAt": t - timedelta(hours=3)}).inserted_id
        num = next_seq(db, "case", 2041)
        hist = [("submitted", 5), ("under_review", 4), ("lawyer_assigned", 2), ("in_progress", 1)]
        case_id = db.cases.insert_one({
            "caseNumber": f"PK-{num}", "ownerId": citizen["_id"], "lawyerId": daniyal["_id"], "conversationId": conv_id,
            "title": "Landlord notice to vacate in 7 days", "legalArea": "property", "topic": "Tenancy and eviction",
            "facts": "Tenant of a shop for 4 years under a written agreement; rent paid monthly; verbal notice to vacate in 7 days.",
            "status": "in_progress", "statusHistory": [{"status": s, "note": None, "byUserId": None, "at": t - timedelta(days=d)} for s, d in hist],
            "checklist": [{"item": "Rent agreement", "isAvailable": True}, {"item": "Rent receipts", "isAvailable": True}, {"item": "Written notice (if any)", "isAvailable": False}],
            "closedAt": None, "deletedAt": None, "createdAt": t - timedelta(days=5), "updatedAt": t - timedelta(hours=1)}).inserted_id
        db.conversations.update_one({"_id": conv_id}, {"$set": {"caseId": case_id}})
        for i, (who, body) in enumerate([(daniyal["userId"], "Assalam o Alaikum. I have read your summary and the sections the assistant found."),
                                         (citizen["_id"], "Thank you. What should I do first?"),
                                         (daniyal["userId"], "Please share your rent agreement here so I can check the notice clause.")]):
            db.messages.insert_one({"conversationId": conv_id, "senderId": who, "body": body, "attachments": [], "readAt": t, "createdAt": t - timedelta(hours=5 - i)})
        db.appointments.insert_one({"lawyerId": daniyal["_id"], "citizenId": citizen["_id"], "caseId": case_id, "conversationId": conv_id,
                                    "scheduledAt": (t + timedelta(days=3)).replace(hour=11, minute=30, second=0, microsecond=0), "durationMinutes": 30,
                                    "mode": "online", "status": "confirmed", "notes": "First consultation", "cancelledBy": None, "cancelReason": None,
                                    "createdAt": t, "updatedAt": t})
        db.notifications.insert_many([
            {"recipientId": citizen["_id"], "category": "case_updates", "title": "Your lawyer posted an update",
             "body": f"Case PK-{num}: notice drafted, awaiting your approval.", "link": f"/user/cases/PK-{num}", "readAt": None, "createdAt": t - timedelta(hours=1)},
            {"recipientId": citizen["_id"], "category": "lawyer_responses", "title": "Adv. Daniyal Qureshi replied",
             "body": "Please share your rent agreement here so I can check the notice clause.", "link": f"/user/messages?c={conv_id}", "readAt": None, "createdAt": t - timedelta(hours=3)},
            {"recipientId": citizen["_id"], "category": "system", "title": "Welcome to the platform",
             "body": "Answers cover Pakistani property and family law only.", "link": "/user/dashboard", "readAt": t, "createdAt": t - timedelta(days=7)},
        ])
    sana = lawyer_ids["sana@example.com"]
    if not db.notifications.find_one({"recipientId": sana["userId"]}):
        db.notifications.insert_one({"recipientId": sana["userId"], "category": "verification", "title": "Profile verified",
                                     "body": "An administrator approved your bar council details. You now appear in Find a Lawyer.",
                                     "link": "/lawyer/profile", "readAt": None, "createdAt": t})
    if not db.notifications.find_one({"recipientId": super_id}):
        db.notifications.insert_one({"recipientId": super_id, "category": "verification", "title": "Lawyer registrations awaiting review",
                                     "body": "Two sample lawyers are pending verification.", "link": "/admin/lawyers", "readAt": None, "createdAt": t})
    print(f"Demo data ready in '{settings.mongodb_db}' ({made} new accounts). Logins: ali@example.com / sana@example.com / admin@example.com / maryam@example.com")


if __name__ == "__main__":
    main()
