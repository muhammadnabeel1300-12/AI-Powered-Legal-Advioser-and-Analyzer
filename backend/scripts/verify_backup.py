"""Does a backup really restore? Loads it into a throwaway database on this computer, compares every record, and removes that database.

    python -m scripts.verify_backup                    makes a backup of the database in .env first (reads only), then checks it
    python -m scripts.verify_backup backups/<folder>   checks an existing backup

The database in .env is never written to."""
import sys
import time
from pathlib import Path

from bson import json_util
from pymongo import MongoClient

from app.schema import IX, ensure_schema
from scripts.backup import backup

LOCAL = "mongodb://127.0.0.1:27017"
text = lambda d: json_util.dumps(d, sort_keys=True, json_options=json_util.CANONICAL_JSON_OPTIONS)      # noqa: E731


def verify(folder: Path) -> list[str]:
    """Problems found; an empty list means the backup is complete."""
    c, name, bad = MongoClient(LOCAL, serverSelectionTimeoutMS=4000, tz_aware=True), f"insaaf_restore_check_{int(time.time() * 1000)}", []
    try:
        db = c[name]
        ensure_schema(db)
        for f in sorted(folder.glob("*.json")):
            docs = json_util.loads(f.read_text(encoding="utf-8"))
            if docs:
                db[f.stem].insert_many(docs, ordered=False)
            back = {text(d["_id"]): text(d) for d in db[f.stem].find()}
            same = sum(back.get(text(d["_id"])) == text(d) for d in docs)
            print(f"{f.stem}: {same} of {len(docs)} records identical")
            if same != len(docs) or len(back) != len(docs):
                bad.append(f"{f.stem}: {len(docs)} in the backup, {len(back)} restored, {same} identical")
        for coll, want in IX.items():
            have = set(db[coll].index_information())
            bad += [f"{coll}: index {i.document['name']} is missing" for i in want if i.document["name"] not in have]
        files = {d["filename"] for d in db["uploads.files"].find({}, {"filename": 1})}
        bad += [f"file of document {d['_id']} is missing" for d in db.case_documents.find({"deletedAt": None, "storage.provider": "gridfs"}, {"storage": 1}) if d["storage"]["key"] not in files]
    finally:
        c.drop_database(name)      # the throwaway copy made above
    return bad


if __name__ == "__main__":
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else backup()
    if not list(src.glob("*.json")):
        sys.exit(f"No backup in {src}")
    problems = verify(src)
    print("\n".join(problems) if problems else "The backup is complete and can be restored.")
    sys.exit(bool(problems))
