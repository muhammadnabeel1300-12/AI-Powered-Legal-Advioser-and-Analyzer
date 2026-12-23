"""Turns the official PDF of a law into its sections (backend/data/laws/<key>.json).

    python -m scripts.parse_laws <folder with the PDFs>        needs: pip install pymupdf

The words are never changed: page headers, footnotes and footnote numbers are left out, and lines are joined.
Every file keeps the official address, so an administrator can compare the text before verifying the law."""
import json
import re
import sys
from collections import Counter
from pathlib import Path

PL = "https://www.punjablaws.gov.pk/lawspdf/"
PC = "https://pakistancode.gov.pk/pdffiles/administrator"
# key: (title, type, year, area, where it applies, official PDF)
LAWS = {
    "498": ("Punjab Rented Premises Act 2009", "Act", 2009, "property", "Punjab", PL + "498.pdf"),
    "irro": ("Islamabad Rent Restriction Ordinance 2001", "Ordinance", 2001, "property", "Islamabad", PC + "f55c8364472e13dc098d52c71def1f58.pdf"),
    "2528": ("Punjab Partition of Immovable Property Act 2012", "Act", 2012, "property", "Punjab", PL + "2528.pdf"),
    "381": ("Punjab Pre-emption Act 1991", "Act", 1991, "property", "Punjab", PL + "381.pdf"),
    "2998": ("Punjab Protection of Ownership of Immovable Property Act 2025", "Act", 2025, "property", "Punjab", PL + "2998.pdf"),
    "2789": ("Punjab Enforcement of Women's Property Rights Act 2021", "Act", 2021, "property", "Punjab", PL + "2789.pdf"),
    "2788": ("Punjab Letters of Administration and Succession Certificates Act 2021", "Act", 2021, "property", "Punjab", PL + "2788.pdf"),
    "ida": ("Illegal Dispossession Act 2005", "Act", 2005, "property", "Pakistan", PC + "8af69a2733e5a880a7795e33df01e2e8.pdf"),
    "8c": ("Transfer of Property Act 1882", "Act", 1882, "property", "Punjab", PL + "8c.pdf"),
    "36a": ("Registration Act 1908", "Act", 1908, "property", "Punjab", PL + "36a.pdf"),
    "8a": ("Specific Relief Act 1877", "Act", 1877, "property", "Punjab", PL + "8a.pdf"),
    "777a": ("Muslim Family Laws Ordinance 1961", "Ordinance", 1961, "family", "Punjab", PL + "777a.pdf"),
    "177": ("Family Courts Act 1964", "Act", 1964, "family", "Punjab", PL + "177.pdf"),
    "dmma": ("Dissolution of Muslim Marriages Act 1939", "Act", 1939, "family", "Pakistan", PC + "fb32d6015ae887e6d6b85018961842ea.pdf"),
    "gwa": ("Guardians and Wards Act 1890", "Act", 1890, "family", "Pakistan", PC + "d265c726d2d564a9377ed7a8e04708ae.pdf"),
    "dowry": ("Dowry and Bridal Gifts (Restriction) Act 1976", "Act", 1976, "family", "Pakistan", PC + "359d2ddc2ad3cb8f4a5bfa3c263e5ba1.pdf"),
    "135": ("West Pakistan Muslim Personal Law (Shariat) Application Act 1962", "Act", 1962, "family", "Punjab", PL + "135.pdf"),
    "2634": ("Punjab Protection of Women against Violence Act 2016", "Act", 2016, "family", "Punjab", PL + "2634.pdf"),
    "3009": ("Punjab Child Marriage Restraint Act 2026", "Act", 2026, "family", "Punjab", PL + "3009.pdf"),
}
START = re.compile(r"^(?:\d{1,2}(?=\[))?[\[“\"*]*(\d{1,3})\s?-?([A-Z]{0,2})\s?(?:\.|(?=\s[A-Z][a-z]))\s*[\[“\"*]*(.*)$")
HEADER = re.compile(r"^(page \d+ of \d+|.{0,12}the punjab laws.{0,12}|updated till.*|\W*)$", re.I)
CHAPTER = re.compile(r"^\W*\d{0,2}\W*(CHAPTER|PART)\s*[–—-]?\s*[IVXLC]+[A-Z]?\W*$", re.I)


def lines(pdf):
    """(text, is it bold at the start) for every line of the body, without footnotes and footnote numbers."""
    import fitz
    doc = fitz.open(pdf)
    sizes = Counter()
    pages = []
    for p in doc:
        rows = []
        for b in p.get_text("dict")["blocks"]:
            for ln in b.get("lines", []):
                sp = [s for s in ln["spans"] if s["text"]]
                rows += [(round(s["origin"][1]), s["bbox"][0], s) for s in sp]
                for s in sp:
                    sizes[round(s["size"])] += len(s["text"].strip())
        pages.append((p.rect.height, rows))
    body = sizes.most_common(1)[0][0]
    out = []
    for height, rows in pages:
        rows.sort(key=lambda r: (r[0], r[1]))
        group, last = [], None
        for y, x, s in rows + [(10**6, 0, None)]:
            if last is not None and (s is None or y - last > 4):
                group.sort(key=lambda r: r[0])
                big = [g[1] for g in group if g[1]["size"] >= body - 1.6]
                text = "".join(g["text"] for g in big)
                text = " ".join(re.sub("[\u00ad\u200b-\u200f]", "", text).split())
                first = next((g for g in big if re.search(r"[A-Za-z]", g["text"])), None)
                edge = last < 90 or last > height - 80
                bold = bool(first and (first["flags"] & 16 or "bold" in first["font"].lower()))
                caps = text and text.upper() == text and bold and not re.match(r"^\W*\d", text)
                running = bold and last < 90 and re.search(r"\b(act|ordinance)\b.*\(?[ivxlc]+ of \d{4}", text, re.I)
                if text and not (HEADER.match(text) or CHAPTER.match(text) or caps or running or (edge and re.fullmatch(r"\W*\d{1,4}\W*", text))):
                    out.append((text, bold))
                group = []
            if s is not None:
                group.append((x, s))
                last = y if not group[:-1] else max(last, y)
    return out


