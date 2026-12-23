"""Passwords (bcrypt), access tokens (JWT, short-lived) and opaque one-time tokens (stored only as HMAC hashes)."""
import hashlib
import hmac
import secrets
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import HTTPException, Request

from .config import settings

BCRYPT_ROUNDS = 12


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode()[:72], bcrypt.gensalt(BCRYPT_ROUNDS)).decode()


def check_password(pw: str, hashed: str | None) -> bool:
    if not hashed:
        return False
    try:
        return bcrypt.checkpw(pw.encode()[:72], hashed.encode())
    except ValueError:
        return False


# A fixed hash so a login for an unknown e-mail costs the same time as a real one (no user enumeration by timing).
DUMMY_HASH = bcrypt.hashpw(b"not-a-real-password", bcrypt.gensalt(BCRYPT_ROUNDS)).decode()


def make_access_token(user: dict, admin_role: str | None = None, session: str | None = None) -> tuple[str, int]:
    ttl = settings.access_token_minutes * 60
    now = datetime.now(timezone.utc)
    claims = {"sub": str(user["_id"]), "role": user["role"], "tv": user["security"]["tokenVersion"],
              "iat": now, "exp": now + timedelta(seconds=ttl), "iss": settings.jwt_issuer, "typ": "access"}
    if admin_role:
        claims["adm"] = admin_role
    if session:
        claims["sid"] = session           # the refresh-token family, so logging out also ends this access token
    return jwt.encode(claims, settings.jwt_secret, "HS256"), ttl


def read_access_token(token: str) -> dict:
    data = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"], issuer=settings.jwt_issuer,
                      options={"require": ["exp", "sub", "iss"]})
    if data.get("typ") != "access":
        raise jwt.InvalidTokenError("wrong token type")
    return data


def token_hash(raw: str) -> str:
    """HMAC-SHA256 with the server secret: a leaked database does not reveal usable tokens or codes."""
    return hmac.new(settings.jwt_secret.encode(), raw.encode(), hashlib.sha256).hexdigest()


def new_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def new_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def password_problem(pw: str) -> str | None:
    if len(pw) < 8 or len(pw) > 128:
        return "Password must be 8 to 128 characters."
    if not any(c.islower() for c in pw) or not any(c.isupper() for c in pw):
        return "Password needs upper and lower case letters."
    if not any(c.isdigit() for c in pw):
        return "Password needs at least one number."
    if pw.isalnum():
        return "Password needs at least one symbol, such as @ or #."
    return None


# ---------------------------------------------------------------- per-IP rate limit (memory, per process)
_hits: dict[str, deque] = defaultdict(deque)


def client_ip(request: Request) -> str | None:
    """The visitor's address. Behind proxies it is the entry our own proxies added, counted from the right."""
    hops = settings.trusted_proxy_hops
    if hops > 0:
        chain = [x.strip() for x in request.headers.get("x-forwarded-for", "").split(",") if x.strip()]
        if chain:
            return chain[-min(hops, len(chain))][:64]
    return request.client.host if request.client else None


def rate_limit(bucket: str, limit: int, seconds: int):
    def check(request: Request):
        if settings.app_env == "test":
            return
        key = f"{bucket}:{client_ip(request) or '-'}"
        q, t = _hits[key], time.monotonic()
        while q and t - q[0] > seconds:
            q.popleft()
        if len(q) >= limit:
            raise HTTPException(429, "Too many requests. Please wait a minute and try again.")
        q.append(t)
    return check
