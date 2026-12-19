"""Uploaded files live on disk (or object storage later). MongoDB keeps only metadata and the storage key."""
import hashlib
import secrets
from pathlib import Path

from fastapi import HTTPException, UploadFile

from ..config import settings
from ..utils import now

MAGIC = {"application/pdf": [b"%PDF-"], "image/jpeg": [b"\xff\xd8\xff"], "image/png": [b"\x89PNG\r\n\x1a\n"]}
EXT = {"application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png"}


def root() -> Path:
    p = Path(settings.upload_dir).resolve()
    p.mkdir(parents=True, exist_ok=True)
    return p


def safe_name(name: str | None) -> str:
    base = Path(name or "document").name.replace("\x00", "")
    keep = "".join(c for c in base if c.isalnum() or c in " ._-()")[:180].strip(" .") or "document"
    return keep


async def save_upload(file: UploadFile) -> dict:
    """Checks type by content (not only by the name), size <= MAX_UPLOAD_MB, then writes under a random key."""
    limit = settings.max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if not data:
        raise HTTPException(422, "The file is empty.")
    if len(data) > limit:
        raise HTTPException(413, f"The file is larger than {settings.max_upload_mb} MB. Choose a smaller file.")
    mime = next((m for m, sigs in MAGIC.items() if any(data.startswith(s) for s in sigs)), None)
    if not mime:
        raise HTTPException(415, "Use a PDF, JPG or PNG file.")
    key = f"{now():%Y/%m}/{secrets.token_hex(16)}{EXT[mime]}"
    path = root() / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return {"fileName": safe_name(file.filename), "mimeType": mime, "sizeBytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(), "storage": {"provider": "local", "key": key}}


def full_path(key: str) -> Path:
    p = (root() / key).resolve()
    if root() not in p.parents:          # never serve a file outside the upload folder
        raise HTTPException(404, "File not found")
    return p


def remove(key: str):
    try:
        full_path(key).unlink(missing_ok=True)
    except HTTPException:
        pass
