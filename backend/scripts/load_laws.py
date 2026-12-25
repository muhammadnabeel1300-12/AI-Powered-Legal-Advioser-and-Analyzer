"""Loads backend/data/laws/*.json into the knowledge base (legal_sources + legal_sections).

    python -m scripts.load_laws                 adds what is missing; the text of a law already there stays as it is
    python -m scripts.load_laws --refresh       also replaces the text of laws whose text changed (the text before is kept as a version)

New laws arrive as "awaiting review". Nobody but an administrator marks a law verified, and only verified laws are used.
A law whose text changes goes back to "awaiting review"."""
import json
import sys
from pathlib import Path

from app.db import get_db
from app.schema import ensure_schema
from app.services import law_text
from app.utils import now

SCOPE = {"Punjab": "punjab", "Islamabad": "islamabad", "Pakistan": "pakistan", "Sindh": "sindh", "Khyber Pakhtunkhwa": "kp", "Balochistan": "balochistan"}
FEDERAL_IN_PUNJAB = {"8c", "36a", "8a", "777a", "177"}      # federal Acts, published in the version that applies in Punjab


def load(db, folder: Path, refresh: bool = False) -> list[str]:
    log = []
    for f in sorted(folder.glob("*.json")):
        d, t = json.loads(f.read_text(encoding="utf-8")), now()
        assert all(len(s["text"]) <= law_text.PART for s in d["sections"]), f"{f.name}: a section is too long"
        secs = [{"no": s["no"], "heading": s["heading"] or None, "text": s["text"], "page": s.get("page")} for s in d["sections"]]
        meta = {"appliesIn": "punjab_version" if f.stem in FEDERAL_IN_PUNJAB else SCOPE[d["appliesIn"]], "officialUrl": d["officialUrl"]}
        meta |= {k: d[k] for k in ("textDate", "note", "amendments") if d.get(k)}
        src = db.legal_sources.find_one({"title": d["title"], "year": d["year"]})
        if src:
            old, diff = law_text.current(db, src["_id"]), None
            if old:
                diff = law_text.compare(old, secs)
                if not any(diff.values()):
                    log.append(f"same      {d['title']}")
                    continue
                if not refresh:
                    log.append(f"different {d['title']} (use --refresh to replace its text)")
                    continue
        else:
            src = {"title": d["title"], "type": d["type"], "year": d["year"], "legalArea": d["legalArea"], "officialUrl": d["officialUrl"], "status": "awaiting_review",
                   "sectionCount": 0, "addedBy": None, "verifiedBy": None, "verifiedAt": None, "createdAt": t, "updatedAt": t}
            src["_id"] = db.legal_sources.insert_one(src).inserted_id
        version = law_text.replace(db, src, secs, "Loaded again from the official file", **meta)
        log.append(f"loaded    {d['title']}: {len(secs)} sections, version {version}")
    return log


if __name__ == "__main__":
    db = get_db()
    print("Database:", db.name)
    ensure_schema(db)
    print("\n".join(load(db, Path(__file__).parents[1] / "data" / "laws", "--refresh" in sys.argv)))
