"""Platform switches a Super Admin (or an admin with settings.edit) can change. Stored in the platform_settings collection."""
from pymongo.database import Database

DEFAULTS = {"citizenSignup": True, "lawyerSignup": True, "maintenance": False}


def platform(db: Database) -> dict:
    doc = db.platform_settings.find_one({"_id": "platform"}) or {}
    return {k: doc.get(k, v) for k, v in DEFAULTS.items()}
