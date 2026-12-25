"""Reads the main points out of a Pakistani legal document: what kind it is, dates, people, amounts, clauses, what seems to be missing
and what deserves attention. Everything is found with fixed rules. No language model writes here, so nothing can be invented:
each point carries the exact words of the document and the page, and law sections come only from the verified library (law_search.py)."""
import re
from datetime import date

from . import law_search as L

NAME = {"name": "document-rules", "version": "1"}

# kind: (label, area, pattern of words that speak for it with a weight)
KINDS = {
    "rent_agreement": ("Rent agreement", "property", [(r"rent(al)? (agreement|deed)|tenancy agreement|lease (deed|agreement)|kiraya ?nama", 6), (r"\btenant|\blessee", 1), (r"\blandlord|\blessor", 1), (r"monthly rent", 2)]),
    "sale_deed": ("Sale deed", "property", [(r"sale deed|deed of (absolute )?sale|bai ?nama", 6), (r"\bvendor|\bseller", 1), (r"\bvendee|\bpurchaser|\bbuyer", 1), (r"sale consideration", 2)]),
    "sale_agreement": ("Agreement to sell", "property", [(r"agreement (to|of|for) (sell|sale)|sale agreement|iqrar ?nama", 6), (r"earnest money|token money|bayana|balance (sale )?(consideration|amount|payment)", 2), (r"\bseller|\bpurchaser|\bbuyer", 1)]),
    "property_agreement": ("Property agreement", "property", [(r"partition deed|gift deed|hiba ?nama|mortgage deed|exchange deed|relinquishment deed|transfer letter|allotment letter", 6), (r"\bdonor|\bdonee|\bmortgag", 1)]),
    "marriage": ("Marriage document", "family", [(r"nikah ?nama|marriage (registration )?certificate|form of nikah", 6), (r"\bbridegroom|\bbride\b", 2), (r"\bdower\b|haq ?mehr", 1), (r"nikah registrar", 2)]),
    "divorce": ("Divorce document", "family", [(r"divorce deed|talaq ?nama|deed of divorce|notice of talaq|khula ?nama", 6), (r"divorce (registration )?certificate|certificate of (the )?effectiveness of talaq", 6), (r"\btalaq\b|\bkhula\b", 1), (r"\biddat\b", 1)]),
    "family_dispute": ("Family dispute document", "family", [(r"suit for (dissolution|maintenance|recovery of (dower|dowry)|custody|restitution of conjugal)", 6), (r"guardian (judge|petition)|guardians? and wards", 3), (r"family court|judge family", 2), (r"maintenance allowance|custody of (the )?minor", 1)]),
    "inheritance": ("Inheritance document", "property", [(r"succession certificate|letters? of administration|legal heirs? certificate|family registration certificate|inheritance mutation|wirasat", 6), (r"\bdeceased", 1), (r"legal heirs?", 2)]),
    "power_of_attorney": ("Power of attorney", "property", [(r"power of attorney|mukhtar ?nama", 6), (r"\battorney\b", 1), (r"\bprincipal\b|\bexecutant\b", 1)]),
    "affidavit": ("Affidavit", None, [(r"\baffidavit\b|halaf ?nama", 5), (r"\bdeponent\b", 2), (r"solemnly (affirm|declare)|on oath", 2)]),
    "legal_notice": ("Legal notice", None, [(r"legal notice|notice under section|under instructions (from|of) my client", 6), (r"\bmy client\b", 2), (r"within \d+ days", 1)]),
    "court_order": ("Court order", None, [(r"order sheet|decree sheet|judgment|it is (hereby )?ordered|announced in open court", 4), (r"in the (court|high court|supreme court) of", 3), (r"\bplaintiff|\bpetitioner|\bappellant", 1), (r"\bdefendant|\brespondent", 1)]),
    "fir": ("FIR", None, [(r"first information report|\bf\.? ?i\.? ?r\.?\b( no)?", 4), (r"police station|\bthana\b", 2), (r"154 ?(cr\.? ?p\.? ?c|code of criminal)", 4), (r"\bcomplainant|\baccused", 1)]),
}
KIND_KEYS = [*KINDS, "other"]
LABEL = {**{k: v[0] for k, v in KINDS.items()}, "other": "Other legal document"}

