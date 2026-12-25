"""The first Super Admin. There is no public admin registration: the account comes from backend/.env
(SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD), through scripts/seed_super_admin.py or at the first start."""
import re

from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..security import hash_password, password_problem
from ..utils import now


def create_super_admin(db: Database, email: str, password: str, name: str, starting: bool = False) -> None:
    """starting: the password came from a settings file, so the portal asks the owner to choose a new one."""
    problem = password_problem(password)
    if problem:
        raise ValueError(problem)
    t = now()
    uid = db.users.insert_one({
        "email": email.strip().lower(), "phone": None, "passwordHash": hash_password(password), "role": "admin", "status": "active",
        "fullName": name.strip() or "Super Admin", "city": None, "preferredLanguage": "en", "emailVerifiedAt": t, "phoneVerifiedAt": None,
        "security": {"failedLoginCount": 0, "lockedUntil": None, "lastLoginAt": None, "passwordChangedAt": t, "tokenVersion": 0, "mustChangePassword": starting},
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
    create_super_admin(db, email, password, name, starting=True)
    return True


def seed_super_admin(db: Database, email: str, password: str, name: str = "Super Admin") -> str:
    """'created' or 'exists'. Safe to run any number of times: an existing account, and a password changed later, is left as it is."""
    email = email.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]{2,}", email):
        raise ValueError("SUPER_ADMIN_EMAIL must look like name@example.com.")
    user = db.users.find_one({"email": email})
    if user:
        adm = db.administrators.find_one({"userId": user["_id"]})
        if not adm or adm["roleCode"] != "super_admin":
            raise ValueError("This email already belongs to an account that is not a Super Admin. Use another email.")
        return "exists"
    try:
        create_super_admin(db, email, password, name, starting=True)
    except DuplicateKeyError:            # two runs at the same moment: the unique index on the email lets only one through
        return "exists"
    return "created"
