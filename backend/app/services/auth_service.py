"""Sessions (refresh-token rotation), one-time codes and the shape of the signed-in user."""
import logging
import re
import secrets
import threading
from datetime import timedelta
from pathlib import Path

import httpx
from bson import ObjectId
from fastapi import HTTPException, Response
from pymongo.database import Database

from ..config import settings
from ..security import make_access_token, new_code, new_refresh_token, read_access_token, token_hash
from ..utils import now, out

PK_MOBILE = re.compile(r"^(?:\+92|0092|92|0)?(3\d{9})$")


def normalize_phone(value: str | None) -> str | None:
    if not value:
        return None
    m = PK_MOBILE.match(re.sub(r"[\s\-()]", "", value))
    return f"+92{m.group(1)}" if m else None


def find_by_identifier(db: Database, identifier: str) -> dict | None:
    ident = identifier.strip().lower()
    if "@" in ident:
        return db.users.find_one({"email": ident, "deletedAt": None})
    phone = normalize_phone(ident)
    return db.users.find_one({"phone": phone, "deletedAt": None}) if phone else None


# ---------------------------------------------------------------- refresh tokens (opaque, rotated, stored hashed)
def issue_session(db: Database, response: Response, user: dict, user_agent: str | None, remember: bool = False,
                  family: str | None = None) -> dict:
    admin = db.administrators.find_one({"userId": user["_id"]}) if user["role"] == "admin" else None
    family = family or secrets.token_hex(16)
    access, ttl = make_access_token(user, admin["roleCode"] if admin else None, family)
    raw = new_refresh_token()
    days = settings.refresh_token_days if remember else 1
    db.auth_tokens.insert_one({"userId": user["_id"], "purpose": "refresh", "tokenHash": token_hash(raw),
                               "familyId": family, "attempts": 0,
                               "expiresAt": now() + timedelta(days=days), "usedAt": None, "revokedAt": None,
                               "userAgent": user_agent, "createdAt": now()})
    response.set_cookie(settings.refresh_cookie, raw, max_age=days * 86400 if remember else None, httponly=True,
                        secure=settings.cookie_secure, samesite="strict", path="/api/auth")
    return {"accessToken": access, "tokenType": "Bearer", "expiresIn": ttl, "user": public_user(db, user)}


def rotate_session(db: Database, response: Response, raw: str | None, user_agent: str | None) -> dict:
    if not raw:
        raise HTTPException(401, "Please log in")
    tok = db.auth_tokens.find_one({"tokenHash": token_hash(raw), "purpose": "refresh"})
    if not tok or tok["expiresAt"] < now():
        clear_cookie(response)
        raise HTTPException(401, "Your session has ended. Please log in again")
    # one atomic claim: if two requests bring the same token, only the first can use it
    claimed = None if tok.get("usedAt") or tok.get("revokedAt") else db.auth_tokens.find_one_and_update(
        {"_id": tok["_id"], "usedAt": None, "revokedAt": None}, {"$set": {"usedAt": now()}})
    if not claimed:
        # a used token came back: it was probably stolen. End the whole family.
        db.auth_tokens.update_many({"familyId": tok["familyId"], "revokedAt": None}, {"$set": {"revokedAt": now()}})
        clear_cookie(response)
        raise HTTPException(401, "Your session has ended. Please log in again")
    user = db.users.find_one({"_id": tok["userId"], "deletedAt": None})
    if not user or user["status"] != "active":
        clear_cookie(response)
        raise HTTPException(401, "Your session has ended. Please log in again")
    remember = (tok["expiresAt"] - tok["createdAt"]) > timedelta(days=1, minutes=1)
    return issue_session(db, response, user, user_agent, remember, tok["familyId"])


def revoke_refresh(db: Database, raw: str | None, access: str | None = None):
    """End this session: its refresh tokens and (through the family id in the token) its access tokens."""
    families = set()
    if raw:
        tok = db.auth_tokens.find_one({"tokenHash": token_hash(raw), "purpose": "refresh"})
        if tok:
            families.add(tok["familyId"])
    if access:
        try:
            families.add(read_access_token(access).get("sid"))
        except Exception:           # expired or invalid: nothing left to end
            pass
    for f in families - {None}:
        db.auth_tokens.update_many({"familyId": f, "revokedAt": None}, {"$set": {"revokedAt": now()}})


def revoke_all(db: Database, user_id: ObjectId):
    """Log out everywhere: refresh tokens revoked and every access token invalid (tokenVersion + 1)."""
    db.auth_tokens.update_many({"userId": user_id, "purpose": "refresh", "revokedAt": None}, {"$set": {"revokedAt": now()}})
    db.users.update_one({"_id": user_id}, {"$inc": {"security.tokenVersion": 1}, "$set": {"updatedAt": now()}})


def clear_cookie(response: Response):
    response.delete_cookie(settings.refresh_cookie, path="/api/auth", httponly=True, secure=settings.cookie_secure, samesite="strict")


