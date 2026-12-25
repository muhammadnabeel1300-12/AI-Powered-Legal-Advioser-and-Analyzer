"""Adding and replacing the text of a law without a change to the program.

An administrator uploads the official file (PDF, Word, TXT, or JSON in the form of backend/data/laws). read() cuts it into sections,
replace() stores them. The text before is kept as a version, and the law goes back to "awaiting review"."""
import json
import re

from pymongo.database import Database

from ..utils import now
from . import doc_reader

PART, MOST = 18000, 1500
DASH = "\u2010-\u2015\u2e3a\u2e3b"
START = re.compile(r"^[\[“\"*\s]{0,4}(\d{1,3})\s?-?([A-Z]{0,2})\s?\.\s*(\S.*)$")


def order(no: str) -> tuple:
    m = re.match(r"(\d+)([A-Z]*)", no)
    return (int(m[1]), m[2]) if m else (10**6, no)


def _head(text: str) -> tuple[str | None, str]:
    text = re.sub(r"\s+", " ", text).strip()
    m = re.match(rf"^(.{{3,200}}?)\s*[.:]?\s*[{DASH}]+\s*(.+)$", text) or re.match(r"^([A-Z“\"][^.]{2,200})\.\s+(.+)$", text)
    return (m[1].strip(" .[]:"), m[2]) if m and len(m[1].split()) <= 30 else (None, text)


def cut(pages: list[dict]) -> list[dict]:
    """Sections by their numbers, in order. A list of contents before the text is recognised because the numbers begin again."""
    secs, first = [], ""
    for p in pages:
        for line in p["text"].split("\n"):
            m = START.match(line)
            if m:
                no, head = m[1] + m[2], re.sub(r"[^a-z]", "", m[3].lower())[:8]
                if m[1] == "1" and not m[2] and (not secs or head == first):
                    secs, first = [], head
                last = order(secs[-1]["no"]) if secs else (0, "")
                if order(no) > last and int(m[1]) - last[0] <= 5 and re.match(r"^[\[“\"(*A-Z]", m[3]):
                    secs.append({"no": no, "text": m[3], "page": p["page"]})
                    continue
            if secs and line.strip():
                secs[-1]["text"] += " " + line.strip()
    out = []
    for s in secs:
        head, text = _head(s["text"])
        out.append({"no": s["no"], "heading": head, "text": text, "page": s["page"]})
    return out


def read(data: bytes, mime: str | None) -> tuple[list[dict], list[str]]:
    """(sections, things the administrator should look at). ValueError: the file cannot be used."""
    if mime is None:
        try:
            got = json.loads(data.decode("utf-8-sig"))
            got = got["sections"] if isinstance(got, dict) else got
            secs = [{"no": str(s["no"]).strip(), "heading": (str(s.get("heading") or "").strip() or None), "text": str(s["text"]).strip(), "page": s.get("page") if isinstance(s.get("page"), int) and s["page"] > 0 else None} for s in got]
        except (ValueError, KeyError, TypeError, AttributeError):
            raise ValueError('The JSON file needs a list "sections" with "no", "heading" and "text".')
    else:
        pages = doc_reader.pages(data, mime, 4_000_000, 700)
        if not pages:
            raise ValueError("No readable text was found. A scanned file has to be turned into text first.")
        secs = cut(pages)
    if not secs:
        raise ValueError('No numbered sections were found. Each section should begin on its own line, for example "1. Short title.—".')
    if len(secs) > MOST:
        raise ValueError(f"The file has more than {MOST} sections.")
    seen, notes = set(), []
    for s in secs:
        if not s["text"] or not re.fullmatch(r"[\w .()-]{1,40}", s["no"]):
            raise ValueError(f"Section {s['no'][:20]} has no text or an unusual number.")
        if s["no"] in seen:
            raise ValueError(f"Section {s['no']} is in the file twice.")
        seen.add(s["no"])
        if len(s["text"]) > PART:
            raise ValueError(f"Section {s['no']} is longer than {PART} characters. Leave out the schedules or divide it.")
        s["heading"] = s["heading"][:300] if s["heading"] else None
    nums = {order(n)[0] for n in seen if n[:1].isdigit()}
    gaps = [n for n in range(1, max(nums, default=0)) if n not in nums]
    if gaps:
        notes.append("Not found: section " + ", ".join(map(str, gaps[:15])) + (" and more" if len(gaps) > 15 else "") + ". They may be repealed.")
    bare = [s["no"] for s in secs if not s["heading"]]
    if bare:
        notes.append("Without a heading: section " + ", ".join(bare[:15]) + (" and more" if len(bare) > 15 else "") + ".")
    long = [s["no"] for s in secs if len(s["text"]) > 9000]
    if long:
        notes.append("Unusually long, check that nothing else is in it: section " + ", ".join(long[:10]) + ".")
    return secs, notes


def current(db: Database, sid) -> list[dict]:
    rows = db.legal_sections.find({"sourceId": sid}, {"sectionNo": 1, "heading": 1, "text": 1, "page": 1})
    return sorted(({"no": r["sectionNo"], "heading": r.get("heading"), "text": r["text"], "page": r.get("page")} for r in rows), key=lambda s: (order(s["no"]), s["no"]))


def compare(old: list[dict], new: list[dict]) -> dict:
    a, b = ({s["no"]: (s.get("heading"), s["text"]) for s in x} for x in (old, new))
    return {"added": [n for n in b if n not in a], "removed": [n for n in a if n not in b], "changed": [n for n in b if n in a and a[n] != b[n]]}


def replace(db: Database, src: dict, secs: list[dict], reason: str | None = None, by=None, **meta) -> int:
    """Stores the new text and returns its version number. The law is hidden first, so nobody reads half a law."""
    t, sid, old = now(), src["_id"], current(db, src["_id"])
    version = src.get("version") or 1
    db.legal_sources.update_one({"_id": sid}, {"$set": {"status": "awaiting_review", "verifiedBy": None, "verifiedAt": None, "updatedAt": t}})
    if old:
        db.legal_source_versions.update_one({"sourceId": sid, "version": version}, {"$setOnInsert": {
            "textDate": src.get("textDate"), "wasVerified": src["status"] == "verified", "reason": reason, "sections": old, "replacedBy": by, "replacedAt": t}}, upsert=True)
        version += 1
    db.legal_sections.delete_many({"sourceId": sid})
    db.legal_sections.insert_many([{"sourceId": sid, "sectionNo": s["no"], "heading": s.get("heading") or None, "text": s["text"], "page": s.get("page"), "chunkIndex": 0, "createdAt": t, "updatedAt": t} for s in secs])
    db.legal_sources.update_one({"_id": sid}, {"$set": {"sectionCount": len(secs), "version": version, "updatedAt": now(), **meta}})
    return version
