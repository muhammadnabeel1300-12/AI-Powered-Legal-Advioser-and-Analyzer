"""Uploaded files live on disk, or in MongoDB GridFS when STORAGE_PROVIDER=gridfs. case_documents keeps the metadata and the storage key."""
import hashlib
import logging
import secrets
from pathlib import Path

from fastapi import HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from gridfs import GridFSBucket
from gridfs.errors import NoFile

from ..config import settings
from ..db import get_db
from ..utils import now
from . import file_check, vault

def root() -> Path:
    p = Path(settings.upload_dir).resolve()
    p.mkdir(parents=True, exist_ok=True)
    return p


def safe_name(name: str | None) -> str:
    base = Path(name or "document").name.replace("\x00", "")
    keep = "".join(c for c in base if c.isalnum() or c in " ._-()")[:180].strip(" .") or "document"
    return keep


async def save_upload(file: UploadFile, scans_only: bool = False) -> dict:
    """Checks the size and the content (services/file_check.py), then stores the file under a random key."""
    limit = settings.max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if not data:
        raise HTTPException(422, "The file is empty.")
    if len(data) > limit:
        raise HTTPException(413, f"The file is larger than {settings.max_upload_mb} MB. Choose a smaller file.")
    mime = await run_in_threadpool(file_check.check, data, file.filename or "", scans_only)
    return {"fileName": safe_name(file.filename), "mimeType": mime, "sizeBytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
            "storage": await run_in_threadpool(put, data, file_check.EXT[mime])}


def put(data: bytes, ext: str) -> dict:
    """Writes the bytes, encrypted when a DATA_KEY is set, and returns where they are."""
    key = f"{now():%Y/%m}/{secrets.token_hex(16)}{ext}"
    sealed = vault.ready()
    if sealed:
        data = vault.seal(data, key)
    if settings.storage_provider == "gridfs":
        _bucket().upload_from_stream(key, data)
    else:
        path = root() / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return {"provider": settings.storage_provider, "key": key, "encrypted": sealed}


def _bucket() -> GridFSBucket:
    return GridFSBucket(get_db(), bucket_name="uploads")


def full_path(key: str) -> Path:
    p = (root() / key).resolve()
    if root() not in p.parents:          # never serve a file outside the upload folder
        raise HTTPException(404, "File not found")
    return p


def read(stored: dict) -> bytes | None:
    """The file's bytes, or None when it is no longer stored. Each record says where its own file is and whether it is encrypted."""
    data = _raw(stored)
    if data is None or not stored.get("encrypted"):
        return data
    plain = vault.unseal(data, stored["key"]) if vault.ready() else None
    if plain is None:
        logging.getLogger("uvicorn.error").error("A stored file could not be decrypted: DATA_KEY is missing or not the one it was stored with")
        raise HTTPException(500, "This file cannot be opened right now.")
    return plain


def _raw(stored: dict) -> bytes | None:
    if stored["provider"] == "gridfs":
        try:
            return _bucket().open_download_stream_by_name(stored["key"]).read()
        except NoFile:
            return None
    path = full_path(stored["key"])
    return path.read_bytes() if path.exists() else None


def remove(stored: dict):
    if stored["provider"] == "gridfs":
        bucket = _bucket()
        for f in list(bucket.find({"filename": stored["key"]})):
            bucket.delete(f._id)
        return
    try:
        full_path(stored["key"]).unlink(missing_ok=True)
    except HTTPException:
        pass
