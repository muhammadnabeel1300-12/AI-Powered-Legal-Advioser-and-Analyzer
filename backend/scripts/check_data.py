"""Look for duplicate, orphaned or contradictory records in every collection. Read only: it never changes anything.

    python -m scripts.check_data            # exit code 1 when something is wrong
"""
import sys

from app.config import settings
from app.db import get_db
from app.schema import V
from app.services.data_check import problems


def main():
    db = get_db()
    print(f"Database: {settings.mongodb_db}")
    for name in sorted(db.list_collection_names()):
        print(f"  {name:22} {db[name].count_documents({}):>6}{'' if name in V else '   (not part of the schema)'}")
    bad = problems(db)
    print("\nNo duplicates, orphans or invalid records." if not bad else f"\n{len(bad)} problem(s):")
    for b in bad:
        print("  -", b)
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