def order(no):
    m = re.match(r"(\d+)([A-Z]*)", no)
    return int(m[1]), m[2]


DASH = "\u2010-\u2015\u2e3a\u2e3b"      # every kind of long dash the official files use
key_of = lambda t: re.sub(r"[^a-z]", "", t.lower())[:16]


def split(rows):
    """Sections in order. The list of contents at the start of the law says which numbers and headings to expect."""
    start = [i for i, (t, _) in enumerate(rows) if re.match(r"^\W*1\s?\.\s*\W*(short )?title", t, re.I)][-1]
    toc = {}
    for i, (t, _) in enumerate(rows[:start]):
        m = START.match(t)
        if m and m[3]:
            more = rows[i + 1][0] if i + 1 < start and not START.match(rows[i + 1][0]) and rows[i + 1][0][:1].islower() else ""
            toc[m[1] + m[2]] = f"{m[3]} {more}".strip(" .[]")
    final = max((order(n) for n in toc), default=(0, ""))
    secs, cur = [], None
    for i, (t, bold) in enumerate(rows[start:], start):
        if cur and order(cur["no"]) >= final and re.match(r"^\W*(the )?(first |second )?schedule\b", t, re.I) and len(t) < 60:
            break
        m = START.match(t)
        if m:
            no, prev = m[1] + m[2], order(cur["no"]) if cur else (0, "")
            a, b = key_of(m[3]), key_of(toc.get(no, ""))
            n = min(len(a), len(b), 10)
            listed = n >= 5 and a[:n] == b[:n]
            dotted = re.match(r"^\W*(\d+\[)?\W*\d+\s?-?[A-Z]{0,2}\s?\.", t)
            nextno = no in toc and order(no)[0] - prev[0] <= 1 and re.search(rf"\.\s?[{DASH}]", t)
            if order(no) > prev and (listed or nextno or (bold and dotted and order(no)[0] - prev[0] <= 8)):
                cur = {"no": no, "text": m[3]}
                secs.append(cur)
                continue
        if cur:
            cur["text"] += " " + t
    out = []
    for s in secs:
        whole = re.sub(r"\s+", " ", s["text"])
        head, text = "", whole
        m = re.match(rf"^(.{{3,260}}?)\s*[.:]?\s*(?:[{DASH}]|_{{2,}}|\.\s?-+|(?<=\.)\s*(?=\W?\(1\)))\s*(.*)$", whole)
        n = len(key_of(toc.get(s["no"], "")))
        if m and (not n or key_of(m[1])[:8] == key_of(toc[s["no"]])[:8]):
            head, text = m[1], m[2]
        else:
            m = re.match(r"^([A-Z\"“][^.]{3,200})\.\s+(.+)$", whole)
            if m:
                head, text = m[1], m[2]
        if len(head) > 200 and toc.get(s["no"]):   # the dash found was inside the text
            head, text = toc[s["no"]], whole
        head = (head or toc.get(s["no"], "")).strip(" .[]_:" + "–—―-")
        if "”" in head and "“" not in head[:head.index("”")]:
            head = "“" + head
        text = text.strip(" _")
        letters = re.sub(r"[^A-Za-z]", "", text)
        if len(letters) < 20 or re.match(r"^\W*(repealed|omitted|rep\.)", text, re.I) or re.match(r"^\W*(repeal(ed)?|omitted)\W*$", head, re.I):
            continue
        out.append({"no": s["no"], "heading": head[:300], "text": text})
    missing = [n for n, h in toc.items() if n not in {x["no"] for x in out} and not re.search(r"omitted|repealed|^\W*$", h, re.I)]
    return out, missing


def main(folder):
    dest = Path(__file__).parents[1] / "data" / "laws"
    dest.mkdir(parents=True, exist_ok=True)
    for key, (title, kind, year, area, place, url) in LAWS.items():
        secs, missing = split(lines(Path(folder) / f"{key}.pdf"))
        data = {"title": title, "type": kind, "year": year, "legalArea": area, "appliesIn": place, "officialUrl": url, "sections": secs}
        (dest / f"{key}.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{key:5} {len(secs):4} sections, last {secs[-1]['no']}, no heading {sum(not s['heading'] for s in secs)}, longest {max(len(s['text']) for s in secs)}, in the contents but not found: {missing}")


if __name__ == "__main__":
    main(sys.argv[1])
