"""Back up or restore the database as MongoDB Extended JSON (works without mongodump).

    python -m scripts.backup                      -> backups/<YYYYmmdd-HHMMSS>/<collection>.json
    python -m scripts.backup --restore <folder>   -> loads into EMPTY collections only

Restore never overwrites: a collection that already has documents is skipped and reported.
For large databases prefer mongodump / mongorestore (see MONGODB_SETUP.md).
"""
import argparse
import sys
from datetime import datetime
from pathlib import Path

from bson import json_util

from app.config import settings
from app.db import get_db


def backup() -> Path:
    db = get_db()
    folder = Path("backups") / datetime.now().strftime("%Y%m%d-%H%M%S")
    folder.mkdir(parents=True, exist_ok=True)
    for name in sorted(db.list_collection_names()):
        docs = list(db[name].find())
        (folder / f"{name}.json").write_text(json_util.dumps(docs, json_options=json_util.CANONICAL_JSON_OPTIONS), encoding="utf-8")
        print(f"{name}: {len(docs)} documents")
    print(f"Backup of '{settings.mongodb_db}' written to {folder.resolve()}")
    return folder


def restore(folder: Path):
    db = get_db()
    for f in sorted(folder.glob("*.json")):
        name = f.stem
        if db[name].estimated_document_count() > 0:
            print(f"{name}: skipped (collection is not empty)")
            continue
        docs = json_util.loads(f.read_text(encoding="utf-8"))
        if docs:
            db[name].insert_many(docs, ordered=False, bypass_document_validation=False)
        print(f"{name}: restored {len(docs)} documents")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--restore", type=Path, help="backup folder to restore from")
    a = ap.parse_args()
    if a.restore:
        if not a.restore.is_dir():
            sys.exit(f"No such folder: {a.restore}")
        restore(a.restore)
    else:
        backup()
