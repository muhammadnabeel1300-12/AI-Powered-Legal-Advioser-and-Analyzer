"""Authentication and authorization dependencies (middleware for every protected route)."""
from bson import ObjectId
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pymongo.database import Database

from .db import get_db
from .schema import ALL_PERMISSIONS, SUPER_ONLY
from .security import client_ip, read_access_token
from .services.platform import platform

bearer = HTTPBearer(auto_error=False)


def current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: Database = Depends(get_db)) -> dict:
    """Valid access token + the account still exists, is active and the token was not revoked (tokenVersion)."""
    if not creds or creds.scheme.lower() != "bearer":
        raise HTTPException(401, "Please log in")
    try:
        data = read_access_token(creds.credentials)
        user = db.users.find_one({"_id": ObjectId(data["sub"]), "deletedAt": None})
    except Exception:
        raise HTTPException(401, "Your session has ended. Please log in again")
    if not user or user["status"] != "active" or data.get("tv") != user["security"]["tokenVersion"]:
        raise HTTPException(401, "Your session has ended. Please log in again")
    if data.get("sid") and db.auth_tokens.find_one({"familyId": data["sid"], "revokedAt": {"$ne": None}}, {"_id": 1}):
        raise HTTPException(401, "Your session has ended. Please log in again")          # logged out
    if user["role"] != "admin" and platform(db)["maintenance"]:
        raise HTTPException(503, "The platform is under maintenance. Please try again later.")
    user["permissions"] = effective_permissions(db, user)
    return user


def effective_permissions(db: Database, user: dict) -> set[str]:
    if user["role"] != "admin":
        role = db.roles.find_one({"code": user["role"]}, {"permissions": 1}) or {}
        return set(role.get("permissions", []))
    adm = db.administrators.find_one({"userId": user["_id"]})
    if not adm or adm["status"] != "active":
        return set()
    user["admin"] = adm
    if adm["roleCode"] == "super_admin":
        return set(ALL_PERMISSIONS)
    return set(adm.get("permissions", [])) - SUPER_ONLY      # defence in depth: never Super Admin rights


def require_role(*roles: str):
    def check(user: dict = Depends(current_user)) -> dict:
        if user["role"] not in roles:
            raise HTTPException(403, "This belongs to another portal")
        if user["role"] == "admin" and "admin" not in user:
            raise HTTPException(403, "Your administrator account is not active")
        return user
    return check


citizen = require_role("citizen")
lawyer_user = require_role("lawyer")
any_admin = require_role("admin")


def require_permission(code: str):
    """Admin endpoints: the admin must hold this permission (Super Admin holds all)."""
    def check(user: dict = Depends(any_admin)) -> dict:
        if code not in user["permissions"]:
            raise HTTPException(403, "Your admin account does not have permission for this action. Ask the Super Admin.")
        return user
    return check


def super_admin(user: dict = Depends(any_admin)) -> dict:
    if user["admin"]["roleCode"] != "super_admin":
        raise HTTPException(403, "Only the Super Admin can do this")
    return user


def lawyer_profile(user: dict = Depends(lawyer_user), db: Database = Depends(get_db)) -> dict:
    lp = db.lawyers.find_one({"userId": user["_id"]})
    if not lp:
        raise HTTPException(403, "Lawyer profile not found")
    lp["user"] = user
    return lp


def verified_lawyer(lp: dict = Depends(lawyer_profile)) -> dict:
    if lp["verificationStatus"] != "approved":
        raise HTTPException(403, "An administrator must verify your account first")
    return lp


def must_be_approved(db: Database, user: dict) -> None:
    """Lawyers act for clients only while an administrator's approval stands (not pending, rejected or suspended)."""
    if user["role"] == "lawyer":
        lp = db.lawyers.find_one({"userId": user["_id"]}, {"verificationStatus": 1})
        if not lp or lp["verificationStatus"] != "approved":
            raise HTTPException(403, "An administrator must verify your account first")


def client_info(request: Request) -> dict:
    return {"ip": client_ip(request), "userAgent": (request.headers.get("user-agent") or "")[:300] or None}
