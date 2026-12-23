"""The first Super Admin. There is no public admin registration: the account comes from backend/.env
(INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD) at the first start, or from scripts/create_super_admin.py."""
from pymongo.database import Database

from ..security import hash_password, password_problem
from ..utils import now


def create_super_admin(db: Database, email: str, password: str, name: str) -> None:
    problem = password_problem(password)
    if problem:
        raise ValueError(problem)
    t = now()
    uid = db.users.insert_one({
        "email": email.strip().lower(), "phone": None, "passwordHash": hash_password(password), "role": "admin", "status": "active",
        "fullName": name.strip() or "Super Admin", "city": None, "preferredLanguage": "en", "emailVerifiedAt": t, "phoneVerifiedAt": None,
        "security": {"failedLoginCount": 0, "lockedUntil": None, "lastLoginAt": None, "passwordChangedAt": t, "tokenVersion": 0},
        "deletedAt": None, "createdAt": t, "updatedAt": t}).inserted_id
    try:
        db.administrators.insert_one({"userId": uid, "roleCode": "super_admin", "permissions": [], "status": "active", "createdBy": None,
                                      "createdAt": t, "updatedAt": t})
    except Exception:
        db.users.delete_one({"_id": uid})
        raise


def ensure_initial_admin(db: Database, email: str, password: str, name: str = "Super Admin") -> bool:
    """Creates the Super Admin once. An existing Super Admin or an existing account is never changed."""
    if not email or not password or db.administrators.find_one({"roleCode": "super_admin"}) or db.users.find_one({"email": email.strip().lower()}):
        return False
    create_super_admin(db, email, password, name)
    return True
