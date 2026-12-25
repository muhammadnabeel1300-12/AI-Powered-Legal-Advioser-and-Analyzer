"""Encrypts files that were stored before encryption was added (24 December 2026 and earlier).

    python -m scripts.encrypt_files          only counts them
    python -m scripts.encrypt_files --yes    makes a backup, then stores each file again encrypted, checks it, and only then removes the old copy"""
import hashlib
import sys

from app.config import settings
from app.db import get_db
from app.services import storage, vault
from app.utils import now
from scripts.backup import backup

PLAIN = {"deletedAt": None, "storage.encrypted": {"$ne": True}}


def encrypt_all(db) -> tuple[int, int]:
    done = failed = 0
    for d in list(db.case_documents.find(PLAIN, {"storage": 1, "sha256": 1})):
        data = storage.read(d["storage"])
        if data is None or hashlib.sha256(data).hexdigest() != d["sha256"]:
            print(f"{d['_id']}: the stored file is missing or changed, left as it is")
            failed += 1
            continue
        new = storage.put(data, "." + d["storage"]["key"].rsplit(".", 1)[-1])
        if storage.read(new) != data or not db.case_documents.update_one({"_id": d["_id"], "storage.key": d["storage"]["key"]}, {"$set": {"storage": new, "updatedAt": now()}}).modified_count:
            storage.remove(new)
            failed += 1
            continue
        storage.remove(d["storage"])
        done += 1
    return done, failed


if __name__ == "__main__":
    db = get_db()
    n = db.case_documents.count_documents(PLAIN)
    print(f"Database {db.name} on {settings.mongodb_host}: {n} files are not encrypted")
    if n and "--yes" in sys.argv:
        if not vault.ready():
            sys.exit("Set DATA_KEY first (the same key as the server uses).")
        backup()
        print("%d encrypted, %d left as they were" % encrypt_all(db))