MONTHS = "January February March April May June July August September October November December".split()
_M = r"(?:" + "|".join(f"{m[:3]}(?:{m[3:]})?" if len(m) > 3 else m for m in MONTHS) + r"|Sept)\.?"
DATE = re.compile(rf"\b(?:(?P<d1>\d{{1,2}})(?:st|nd|rd|th)?(?: day)?(?: of)? (?P<m1>{_M}),? (?P<y1>\d{{4}})|(?P<m2>{_M}) (?P<d2>\d{{1,2}})(?:st|nd|rd|th)?,? (?P<y2>\d{{4}})|(?P<d3>\d{{1,2}})[-/.](?P<m3>\d{{1,2}})[-/.](?P<y3>\d{{4}}))\b", re.I)
MONEY = re.compile(r"\b(?:Rs\.?|PKR|Rupees)\s?[/:]?\s?(\d[\d,]*(?:\.\d+)?)(\s?/-)?(\s?(?:lakhs?|lacs?|crores?|million))?", re.I)
CNIC = re.compile(r"\b(\d{5})-?(\d{7})-?(\d)\b")
_NAME = r"[A-Z][A-Za-z.'’]+(?:\s+(?:[A-Z][A-Za-z.'’]+|bin|bint|ul|ur|al)){0,5}"
TITLE = r"(?:Mr|Mrs|Ms|Mst|Miss|Dr|Syed|Haji|Ch|Mian|Malik|Sardar|Adv|Advocate|Prof)\.?\s+"
PERSON = [re.compile(rf"\b((?:{TITLE})?{_NAME})\s*,?\s*((?i:s/o|d/o|w/o|son of|daughter of|wife of|widow of))\s+((?:{TITLE})?{_NAME})"),
          re.compile(rf"\b({TITLE}{_NAME})")]
ROLE = r"landlord|tenant|lessor|lessee|vendor|vendee|seller|purchaser|buyer|donor|donee|bridegroom|bride|deponent|executant|principal|attorney|plaintiff|defendant|petitioner|respondent|complainant|accused|first party|second party"
LAW = re.compile(r"\b(?:[Ss]ections?|[Aa]rticles?|[Uu]/[Ss]|[Ss]\.)\s*(\d{1,3}(?:-?[A-Z]{1,2})?(?:\s*\(\w{1,3}\))?(?:\s*(?:,|and|&|/|read with|r/w)\s*\d{1,3}(?:-?[A-Z]{1,2})?)*)\s*(?:,|of|under|/)?\s*(?:the\s+)?((?:[A-Z][A-Za-z'’\-()]*\s+(?:of\s+|and\s+|the\s+|to\s+)?){0,8}(?:Act|Ordinance|Order|Code|Rules|Constitution)(?:,?\s+(?:of\s+)?\d{4})?|PPC|P\.P\.C\.?|CrPC|Cr\.\s?P\.\s?C\.?|CPC|C\.P\.C\.?|MFLO|QSO)")

