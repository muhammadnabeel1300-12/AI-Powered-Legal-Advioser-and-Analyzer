"""Turns the official PDFs of the six general laws into backend/data/laws/<key>.json, with the page of every section,
the date of the official file and the amending laws named in its footnotes.

    python -m scripts.parse_core <folder with the PDFs>        needs: pip install pymupdf

The words are never changed (see parse_laws.py). Schedules are left out; the note in the file says so."""
import json
import re
import sys
from pathlib import Path

from scripts.parse_laws import DASH, PC, START, lines, split

REVIEW = "Pakistan Code marks this law as “Under Review”."
# key: title, type, year, name on the official site, first line, line after the last section, note
CORE = {
    "const": ("Constitution of the Islamic Republic of Pakistan 1973", "Constitution", 1973, "9d8e2ecc414c6d3371ac41114b61a2c4", r"^\W*1\. The Republic and its", r"^\(Article 2A\)", "The Articles and the Objectives Resolution (Annex). The Schedules are not included."),
    "ppc": ("Pakistan Penal Code 1860", "Code", 1860, "d5622ea3f15bfa00b17d2cf7770a8434", r"^\W*1\. Title and extent", None, REVIEW),
    "crpc": ("Code of Criminal Procedure 1898", "Code", 1898, "7db1e56f0f1d39a6e67573ec6b0944e2", r"^\W*1\. ", r"^\W*SCHEDULE I\b", "The Schedules are not included. " + REVIEW),
    "cpc": ("Code of Civil Procedure 1908", "Code", 1908, "6598dabbad120033d4d42d717dcf9755", r"^\W*1\. Short title", r"^\(See section 121\)", "Sections 1 to 159 only. The First Schedule (Orders and Rules) is not included. " + REVIEW),
    "qso": ("Qanun-e-Shahadat Order 1984", "Order", 1984, "01031a2c8cddc523d08a0df0ec37d7d0", r"^\W*1\. Short title", None, None),
    "contract": ("Contract Act 1872", "Act", 1872, "8332a6df32386960ac7d81a5cf7aade2", r"^\W*1\. Short title", r"^\W*SCHEDULE\b", "Sections 76 to 123 and 239 to 266 were repealed by other laws."),
}
INSTRUMENT = re.compile(r"(?:the\s+)?((?:[A-Z][\w'’&().-]*|of|and|the|to|for|in|\(\w[^()]{2,60}\))(?:\s+(?:[A-Z][\w'’&.-]*|of|and|the|to|for|in|\([^()]{2,80}\)))*\s+(?:Act|Ordinance|Order|Ord\.|Amdt\.)),?\s*,?\s*((?:18|19|20)\d\d)")


def amendments(pdf) -> list[dict]:
    """The laws named in the footnotes as having changed the text: [{law, year}], oldest first."""
    import fitz
    got = {}
    for p in fitz.open(pdf):
        flat = re.sub(r"\s+", " ", p.get_text())
        for m in re.finditer(r"(?:Subs(?:\.|tituted)|Ins(?:\.|erted)|Added|Omitted|omitted|Rep\.|Repealed|Amended|amended|Renumbered)\s+(?:and\s+\w+\s+)?by\s+(.{10,220})", flat):
            x = INSTRUMENT.match(m[1])
            if x:
                name = re.sub(r"\s+", " ", x[1]).replace("Amdt.", "Amendment").replace("Ord.", "Ordinance").strip()
                got.setdefault((re.sub(r"\W|\b(of|the)\b", "", name, flags=re.I).lower(), int(x[2])), {"law": name, "year": int(x[2])})
    return sorted(got.values(), key=lambda a: (a["year"], a["law"]))


def file_date(pdf) -> str | None:
    """The date the Law Division printed on the file (day-month-year at its end)."""
    import fitz
    found = re.findall(r"Dated?[:.\s]*(\d\d)[-./](\d\d)[-./](\d{4})", "".join(p.get_text() for p in fitz.open(pdf)))
    return f"{found[-1][2]}-{found[-1][1]}-{found[-1][0]}" if found else None


