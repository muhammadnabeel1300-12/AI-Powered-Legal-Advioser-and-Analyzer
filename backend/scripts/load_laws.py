"""Loads backend/data/laws/*.json into the knowledge base (legal_sources + legal_sections).

    python -m scripts.load_laws                 adds what is missing, changes nothing else
    python -m scripts.load_laws --refresh       also replaces the sections of laws whose text changed

New laws arrive as "awaiting review". Nobody but an administrator marks a law verified, and only verified laws are used.
A law whose text changes goes back to "awaiting review"."""
import json
import sys
from pathlib import Path

from app.db import get_db
from app.schema import ensure_schema
from app.utils import now

SCOPE = {"Punjab": "punjab", "Islamabad": "islamabad", "Pakistan": "pakistan", "Sindh": "sindh", "Khyber Pakhtunkhwa": "kp", "Balochistan": "balochistan"}
FEDERAL_IN_PUNJAB = {"8c", "36a", "8a", "777a", "177"}      # federal Acts, published in the version that applies in Punjab
PART = 18000


def load(db, folder: Path, refresh: bool = False) -> list[str]:
    log = []
    for f in sorted(folder.glob("*.json")):
        d, t = json.loads(f.read_text(encoding="utf-8")), now()
        scope = "punjab_version" if f.stem in FEDERAL_IN_PUNJAB else SCOPE[d["appliesIn"]]
        secs = [(s["no"], s["heading"] or None, s["text"][:PART]) for s in d["sections"]]
        assert all(len(s["text"]) <= PART for s in d["sections"]), f"{f.name}: a section is too long"
        src = db.legal_sources.find_one({"title": d["title"], "year": d["year"]})
        if src:
            old = [(x["sectionNo"], x.get("heading"), x["text"]) for x in db.legal_sections.find({"sourceId": src["_id"]})]
            if sorted(old, key=str) == sorted(secs, key=str):
                log.append(f"same      {d['title']}")
                continue
            if old and not refresh:
                log.append(f"different {d['title']} (use --refresh to replace its text)")
                continue
            sid = src["_id"]
            db.legal_sources.update_one({"_id": sid}, {"$set": {"status": "awaiting_review", "verifiedBy": None, "verifiedAt": None, "updatedAt": t}})
            db.legal_sections.delete_many({"sourceId": sid})
        else:
            sid = db.legal_sources.insert_one({"title": d["title"], "type": d["type"], "year": d["year"], "legalArea": d["legalArea"], "officialUrl": d["officialUrl"], "appliesIn": scope,
                                               "status": "awaiting_review", "sectionCount": 0, "addedBy": None, "verifiedBy": None, "verifiedAt": None, "createdAt": t, "updatedAt": t}).inserted_id
        db.legal_sections.insert_many([{"sourceId": sid, "sectionNo": n, "heading": h, "text": x, "chunkIndex": 0, "createdAt": t, "updatedAt": t} for n, h, x in secs])
        db.legal_sources.update_one({"_id": sid}, {"$set": {"sectionCount": len(secs), "appliesIn": scope, "officialUrl": d["officialUrl"], "updatedAt": now()}})
        log.append(f"loaded    {d['title']}: {len(secs)} sections")
    return log


if __name__ == "__main__":
    db = get_db()
    print("Database:", db.name)
    ensure_schema(db)
    print("\n".join(load(db, Path(__file__).parents[1] / "data" / "laws", "--refresh" in sys.argv)))
