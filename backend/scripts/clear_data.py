"""Remove ALL records (demo, QA and real) from this app's database, keeping the structure, indexes, roles and permissions.

    python -m scripts.clear_data --yes

A backup is written to backups/ first (restore with: python -m scripts.backup --restore <folder>).
Only the database named in MONGODB_DB is touched; other databases on the server are never opened.
Uploaded files and outbox e-mails of the removed records are moved into the same backup folder.
"""
import shutil
import sys
from pathlib import Path

from app.config import settings
from app.db import get_db
from scripts.backup import backup
from scripts.guard import local_only

KEEP = {"roles", "permissions"}   # reference data from init_db


def main():
    if "--yes" not in sys.argv:
        sys.exit("This deletes every record in '%s'. Run again with --yes to confirm." % settings.mongodb_db)
    if settings.app_env == "production":
        sys.exit("Refusing to clear a production database.")
    local_only("delete every record")
    folder = backup()
    print(f"Backup written to {folder}")
    db = get_db()
    for name in sorted(db.list_collection_names()):
        if name in KEEP or name.startswith("system."):
            continue
        n = db[name].delete_many({}).deleted_count
        print(f"  {name}: {n} removed")
    for d in (settings.upload_dir, settings.outbox_dir):
        p = Path(d)
        if p.is_dir() and any(p.iterdir()):
            dest = Path(folder) / "files" / p.name
            dest.mkdir(parents=True, exist_ok=True)
            for child in p.iterdir():
                shutil.move(str(child), str(dest / child.name))
    print("Done. Create the first Super Admin with: python -m scripts.create_super_admin --email ... --name ...")


if __name__ == "__main__":
    main()
