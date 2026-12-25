"""Encryption of stored files and two-factor secrets (AES-256-GCM). The key is DATA_KEY, which is never stored in the database."""
import base64
import binascii
import os

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from ..config import settings


def _key() -> bytes | None:
    if not settings.data_key:
        return None
    try:
        key = base64.b64decode(settings.data_key, validate=True)
    except binascii.Error:
        key = b""
    if len(key) != 32:
        raise RuntimeError("DATA_KEY must be 32 random bytes in base64. Make one with: python -m scripts.new_key")
    return key


_key()      # a wrong key stops the server at start, not at the first upload


def ready() -> bool:
    return bool(settings.data_key)


def seal(data: bytes, label: str) -> bytes:
    """label: what the data belongs to. The same label is needed to open it, so records cannot be swapped."""
    nonce = os.urandom(12)
    return nonce + AESGCM(_key()).encrypt(nonce, data, label.encode())


def unseal(data: bytes, label: str) -> bytes | None:
    """None when the key is wrong or the data was changed."""
    try:
        return AESGCM(_key()).decrypt(data[:12], data[12:], label.encode())
    except (InvalidTag, TypeError):
        return None