def parse(folder: Path, key: str) -> tuple[dict, list]:
    title, kind, year, name, first, after, note = CORE[key]
    pdf, where = folder / f"{key}.pdf", []
    rows = [(t.replace("\u037e", ";"), b) for t, b in lines(pdf, where=where)]
    drop = [bool(re.match(rf"^(_+|[A-Z]\.\s?[{DASH}].*)$", t)) for t, _ in rows]      # ruled lines and group titles such as "B.— Discovery of ..."
    rows, where = [r for r, d in zip(rows, drop) if not d], [w for w, d in zip(where, drop) if not d]
    rows = [(re.sub(r"^[\[\s*]+(?=\d{1,3}\s?-?[A-Z]{0,2}\s?\.)", "[", t), b) for t, b in rows]
    rows = [(re.sub(r"^\[?(l35A|4l7)(?=\.)", lambda m: m[0].replace("l", "1"), t), b) for t, b in rows]      # a letter l typed for the number 1
    rows = [(re.sub(r"^(195\. )(?=\[\(1\) No Court shall take cog)", r"\1Prosecution for contempt of lawful authority of public servants. ", t), b) for t, b in rows]
    rows = [(re.sub(r"^(\[?\d{1,3}[A-Z]?),(?= [A-Z][a-z])", r"\1.", t), b) for t, b in rows]      # "185, Appellate" in the official file
    start = [i for i, (t, _) in enumerate(rows) if re.match(first, t)]
    start = next(i for i in start if rows[i][1]) if any(rows[i][1] for i in start) else start[-1]
    end = len(rows)
    if after:
        end = next((i for i, (t, b) in enumerate(rows) if i > start + 500 and re.match(after, t)), len(rows))
        rest, rows = rows[end:], rows[:end]
    group = lambda i: i > start and START.match(rows[i + 1][0]) and rows[i + 1][1] and re.match(r"^(?:[A-Z]\.\s?)?[A-Z][\w ,'’()&-]{5,75}$", rows[i][0]) and re.search(r"[.\]:;*—)]\W*$", rows[i - 1][0]) and not re.match(r"^\W*\d", rows[i][0])      # noqa: E731
    gone = [i for i in range(len(rows) - 1) if group(i)]      # titles of groups of sections ("Of Criminal Breach of Trust"), not part of a section
    if "--titles" in sys.argv:
        print([rows[i][0] for i in gone])
    rows, where = [r for i, r in enumerate(rows) if i not in gone], [w for i, w in enumerate(where) if i not in gone]
    end -= sum(1 for i in gone if i < end)
    secs, missing = split(rows, start, True)
    for s in secs:
        s["text"] = re.sub(rf"^{re.escape(s['heading'])}\s?\.\s*", "", s["text"]) if s["heading"] else s["text"]      # the heading printed again before the text
    if key == "const":      # Article 2A makes the Objectives Resolution part of the Constitution
        stop = next(i for i, (t, _) in enumerate(rest) if t.startswith("[Article 8(3)"))
        secs.append({"no": "Annex", "heading": "The Objectives Resolution", "text": " ".join(t for t, _ in rest[2:stop]), "row": end})
    for s in secs:
        s["page"] = where[s.pop("row")]
        s["text"] = re.sub(r"\s*(_{5,}\s*)?(RGN\s*)?Dated?\W+\d\d-\d\d-\d{4}\W*$", "", s["text"])
    return {"title": title, "type": kind, "year": year, "legalArea": "general", "appliesIn": "Pakistan", "officialUrl": f"{PC}{name}.pdf", "textDate": file_date(pdf), "note": note, "amendments": amendments(pdf), "sections": secs}, missing


if __name__ == "__main__":
    for k in [a for a in sys.argv[2:] if a in CORE] or CORE:
        d, miss = parse(Path(sys.argv[1]), k)
        n = [len(s["text"]) for s in d["sections"]]
        (Path(__file__).parents[1] / "data" / "laws" / f"{k}.json").write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")
        big = [(s["no"], len(s["text"])) for s in d["sections"] if len(s["text"]) > 12000]
        print(k, len(n), "sections, last", d["sections"][-1]["no"], "text date", d["textDate"], "amending laws", len(d["amendments"]), "\n   long:", big, "\n   not found:", miss, "\n   last:", d["sections"][-1]["text"][-120:])