# clause: (label, words). The sentence with these words is quoted.
CLAUSES = [
    ("payment", "Payment", r"monthly rent|shall pay|sale consideration|payable|earnest money|instal+ments?|balance amount|total price"),
    ("deposit", "Security deposit or advance", r"security deposit|advance rent|\bpagri\b|refundable|advance of"),
    ("duration", "Duration", r"for a (?:period|term) of|valid (?:for|till|until)|commenc(?:es?|ing) (?:from|on)|expir(?:y|es?|ing)|with effect from"),
    ("increase", "Increase", r"(?:increase|enhance)\w*.{0,40}(?:%|per ?cent|annual|year)|(?:%|per ?cent).{0,30}(?:increase|enhance)"),
    ("ending", "Ending the agreement", r"terminat\w+|vacate|notice (?:period|of .{0,20}(?:month|days))|cancel(?:led|lation)"),
    ("possession", "Possession", r"(?:hand|deliver|given?|transfer)\w*.{0,30}possession|possession of the"),
    ("penalty", "Penalty or loss", r"\bpenalt|\bforfeit|\bdamages\b|liable to pay|\bfine of"),
    ("repairs", "Repairs and bills", r"\brepairs?\b|utility bills?|electricity.{0,30}(?:bill|gas)|maintenance charges"),
    ("use", "Limits on use", r"shall not (?:sub-?let|use|assign|transfer|make|alter)|sub-?let|only for (?:residential|commercial)"),
    ("dispute", "Disputes", r"arbitrat\w+|disputes?.{0,40}(?:court|settle|refer|resol)|jurisdiction of"),
    ("dower", "Dower", r"\bdower\b|haq ?-?mehr"),
    ("powers", "Powers given", r"to (?:sell|appear|sign|execute|receive|represent|transfer|mortgage).{0,80}on (?:my|our) behalf|on my behalf|empower|authori[sz]e"),
    ("orders", "What was ordered", r"it is (?:hereby )?ordered|is (?:hereby )?directed|suit is (?:hereby )?(?:decreed|dismissed)|petition is (?:hereby )?(?:accepted|allowed|dismissed)"),
    ("demand", "What is demanded", r"called upon|failing which|within \d+ (?:\w+ ){0,3}days"),
    ("witness", "Witnesses", r"\bwitness(?:es|ed)?\b"),
]
ANY = "agreement"
# what such a document normally says. (what is missing, pattern that shows it is there)
EXPECT = {
    "rent_agreement": [("the monthly rent", MONEY.pattern), ("how long the tenancy lasts", r"for a (period|term)|\b(\d+|one|two|three|eleven|twelve)\W+(\(\w+\)\W+)?(months?|years?)\b|valid (till|until)"), ("the address of the premises", r"house|shop|flat|plot|premises|apartment|building"),
                       ("the notice needed to end the tenancy", r"(?:months?|days?|weeks?)\W{0,3}(?:prior |advance |written )*notice|notice (?:period|of)"), ("who pays bills and repairs", r"repair|bills?\b|electricity"), ("names or signatures of two witnesses", r"witness")],
    "sale_deed": [("the price", MONEY.pattern), ("a description of the property (plot, khasra or house number, boundaries)", r"khasra|khewat|khatooni|plot|house no|bounded|boundar|measuring"), ("that possession is handed over", r"possession"),
                  ("that the property is free of loans and claims", r"encumbranc|free from|lien|mortgage"), ("registration with the sub-registrar", r"sub-?registrar|registered|registration"), ("names or signatures of two witnesses", r"witness")],
    "sale_agreement": [("the price", MONEY.pattern), ("a description of the property (plot, khasra or house number, boundaries)", r"khasra|khewat|khatooni|plot|house no|bounded|boundar|measuring"), ("the date by which the sale must be completed", r"on or before|within|till|until|by the date"),
                       ("what happens if one side backs out", r"forfeit|penalt|double|refund|specific performance|default"), ("names or signatures of two witnesses", r"witness")],
    "property_agreement": [("a description of the property", r"khasra|khewat|plot|house|measuring|boundar"), ("names or signatures of two witnesses", r"witness")],
    "marriage": [("the dower (haq mehr)", r"dower|mehr|mahr"), ("the name of the Nikah Registrar", r"registrar"), ("names of the witnesses", r"witness"), ("whether the wife was given the right of divorce", r"right of divorce|delegated|talaq-?e-?tafw")],
    "divorce": [("the date of the divorce", DATE.pattern), ("a notice to the Chairman of the Union Council", r"chairman|union council|arbitration council|cantonment"), ("what is agreed about dower", r"dower|mehr|mahr"), ("what is agreed about children and their maintenance", r"child|minor|custody|issue")],
    "inheritance": [("the date of death", r"died on|date of death|expired on"), ("the list of legal heirs", r"heirs?")],
    "power_of_attorney": [("exactly which powers are given", r"on (my|our) behalf|empower|authori[sz]e|to (sell|sign|appear)"), ("how long it is valid or how it can be cancelled", r"revo[ck]|valid|period|cancel"), ("names or signatures of two witnesses", r"witness"), ("attestation or registration", r"attest|registered|sub-?registrar|notary|oath commissioner")],
    "affidavit": [("the statement that the contents are true", r"true (and|&) correct|to the best of my knowledge|nothing has been concealed"), ("attestation by an oath commissioner", r"oath commissioner|attest|notary")],
    "legal_notice": [("the time given to answer", r"within \W*\w+\W*(\(\w+\)\W*)?(days|weeks)"), ("the name of the advocate", r"advocate|counsel")],
    "court_order": [("the name of the court", r"court of|judge|magistrate|high court|supreme court"), ("the case number", r"(suit|case|petition|appeal|execution)\s*(no|number)")],
    "fir": [("the FIR number", r"(f\.?i\.?r\.?|report)\s*(no|number)"), ("the police station", r"police station|p\.s\.|thana"), ("the sections of law", LAW.pattern)],
}
# (level, title, why it matters, pattern, kinds or None). They are general points to check, not statements of law.
WATCH = [
    ("high", "Blank spaces", "Empty spaces can be filled in later without your consent. Fill or cross them out before anybody signs.", r"^(?!\W*(?:\d\W|witness|sign|name|cnic|thumb|dated?\b|landlord|tenant|seller|buyer|purchaser|vendor|vendee|executant|deponent)).*(?:_{4,}|\.{8,}|…{3,})", None),
    ("high", "Cannot be cancelled", "The document says that it cannot be taken back. Ask a lawyer before signing.", r"\birrevocabl[ey]\b", None),
    ("high", "Wide powers", "The document gives general or complete powers over property. A narrow list of powers is safer.", r"general power of attorney|full(?: and absolute)? powers?|absolute power|all (?:acts|powers)", ["power_of_attorney"]),
    ("high", "Money that is not returned", "A payment can be lost. Check when, and whether that is fair.", r"non-?refundable|shall (?:be|stand) forfeited|forfeit(?:ed|ure)", None),
    ("high", "Rights given up", "Somebody gives up a right or a claim here. Make sure this is what you want.", r"\bwaive[sd]?\b|\brelinquish\w*|gives? up (?:all|any|his|her)|no (?:claim|right) (?:whatsoever|in future)", None),
    ("medium", "Short time to act", "A time limit is running. Note the date and get advice in time.", r"within (?:\w+ \()?(?:[1-9]|1[0-5]|three|five|seven|ten|fifteen)\)? days", None),
    ("medium", "Only one side decides", "One side may decide alone. Ask for the same right for both sides.", r"sole discretion|without (?:any )?(?:prior )?notice|without assigning any reason", None),
    ("medium", "Yearly increase", "The amount grows with time. Check the percentage.", r"(?:increase|enhance)\w*.{0,40}(?:\d+ ?%|per ?cent)|\d+ ?(?:%|per ?cent).{0,30}(?:increase|enhance)", None),
    ("medium", "Payment in cash", "Cash is hard to prove. Pay through a bank, or ask for a signed receipt.", r"\bin cash\b|cash payment", None),
    ("medium", "Penalty", "A penalty is agreed. Check the amount.", r"penalt(?:y|ies) of|fine of (?:Rs|PKR)", None),
]