# ---------------------------------------------------------------- 6-digit codes (account verification, password reset)
def send_code(db: Database, user: dict, purpose: str) -> dict:
    """Creates a code (only its hash is stored) and e-mails it. Without an e-mail service the code goes to backend/outbox;
    in production there is then no way to read it, so none is made and the caller must not ask for one."""
    if not settings.can_deliver_codes:
        return {"required": False, "sentTo": None}
    db.auth_tokens.update_many({"userId": user["_id"], "purpose": purpose, "usedAt": None}, {"$set": {"revokedAt": now()}})
    code = new_code()
    db.auth_tokens.insert_one({"userId": user["_id"], "purpose": purpose, "tokenHash": token_hash(f"{user['_id']}:{purpose}:{code}"),
                               "attempts": 0, "expiresAt": now() + timedelta(minutes=settings.code_minutes),
                               "usedAt": None, "revokedAt": None, "createdAt": now()})
    _deliver(user, purpose, code)
    res = {"sentTo": _mask(user), "expiresInMinutes": settings.code_minutes}
    if settings.dev_expose_codes:
        res["devCode"] = code           # development only (config refuses this in production)
    return res


def check_code(db: Database, user: dict, purpose: str, code: str, consume: bool) -> None:
    tok = db.auth_tokens.find_one({"userId": user["_id"], "purpose": purpose, "usedAt": None, "revokedAt": None,
                                   "expiresAt": {"$gt": now()}}, sort=[("createdAt", -1)])
    if not tok:
        raise HTTPException(400, "This code has expired. Ask for a new code.")
    # count the attempt first, in one step, so parallel guesses cannot pass the limit
    if not db.auth_tokens.find_one_and_update({"_id": tok["_id"], "attempts": {"$lt": settings.max_code_attempts}}, {"$inc": {"attempts": 1}}):
        raise HTTPException(429, "Too many wrong codes. Ask for a new code.")
    if tok["tokenHash"] != token_hash(f"{user['_id']}:{purpose}:{code}"):
        raise HTTPException(400, "That code is not correct. Check the message and try again.")
    if not consume:
        db.auth_tokens.update_one({"_id": tok["_id"]}, {"$inc": {"attempts": -1}})
    elif not db.auth_tokens.find_one_and_update({"_id": tok["_id"], "usedAt": None}, {"$set": {"usedAt": now()}}):
        raise HTTPException(400, "This code was already used. Ask for a new code.")


def _mask(user: dict) -> str:
    name, _, domain = user["email"].partition("@")
    return f"{name[:2]}***@{domain}"


def _deliver(user: dict, purpose: str, code: str):
    if settings.app_env == "test":
        return
    if settings.sends_email:          # in the background: the answer takes the same time whether or not the account exists
        threading.Thread(target=_email, args=(user["email"], purpose, code), daemon=True).start()
    else:
        _outbox(user, purpose, code)


def _email(to: str, purpose: str, code: str):
    what = "reset your password" if purpose == "reset_password" else "verify your account"
    try:
        httpx.post("https://api.brevo.com/v3/smtp/email", headers={"api-key": settings.brevo_api_key}, timeout=15, json={
            "sender": {"email": settings.email_from, "name": "AI Legal Advisor and Analyzer"}, "to": [{"email": to}],
            "subject": f"Your code to {what}",
            "textContent": f"Your code to {what} is {code}. It expires in {settings.code_minutes} minutes.\n\nIf you did not ask for it, ignore this message."}).raise_for_status()
    except httpx.HTTPError as e:      # never log the code or the address
        logging.getLogger("uvicorn.error").error("Could not send a %s e-mail: %s", purpose, type(e).__name__)


def _outbox(user: dict, purpose: str, code: str):
    folder = Path(settings.outbox_dir)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{now():%Y%m%d-%H%M%S}-{purpose}-{user['_id']}.txt").write_text(
        f"To: {user['email']}\nSubject: Your code\n\nYour {purpose.replace('_', ' ')} code is {code}. It expires in {settings.code_minutes} minutes.\n",
        encoding="utf-8")


# ---------------------------------------------------------------- the signed-in user as the front end sees it
PORTAL = {"citizen": "user", "lawyer": "lawyer", "admin": "admin"}


def public_user(db: Database, user: dict) -> dict:
    u = {k: user.get(k) for k in ("_id", "email", "phone", "role", "status", "fullName", "city", "preferredLanguage",
                                   "emailVerifiedAt", "phoneVerifiedAt", "createdAt")}
    u["mutedCategories"] = user.get("mutedCategories") or []
    u["hasPassword"] = user.get("passwordSet") is not False
    u["twoFactor"] = bool((user.get("twoFactor") or {}).get("enabledAt"))
    u["mustChangePassword"] = bool(user["security"].get("mustChangePassword"))
    u["lastLoginAt"] = user["security"].get("lastLoginAt")
    u["portal"] = PORTAL[user["role"]]
    if user["role"] == "lawyer":
        lp = db.lawyers.find_one({"userId": user["_id"]})
        u["lawyer"] = out(lp) if lp else None
    if user["role"] == "admin":
        from ..deps import effective_permissions
        perms = effective_permissions(db, dict(user))
        adm = db.administrators.find_one({"userId": user["_id"]})
        u["admin"] = {"id": str(adm["_id"]), "roleCode": adm["roleCode"], "status": adm["status"], "permissions": sorted(perms)} if adm else None
    return out(u)
