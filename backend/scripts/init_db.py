"""Create collections, validators, indexes and RBAC reference data. Idempotent, never deletes anything.

    python -m scripts.init_db
"""
from app.config import settings
from app.db import get_db, ping
from app.schema import IX, ensure_schema, seed_rbac
from app.utils import now


def main():
    info = ping()
    print(f"Connected to MongoDB {info['server']} at {settings.mongodb_host}, database '{settings.mongodb_db}'")
    db = get_db()
    rep = ensure_schema(db)
    seed_rbac(db, now())
    print(f"Collections created: {', '.join(rep['created']) or 'none'}")
    print(f"Validators refreshed: {len(rep['updated'])}")
    total = sum(len(list(db[c].list_indexes())) for c in IX)
    print(f"Indexes in place: {total} (including _id)")
    print(f"Roles: {db.roles.count_documents({})}, permissions: {db.permissions.count_documents({})}")


if __name__ == "__main__":
    main()
