"""Two-factor login with an authenticator app (TOTP, RFC 6238: 6 digits, 30 seconds, SHA-1). No outside service is needed.
The secret is stored encrypted, a code works once, and ten recovery codes (stored as hashes) help when the phone is lost."""
import base64
import hashlib
import hmac
import secrets
import struct
import time
from datetime import timedelta
from urllib.parse import quote

import jwt
from fastapi import HTTPException
from pymongo.database import Database

from ..config import settings
from ..security import take, token_hash
from ..utils import now
from . import vault

STEP, ISSUER = 30, "AI Legal Advisor"


def code_at(secret: bytes, step: int) -> str:
    h = hmac.new(secret, struct.pack(">Q", step), hashlib.sha1).digest()
    o = h[-1] & 15
    return f"{(struct.unpack('>I', h[o:o + 4])[0] & 0x7FFFFFFF) % 1_000_000:06d}"


def _match(secret: bytes, code: str, after: int) -> int | None:
    """The time step a code belongs to. One step before and after is accepted, because phone clocks differ."""
    t = int(time.time()) // STEP
    return next((s for s in (t, t - 1, t + 1) if s > after and hmac.compare_digest(code_at(secret, s), code)), None)


def _open(user: dict, field: str) -> bytes:
    sealed = (user.get("twoFactor") or {}).get(field)
    secret = vault.unseal(sealed, f"2fa:{user['_id']}") if sealed and vault.ready() else None
    if secret is None:
        raise HTTPException(409, "Start the two-factor setup again.")
    return secret


def is_on(user: dict) -> bool:
    return bool((user.get("twoFactor") or {}).get("enabledAt"))


def start(db: Database, user: dict) -> dict:
    if not vault.ready():
        raise HTTPException(503, "Two-factor login is not available on this server yet.")
    if is_on(user):
        raise HTTPException(409, "Two-factor login is already on.")
    secret = secrets.token_bytes(20)
    db.users.update_one({"_id": user["_id"]}, {"$set": {"twoFactor": {"pending": vault.seal(secret, f"2fa:{user['_id']}"), "enabledAt": None}, "updatedAt": now()}})
    key = base64.b32encode(secret).decode()
    return {"key": key, "uri": f"otpauth://totp/{quote(ISSUER)}:{quote(user['email'])}?secret={key}&issuer={quote(ISSUER)}"}


def confirm(db: Database, user: dict, code: str) -> list[str]:
    limit(db, user)
    secret = _open(user, "pending")
    step = _match(secret, code, 0)
    if step is None:
        raise HTTPException(400, "That code is not correct. Check the time on your phone and enter the newest code.")
    recovery = [f"{secrets.token_hex(3)}-{secrets.token_hex(3)}" for _ in range(10)]
    db.users.update_one({"_id": user["_id"]}, {"$set": {"twoFactor": {"secret": user["twoFactor"]["pending"], "enabledAt": now(), "lastStep": step,
                                                                      "recovery": [_hash(user, c) for c in recovery]}, "updatedAt": now()}})
    return recovery


def _hash(user: dict, code: str) -> str:
    return token_hash(f"{user['_id']}:recovery:{code.strip().lower()}")


def limit(db: Database, user: dict) -> None:
    if not take(db, f"2fa:{user['_id']}", 10, 900):
        raise HTTPException(429, "Too many wrong codes. Try again in 15 minutes.")


def check(db: Database, user: dict, code: str) -> str:
    """'app' or 'recovery'. A code that was used cannot be used again, also not by two requests at once."""
    limit(db, user)
    code = code.strip().replace(" ", "")
    if code.isdigit() and len(code) == 6:
        last = user["twoFactor"].get("lastStep") or 0
        step = _match(_open(user, "secret"), code, last)
        if step and db.users.update_one({"_id": user["_id"], "twoFactor.lastStep": {"$lt": step}}, {"$set": {"twoFactor.lastStep": step}}).modified_count:
            return "app"
    elif db.users.update_one({"_id": user["_id"], "twoFactor.recovery": _hash(user, code)}, {"$pull": {"twoFactor.recovery": _hash(user, code)}}).modified_count:
        return "recovery"
    raise HTTPException(400, "That code is not correct. Enter the newest code from your app, or a recovery code.")


# ---------------------------------------------------------------- between the password and the code
def ticket(user: dict, remember: bool) -> str:
    return jwt.encode({"sub": str(user["_id"]), "typ": "2fa", "tv": user["security"]["tokenVersion"], "rem": remember, "adm": user["role"] == "admin",
                       "iss": settings.jwt_issuer, "exp": now() + timedelta(minutes=5)}, settings.jwt_secret, "HS256")


def read_ticket(raw: str) -> dict:
    try:
        data = jwt.decode(raw, settings.jwt_secret, algorithms=["HS256"], issuer=settings.jwt_issuer, options={"require": ["exp", "sub", "iss"]})
    except jwt.InvalidTokenError:
        data = {}
    if data.get("typ") != "2fa":
        raise HTTPException(401, "This took too long. Please log in again.")
    return data