def sentences(pages: list[dict]) -> list[dict]:
    """[{page, text}]: sentences or numbered clauses, in order."""
    out = []
    for p in pages:
        flat = re.sub(r"\n(?!\s*(?:\(?\d{1,2}[.)]|\([a-z]\)|[-•]|[A-Z][A-Z .&/-]{6,}(?::|$)))", " ", p["text"])
        flat = re.sub(r"\b(Rs|No|Mr|Mrs|Ms|Mst|Dr|Adv|Ch|vs|v|Sr|Jr|St|Sec|Art|Cr|P|C|S|O|D|W)\.(?=\s)", "\\1\u2024", flat)
        for part in re.split(r"\n+|(?<=[.;?!])\s+(?=[\"“(A-Z0-9])", flat):
            part = re.sub(r"\s+", " ", part).replace("\u2024", ".").strip()
            if len(part) > 3 or re.fullmatch(r"\(?\w{1,3}[.)]", part):
                out.append({"page": p["page"], "text": part})
    joined = []      # a bare number ("3.") belongs to the clause after it
    for s in out:
        if joined and re.fullmatch(r"\(?\w{1,3}[.)]", joined[-1]["text"]) and joined[-1]["page"] == s["page"]:
            joined[-1]["text"] += " " + s["text"]
        else:
            joined.append(s)
    return joined


