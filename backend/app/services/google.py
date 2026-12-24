"""Checks the signed token a browser gets from "Sign in with Google". Nothing but the token is needed: no client secret."""
import logging
from functools import lru_cache

import jwt

from ..config import settings

log = logging.getLogger("ala.google")


@lru_cache(1)
def _keys():
    return jwt.PyJWKClient("https://www.googleapis.com/oauth2/v3/certs", cache_keys=True, timeout=8)


def read(credential: str) -> dict | None:
    """{sub, email, name} when Google signed this token for our site and has confirmed the e-mail address; otherwise None."""
    try:
        c = jwt.decode(credential, _keys().get_signing_key_from_jwt(credential).key, algorithms=["RS256"], audience=settings.google_client_id,
                       issuer=["https://accounts.google.com", "accounts.google.com"], options={"require": ["exp", "iat", "aud", "iss", "sub"]}, leeway=30)
    except jwt.PyJWTError as e:
        log.warning("google token refused: %s", type(e).__name__)
        return None
    if c.get("email_verified") is not True or not c.get("email"):
        return None
    return {"sub": c["sub"], "email": c["email"].strip().lower(), "name": " ".join(str(c.get("name") or c["email"].split("@")[0]).split())[:100]}