def short(text: str, at: int = 0, limit: int = 320) -> str:
    if len(text) <= limit:
        return text
    a = max(0, min(at - limit // 3, len(text) - limit))
    cut = text[a:a + limit]
    if a:
        cut = "… " + cut.split(" ", 1)[-1]
    return cut.rsplit(" ", 1)[0] + (" …" if a + limit < len(text) else "")


def kind_of(text: str) -> tuple[str, int]:
    """(kind, how sure 0-100). The first lines count double because the title stands there."""
    low, head = text.lower(), text[:600].lower()
    score = {k: sum(w * (min(len(re.findall(p, low)), 3) + (2 if re.search(p, head) else 0)) for p, w in v[2]) for k, v in KINDS.items()}
    best = sorted(score.items(), key=lambda x: -x[1])
    if best[0][1] < 8:
        return "other", 0
    return best[0][0], min(99, round(100 * best[0][1] / (best[0][1] + best[1][1])))


def _date(m) -> str | None:
    g = m.groupdict()
    d, mo, y = (g["d1"] or g["d2"] or g["d3"]), (g["m1"] or g["m2"] or g["m3"]), (g["y1"] or g["y2"] or g["y3"])
    mo = int(mo) if mo.isdigit() else next(i for i, n in enumerate(MONTHS, 1) if n.lower().startswith(mo[:3].lower()))
    try:
        return date(int(y), mo, int(d)).isoformat()
    except ValueError:
        return None


def _find(sents, pattern, limit=3):
    rx, out = re.compile(pattern, re.I), []
    for s in sents:
        m = rx.search(s["text"])
        if m:
            out.append({"quote": short(s["text"], m.start()), "page": s["page"]})
            if len(out) == limit:
                break
    return out


def _people(sents) -> list[dict]:
    got: dict[str, dict] = {}
    for s in sents:
        for n, rx in enumerate(PERSON):
            for m in rx.finditer(s["text"]):
                name = re.sub(r"\s+", " ", m[1]).strip(" ,.")
                key = re.sub(rf"^{TITLE}", "", name).lower()
                words = [w for w in key.split() if len(w) > 1]
                if len(words) < 2 or re.search(r"\b(act|court|agreement|deed|government|pakistan|judge|section|ordinance)\b", key) or any(key in k or k in key for k in got):
                    continue
                near = re.search(rf"(?:hereinafter|called|referred|the|\()\W.{{0,60}}?\b({ROLE})\b", s["text"][m.end():m.end() + 260], re.I)
                got[key] = {"name": name, "relation": f"{m[2]} " + re.sub(r"\s+", " ", m[3]).strip(" ,.") if n == 0 else None, "role": near[1].lower() if near else None, "page": s["page"]}
    return list(got.values())[:12]


def analyse(pages: list[dict], kind: str | None = None) -> dict:
    text = "\n".join(p["text"] for p in pages)
    sents = sentences(pages)
    found, sure = kind_of(text)
    kind = kind or found
    dates, amounts, ids, laws = {}, {}, {}, {}
    for s in sents:
        for m in DATE.finditer(s["text"]):
            iso = _date(m)
            if iso and iso not in dates:
                dates[iso] = {"date": iso, "quote": short(s["text"], m.start(), 160), "page": s["page"]}
        for m in MONEY.finditer(s["text"]):
            value = f"Rs {m[1].rstrip(',')}{(' ' + m[3].strip()) if m[3] else ''}"
            amounts.setdefault(value, {"amount": value, "quote": short(s["text"], m.start(), 160), "page": s["page"]})
        for m in CNIC.finditer(s["text"]):
            ids.setdefault(m[0], {"number": f"*****-*****{m[2][-2:]}-{m[3]}", "page": s["page"]})      # enough to recognise it, not to misuse it
        for m in LAW.finditer(s["text"]):
            name = f"Section {m[1].strip()}, {m[2].strip()}"
            laws.setdefault(name.lower(), {"text": name, "page": s["page"]})
    people = _people(sents)
    clauses = []
    for key, label, pat in CLAUSES:
        if key == "dower" and kind not in ("marriage", "divorce", "family_dispute", "court_order") or key == "powers" and kind != "power_of_attorney":
            continue
        for hit in _find(sents, pat, 2):
            if all(hit["quote"] != c["quote"] for c in clauses):
                clauses.append({"key": key, "label": label, **hit})
    missing = [w for w, pat in EXPECT.get(kind, []) if not re.search(pat, text, re.I)]
    if kind != "other" and kind not in ("fir", "court_order") and not dates:
        missing.insert(0, "a clear date")
    if kind in EXPECT and kind not in ("fir", "court_order", "legal_notice") and not ids:
        missing.append("CNIC numbers of the people named")
    risks = []
    for level, title, why, pat, kinds in WATCH:
        hit = _find(sents, pat, 1) if not kinds or kind in kinds else []
        if hit:
            risks.append({"level": level, "title": title, "why": why, **hit[0]})
    risks.sort(key=lambda r: r["level"] != "high")
    out = {"kind": kind, "kindLabel": LABEL[kind], "sure": sure if kind == found else None, "area": KINDS[kind][1] if kind in KINDS else None, "people": people, "dates": sorted(dates.values(), key=lambda d: d["date"])[:15],
           "amounts": list(amounts.values())[:12], "idNumbers": list(ids.values())[:10], "lawsNamed": list(laws.values())[:15], "clauses": clauses[:18], "missing": missing, "risks": risks,
           "words": len(text.split()), "pages": len([p for p in pages if p["page"]]) or None, "generator": NAME}
    return {**out, "summary": summary(out)}


def summary(a: dict) -> str:
    """Two to five plain sentences made only from what was found."""
    article = "an" if a["kindLabel"][0] in "AI" else "a"
    out = ["This document could not be matched to a known type." if a["kind"] == "other" else f"This looks like {article} {a['kindLabel'] if a['kind'] == 'fir' else a['kindLabel'].lower()}."]
    named = [f"{p['name']}{' (' + p['role'] + ')' if p['role'] else ''}" for p in a["people"][:4]]
    if named:
        out.append("People named: " + ", ".join(named) + ".")
    if a["dates"]:
        out.append("Dates: " + ", ".join(f"{int(d['date'][8:])} {MONTHS[int(d['date'][5:7]) - 1]} {d['date'][:4]}" for d in a["dates"][:3]) + ".")
    if a["amounts"]:
        out.append("Amounts: " + ", ".join(x["amount"] for x in a["amounts"][:4]) + ".")
    n, m = len(a["risks"]), len(a["missing"])
    if n or m:
        parts = ([f"{n} point{'s' * (n != 1)} to check"] if n else []) + ([f"{m} usual detail{'s' * (m != 1)} not found"] if m else [])
        out.append("There " + ("is " if (n or m) == 1 else "are ") + " and ".join(parts) + ".")
    return " ".join(out)


# ---------------------------------------------------------------- questions about one document
ASKS = [
    (r"how much|amount|price|cost|\brent\b|pay|money|deposit|advance|fee|kitna|kitni", MONEY.pattern, "payment rent amount price consideration deposit advance paid"),
    (r"\bwhen\b|\bdate\b|how long|start|end|expir|period|duration|deadline|kab", DATE.pattern + r"|\b\w+\W+(?:\(\w+\)\W+)?(?:days?|months?|years?)\b", "date period term commencing expiry valid months years days"),
    (r"\bwho\b|\bname|part(y|ies)|landlord|tenant|seller|buyer|witness|kaun", r"s/o|d/o|w/o|son of|daughter of|wife of|hereinafter|\bMr\b|\bMst\b", "called hereinafter party between"),
    (r"terminat|vacat|leave|cancel|notice|end (the|this)|khali", r"notice|terminat|vacate|cancel", "terminate termination notice vacate cancel"),
    (r"repair|damage|electric|bill|gas|water|maintain", r"repair|bills?|electric|damage", "repair bills electricity maintenance damages charges"),
    (r"penalt|fine|late|default|break|breach", r"penalt|fine|forfeit|default|breach|damages", "penalty fine default breach forfeited damages"),
    (r"address|where|which (house|property|plot)|located|kahan", r"house|plot|street|road|sector|situated|located|khasra", "house plot street situated located property premises"),
    (r"court|dispute|complain|sue|arbitrat", r"court|arbitrat|dispute|jurisdiction", "dispute court arbitration jurisdiction settle"),
]


def answer(pages: list[dict], question: str, k: int = 3) -> list[dict]:
    """The passages of the document that answer a question, word for word, best first. Empty when nothing fits."""
    sents = sentences(pages)
    own = set(L.words(question)) - {"document", "agreement", "deed", "say", "written"}
    extra, shape = set(), []
    for pat, looks, words in ASKS:
        if re.search(pat, question, re.I):
            extra |= {L.stem(w) for w in words.split()}
            shape.append(re.compile(looks, re.I))
    if not sents or not (own or extra):
        return []
    rows = [{"text": s["text"], "heading": "", "act": "", "sectionNo": f"{i:05d}", "page": s["page"]} for i, s in enumerate(sents)]
    hits = L.Index(rows).search({**{w: .5 for w in extra - own}, **{w: 1.6 for w in own}}, lambda r: True, 12)
    scored = []
    for score, hit, r in hits:
        fits = any(x.search(r["text"]) for x in shape)
        if not (hit & own) and not (fits and hit):
            continue
        scored.append((score * (1.7 if fits else 1), r))
    scored.sort(key=lambda x: -x[0])
    scored = [x for x in scored if x[0] >= .45 * scored[0][0]][:k]
    return [{"quote": short(r["text"], 0, 600), "page": r["page"]} for _, r in scored]
