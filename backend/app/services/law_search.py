"""Finds the sections of verified Pakistani laws that match a question, a follow-up or the text of a document.

Two searches together: by words (BM25) and by meaning (Qdrant, see meaning.py). Neither is a language model that writes: the
result is always the official words of the law.
Everyday words, also in Roman Urdu, are first mapped to the words the Acts use ("kiraya" -> rent, "khula" -> dissolution).
Only laws an administrator has marked verified are searched. When nothing matches well, it says so instead of guessing.
"""
import logging
import math
import re
import threading
import time
from collections import Counter

from pymongo.database import Database

from ..config import settings
from . import meaning

log = logging.getLogger("ala.search")
NAME = {"name": "law-search", "version": "2"}
PLACES = ("punjab", "islamabad", "sindh", "kp", "balochistan", "other")      # other: Gilgit-Baltistan, Azad Kashmir
# where the text of a law applies -> the places it is searched for
SCOPES = {**{p: (p,) for p in PLACES[:-1]}, "pakistan": PLACES, "punjab_version": PLACES}
STOP = set("""a about after all also am an and any are as at be because been before being but by can could did do does doing done dont for from get give given go had
has have having he her here hers him his how i if in into is it its just know let like make may me more most my need no not now of off on one only or other our out own
please said same say she should so some such take tell than that the their them then there these they this those through to too under until up us very want was we were what
when where which who whom whose why will with without would you your kya hai hain ka ki ke ko se mein main mera meri mere aur nahi kar karna sakta sakti hoon ho raha rahi
section act law laws legal pakistan person case shall under herein thereof sub clause""".split())

# (what people write, the words the Acts use, area). The pattern is matched on the whole question.
TOPICS = [
    (r"^(?!.*(husband|in-?laws|shohar|a fight|a quarrel)).*(thr[eo]w\w*|kick\w*|push\w*) (me |us |him |her )?out|^(?!.*(husband|shohar)).*(ghar|dukan|makan) se nikal|must be out|remove (him|her|them|my tenant)|evict|vacate|leave (the|my) (house|shop|flat|home|property)|bedakhal|ghar khali|dukan khali|makan khali", "eviction evict tenant grounds tribunal", "property"),
    (r"\brent|\btenan|landlord|house ?owner|owner (of|will|wants?|says?|has|does|cut)|makan malik|malik makan|kiray|kraya|lease", "tenant landlord rent tenancy agreement premises", "property"),
    (r"(refus|not accept|won'?t accept|not taking).{0,30}rent|rent.{0,30}(refus|not accept)", "deposit rent refuse", "property"),
    (r"(cut|stop|disconnect)\w*( off)?( the| my| our)? (electric|water|gas|light|bijli)", "discontinuance amenities services landlord tenant", "property"),
    (r"repair|leak|broken (roof|wall|pipe)|marammat", "repairs landlord premises tenant fails expenses", "property"),
    (r"(money|amount|paper|account|property|assets?).{0,50}(dead|died|passed away|deceased|late (father|mother|husband|wife))|(dead|died|passed away|deceased|late (father|mother|husband|wife)).{0,50}(bank|paper|certificate|account)", "succession certificate letters administration legal heirs application", "property"),
    (r"security deposit|advance rent|pagri|pugri", "pagri advance rent security", "property"),
    (r"inherit|wirasat|virasat|warasat|heir|legal heirs?|deceased|died|death|passed away|father left|mother left|jai?daa?d|hissa|father'?s (house|land|property)|share in", "succession heirs deceased inheritance propositus muslim personal law shariat", "both"),
    (r"succession certificate|letters? of administration|nadra", "succession certificate letters administration authority application legal heirs", "property"),
    (r"partition|joint(ly)? (own|property)|co-?owner|co-?shar|taqseem|divide (the|our)", "partition joint owner co-owner immovable property", "property"),
    (r"(sister|daughter|mother|widow|wife|woman|women|behn|beti).{0,60}(share|property|land|inherit|haq)|(share|property|land|inherit).{0,60}(sister|daughter|mother|widow|woman|women)", "woman ownership possession ombudsperson complaint property", "property"),
    (r"(entered|enter|took|taking|taken|take) (over )?(my|our) (plot|land|house|shop|field)|by force|armed|grab|qabza|kabza|illegal(ly)? (occup|possess|dispossess)|occupied my|encroach|land mafia|forcibl", "dispossess illegal possession occupy grab lawful owner", "property"),
    (r"(buy|purchase) it first|right to buy|(neighbou?r|border|adjoining|next to).{0,40}\bsold|sold.{0,60}(for myself|instead of me|stranger)|pre-?empt|shuf|haq-?e-?shufa", "pre-emption talb demand", "property"),
    (r"regist(er|ry|ration).{0,40}(sale|deed|property|land|plot|house|document|agreement)|(sale|deed|property|land|plot|house|document|agreement).{0,40}regist|registry|baynama|bainama|intiqal", "registration documents compulsory registered immovable property", "property"),
    (r"^(?=.*(land|plot|house|flat|shop|propert|makan|zameen|building|apartment|deed|seller|token|bayana)).*\b(sold|sell|seller|buy|buyer|bought|purchase|token money|bayana|sale deed)\b", "sale buyer seller immovable property contract", "property"),
    (r"(agreement|contract).{0,40}(sell|sale|breach|broke|refus|backed)|specific performance|refus\w* to (transfer|register)", "specific performance contract", "property"),
    (r"give (away )?(my|the) (house|land|plot|flat|property)|\bgift|hiba|tohfa", "gift donor donee", "property"),
    (r"loan on (it|my|the)|(repay|pay back).{0,20}loan|mortgage|girvi|rehan", "mortgage mortgagor mortgagee", "property"),
    (r"stay order|injunction|stop (him|them|her|construction)", "injunction perpetual temporary", "property"),
    (r"fake|forged|cancel.{0,30}(deed|document|registry)|(deed|document|registry).{0,30}(fake|cancel|forged)", "cancellation instrument void voidable", "property"),
    (r"khula|khulla|dissol|leave my husband|end my marriage", "dissolution marriage decree khula grounds husband", "family"),
    (r"divorc|talaq|talaaq", "talaq divorce notice chairman dissolution marriage", "family"),
    (r"second (wife|marriage)|another (wife|marriage)|married again|polygam|dusri shadi|doosri shadi", "polygamy existing wife permission arbitration council", "family"),
    (r"nikah|nikkah|marriage regist|register (my|our|the) marriage", "nikah registration marriages registrar", "family"),
    (r"(money|food|clothes|expenses).{0,40}(husband|wife|child|kid)|husband.{0,30}(money|food|expenses)|(gives?|giving|pays?) (me |us )?(no|any) money|maintenance|nan ?nafq|nafqa|kharcha|(not|n't|doesn'?t|stopped) (pay|giv|support|maintain)\w* .{0,30}(wife|child|kid)", "maintenance wife children husband fails", "family"),
    (r"orphan|(baby|child|children|kids?|son|daughter).{0,30}(live with|stay with|look after)|(took|taken|takes) (my|our) (son|daughter|child|children|kids?|baby)|custody|guardian|visit(ation)? (my|the|with)|(who|whom).{0,30}(keep|get)s? the (child|kid)|bach?ch(a|e|on|ay)", "custody guardian minor welfare ward", "family"),
    (r"dower|haq ?-?mehr|\bmehr\b|\bmahr\b", "dower payable demand", "family"),
    (r"dowry|jahez|jahaiz|bridal gift|wedding gift", "dowry bridal gifts presents", "family"),
    (r"\b(1[0-7]|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)\b.{0,60}(wedding|marr|nikah|shadi)|(wedding|marr\w+|nikah|shadi).{0,30}\b(1[0-7]|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)\b|child marriage|under ?-?age|(age|old).{0,25}(marry|marriage|nikah)|(marry|marriage|nikah).{0,30}(age|minor|child|1[0-7]\b)", "child marriage age means eighteen definitions punishment", "family"),
    (r"\bhurt(s|ing)? me|\bslap|husband.{0,20}(hurt|thr[eo]w|kick|push)|\bbeat|violen|\babus|cruel|torture|\bhit(s|ting)? me|threaten|maar(ta|te|peet)|zulm", "violence aggrieved protection order cruelty complaint", "family"),
    (r"family court|family case|family suit", "family court suit jurisdiction plaint", "family"),
    (r"(husband|in-?laws).{0,30}(thr[eo]w|kick|push)\w* me out|(thr[eo]w|kick|push)\w* me out.*(fight|quarrel)|safe (place|to stay)|shelter", "right reside house residence order shelter home aggrieved", "family"),
    (r"(break|broke|violat|ignor|disobey)\w*.{0,20}order", "breach protection order penalty punishment", "family"),
    (r"\bappeal|(challenge|against).{0,30}(decision|judge|order|judgment)", "appeal aggrieved decision order within days", None),
    (r"conjugal|wife (left|refus)|return home", "conjugal rights suit family court schedule", "family"),
]
TOPICS = [(re.compile(p, re.I), t.split(), a) for p, t, a in TOPICS]
# broad topics step back when the question also names a narrower one ("custody after divorce" is about custody)
BROAD = {"talaq divorce notice chairman dissolution marriage": {"divorc", "talaq"}, "sale buyer seller immovable property contract": {"sale", "sold", "sell", "buy", "land"}}
OUTSIDE = re.compile(r"murder|kill|theft|steal|stole|robb|fraud|visa|passport|immigra|income tax|sales tax|\btax(es)?\b|traffic|challan|driving|licen[cs]e|salary|job|employ|fired|company|startup|trademark|"
                     r"patent|copyright|cyber|hack|facebook|bank loan|cheque|bail|\bfir\b|police|drug|weapon|election|weather|cricket|recipe|code|python|poem", re.I)
# Laws outside property and family law. They are searched only when the question names one or is clearly about their subject.
GENERAL_LAWS = [(re.compile(p, re.I), t) for p, t in [
    (r"\bppc\b|\bp\.p\.c|(pakistan )?penal code|taz[ei]?erat", "Pakistan Penal Code 1860"),
    (r"\bcr\.? ?p\.? ?c\b|criminal procedure", "Code of Criminal Procedure 1898"),
    (r"\bcpc\b|\bc\.p\.c|civil procedure", "Code of Civil Procedure 1908"),
    (r"qanun-?\s?e-?\s?shahadat|\bqso\b|law of evidence", "Qanun-e-Shahadat Order 1984"),
    (r"constitution|\baa?ien\b", "Constitution of the Islamic Republic of Pakistan 1973"),
    (r"contract act", "Contract Act 1872"),
]]
GENERAL_TOPICS = [(re.compile(p, re.I), t.split()) for p, t in [
    (r"\bf\.?i\.?r\b|(report|complain\w*).{0,20}police|police.{0,30}(report|refus|not (writ|regist|tak))|parcha", "information cognizable offence police station reduced writing"),
    (r"\bbail\b|zamanat", "bail non-bailable offence accused released"),
    (r"arrest|giraftar|detain|lock-?up|remand|jail without", "arrest detained custody magistrate twenty-four hours grounds"),
    (r"murder|kill(ed|ing)? (my|a|the|him|her|some)|\bqatl", "qatl-e-amd punishment qatl"),
    (r"\btheft|\bsteal|\bstole|chori", "theft punishment"), (r"\brobb|snatch|dacoit", "robbery dacoity punishment"),
    (r"cheat|fraud|dhoka|scam", "cheating dishonestly inducing delivery property punishment"),
    (r"che(que|ck) (bounce|dishono|return)|(bounced?|dishono\w+) che(que|ck)|\bcheque\b", "dishonestly issuing cheque dishonoured"),
    (r"forg(ed|ery)|fake (document|paper|signature)|jaa?li", "forgery false document genuine punishment"),
    (r"kidnap|abduct|aghwa", "kidnapping abduction punishment"),
    (r"blackmail|threat|dhamki", "criminal intimidation threatening punishment"),
    (r"defam|spread\w* (lies|rumou?rs)|insult", "defamation imputation reputation punishment"),
    (r"harass|molest|modesty", "insulting modesty sexually harasses woman"),
    (r"\brape|sexual assault", "rape punishment"), (r"bribe|rishwat", "gratification public servant bribery"),
    (r"(breach|broke\w*|break\w*) .{0,25}(contract|agreement)|(contract|agreement).{0,25}(breach|broke)", "compensation loss damage caused breach contract"),
    (r"(contract|agreement).{0,30}(minor|child|under ?age)|(minor|child|under ?age).{0,30}(contract|agreement)", "competent contract age majority sound mind"),
    (r"(contract|agreement).{0,25}(void|valid|legal|cancel)|(void|valid) (contract|agreement)", "agreements contracts void free consent lawful consideration"),
    (r"\bcontracts?\b|muahida", "contract"),
    (r"witness|evidence|gawah|burden of proof|confess", "witness evidence testify proof"),
    (r"fundamental rights?|freedom of|right to (fair trial|education|information|life)|equal(ity)? before", "fundamental rights citizen freedom equality law"),
    (r"civil (suit|court|case)|decree|execution of", "civil suit court jurisdiction decree"),
    (r"search warrant|summons|warrant|cognizable|charge ?sheet|challan (in|to) court", "warrant summons court search issue"),
]]
NUMBERS = re.compile(r"(?:section|sec\.?|dafa|article|art\.?|u/s)\s*(\d{1,3})\s?-?([A-Za-z]{0,2})\b|\b(\d{1,3})\s?-?([A-Z]{0,2})\s*(?:of (?:the )?)?(?=ppc|p\.p\.c|cr\.? ?p|cpc|c\.p\.c|qso|pakistan penal|penal code)", re.I)
URGENT = re.compile(r"\bbeat(s|en|ing)?\b|violen|torture|\bhit(s|ting)? me|threaten\w* to (kill|hurt)|kill me|maar(ta|te|peet)", re.I)
GREET = re.compile(r"^\W*(hi|hello|hey|salam|salaam|aoa|assalam\w*|thanks?|thank you|ok|okay|bye|good (morning|evening))\b.{0,25}$", re.I)


def stem(w: str) -> str:
    for end in ("ations", "ation", "ings", "ing", "ies", "ied", "ed", "es", "s", "ly"):
        if w.endswith(end) and len(w) - len(end) >= 4:
            w = w[: -len(end)]
            break
    return w[:-1] if w.endswith(("e", "y")) and len(w) > 4 else w


def words(text: str) -> list[str]:
    return [stem(w) for w in re.findall(r"[a-z]{2,}", text.lower().replace("’", "").replace("'", "")) if w not in STOP]


class Index:
    def __init__(self, rows: list[dict]):
        self.rows, self.tf, self.len = rows, [], []
        df: Counter = Counter()
        for r in rows:
            c = Counter(words(r["text"]))
            for w in words(r["heading"] or ""):
                c[w] += 4                                  # a heading says what the section is about
            for w in set(words(r["act"])):
                c[w] += 1
            self.tf.append(c)
            self.len.append(sum(c.values()) or 1)
            df.update(c.keys())
        n = len(rows) or 1
        self.avg = sum(self.len) / n
        self.idf = {w: math.log(1 + (n - d + .5) / (d + .5)) for w, d in df.items()}

    def search(self, weights: dict[str, float], allowed, k: int, definitions: bool = False) -> list[tuple[float, set, dict]]:
        out = []
        for i, r in enumerate(self.rows):
            if not allowed(r):
                continue
            tf, norm, score, hit = self.tf[i], 1.2 * (.25 + .75 * self.len[i] / self.avg), 0.0, set()
            for w, q in weights.items():
                f = tf.get(w)
                if f:
                    score += q * self.idf[w] * f * 2.2 / (f + norm)
                    hit.add(w)
            if re.match(r"\W*(definitions?|interpretation|short title|title, extent|repeal|power to make rules|savings?|indemnity)\b", r["heading"] or "", re.I) and not (definitions and r["heading"].lower().startswith("def")):
                score *= .35                               # true but rarely the answer
            if score:
                out.append((score, hit, r))
        out.sort(key=lambda x: (-x[0], x[2]["act"], x[2]["sectionNo"]))
        return out[:k]


_lock = threading.Lock()
_cache: dict = {}
SOURCE = {"title": 1, "legalArea": 1, "officialUrl": 1, "appliesIn": 1, "updatedAt": 1, "type": 1, "year": 1, "note": 1, "textDate": 1}


def index(db: Database, general: bool = False) -> Index:
    """Built once per server process and again as soon as an administrator verifies, retires or reloads a law.
    The general laws have their own index, made at the first question about them, so they never change a property or family answer."""
    src = list(db.legal_sources.find({"status": "verified", "sectionCount": {"$gt": 0}, "legalArea": "general" if general else {"$ne": "general"}}, SOURCE).sort("_id", 1))
    key = (db.name, tuple((s["_id"], s["updatedAt"]) for s in src))
    with _lock:
        if _cache.get(general, (None,))[0] != key:
            by = {s["_id"]: s for s in src}
            rows = [{"sourceId": str(x["sourceId"]), "act": by[x["sourceId"]]["title"], "legalArea": by[x["sourceId"]]["legalArea"], "officialUrl": by[x["sourceId"]]["officialUrl"],
                     "appliesIn": by[x["sourceId"]].get("appliesIn") or "pakistan", "sectionNo": x["sectionNo"], "heading": x.get("heading"), "text": x["text"],
                     "page": x.get("page"), "note": by[x["sourceId"]].get("note"), "textDate": by[x["sourceId"]].get("textDate"), "type": by[x["sourceId"]]["type"], "year": by[x["sourceId"]]["year"]}
                    for x in db.legal_sections.find({"sourceId": {"$in": list(by)}}, {"sourceId": 1, "sectionNo": 1, "heading": 1, "text": 1, "page": 1})]
            ix = Index(rows)
            ix.meaning = None
            if settings.search_by_meaning and rows:
                try:
                    ix.meaning = meaning.Meaning(rows)
                except Exception as e:      # the word search works alone
                    log.warning("search by meaning is off: %s", type(e).__name__)
            _cache[general] = (key, ix)
        return _cache[general][1]


def quote(text: str, hit: set, limit: int = 420) -> str:
    """The exact words of the part of the section that matches best. '…' marks where the section continues."""
    parts = [p for p in re.split(r"(?<=[.;:])\s+(?=[\[(“A-Z])", text) if p]
    best, at = -1.0, 0
    for i in range(len(parts)):
        n = len(set(words(" ".join(parts[i:i + 2]))) & hit) - i * .01
        if n > best:
            best, at = n, i
    if at and len(" ".join(parts[:at + 1])) <= limit:
        at = 0
    out, j = parts[at] if parts else text, at + 1
    while j < len(parts) and len(out) + len(parts[j]) + 1 <= limit:
        out, j = f"{out} {parts[j]}", j + 1
    cut = len(out) > limit
    if cut:
        out = out[:limit].rsplit(" ", 1)[0]
    return ("… " if at else "") + out + (" …" if cut or j < len(parts) else "")


def place_in(text: str) -> str | None:
    if re.search(r"islamabad|\bict\b", text, re.I):
        return "islamabad"
    if re.search(r"punjab|lahore|rawalpindi|faisalabad|multan|gujranwala|sialkot|bahawalpur|sargodha|sahiwal|gujrat|jhelum|sheikhupura|kasur|okara", text, re.I):
        return "punjab"
    for place, names in (("sindh", r"sindh|karachi|hyderabad|sukkur|larkana|nawabshah|mirpurkhas"), ("kp", r"khyber|pakhtunkhwa|\bkpk?\b|peshawar|mardan|abbottabad|\bswat\b|kohat|bannu|mansehra|nowshera|dera ismail"),
                         ("balochistan", r"baloch|quetta|gwadar|khuzdar|turbat"), ("other", r"gilgit|baltistan|kashmir|muzaffarabad|mirpur\b")):
        if re.search(names, text, re.I):
            return place
    return None


def blend(idx: Index, good: list, question: str, found: list, place: str | None, area: str | None, step) -> list:
    """Joins both result lists by rank. Without a known topic a section must be clearly close in meaning to count."""
    try:
        scopes = [s for s, places in SCOPES.items() if place in places] if place else None
        near = idx.meaning.search(question[:1500], scopes, area)
        if found:      # also with the words the Acts use; this helps short and Roman Urdu questions
            both = {i: (s, p) for i, s, p in idx.meaning.search(f"{question[:1200]} ({' '.join(dict.fromkeys(w for f in found for w in f[1]))})", scopes, area)}
            for i, s, p in near:
                if s > both.get(i, (0,))[0]:
                    both[i] = (s, p)
            near = sorted(((i, s, p) for i, (s, p) in both.items()), key=lambda x: -x[1])[:10]
    except Exception as e:
        log.warning("search by meaning failed: %s", type(e).__name__)
        step("Searched by meaning", "Not available, used the word search only", "failed")
        return good
    near = [(i, s, p) for i, s, p in near if s >= (LIKE_TOPIC if found else LIKE)]
    step("Searched by meaning", f"{len(near)} sections with a close meaning")
    if not found and not near:
        return []
    row = {id(r): i for i, r in enumerate(idx.rows)}
    score, hit = Counter(), {}
    for n, (_, h, r) in enumerate(good):
        score[row[id(r)]] += (1 if found else WORDS_ALONE) / (RANK + n)
        hit[row[id(r)]] = h
    for n, (i, _, piece) in enumerate(near):
        score[i] += 1 / (RANK + n)
        hit[i] = hit.get(i) or set(words(piece))
    return [(s, hit[i], idx.rows[i]) for i, s in score.most_common()]


LIKE, LIKE_TOPIC, RANK, WORDS_ALONE = .35, .25, 5, .5      # chosen by measuring on everyday questions, see tests/test_meaning.py


def shown(rows: list, seen: dict | None = None, own=()) -> list[dict]:
    """The parts of a section an answer carries: exact words, where they come from and how close the match is."""
    top = rows[0][0]
    return [{key: r.get(key) for key in ("sourceId", "act", "legalArea", "officialUrl", "appliesIn", "sectionNo", "heading", "page", "note", "textDate")}
            | {"quote": quote(r["text"], hit), "strength": "strong" if score >= .75 * top else "related", "score": round(100 * score / top, 1),
               "matched": [(seen or {}).get(w, w) for w in own if w in hit][:8]} for score, hit, r in rows]


def cited(idx: Index, question: str) -> list:
    """Sections the question names itself, such as "section 420 PPC"."""
    nums = {f"{a or c}{(b or d).upper()}" for a, b, c, d in NUMBERS.findall(question)} | {a or c for a, b, c, d in NUMBERS.findall(question) if (b or d).lower() in ("of", "in", "is", "on")}
    low = question.lower()
    names = [t for p, t in GENERAL_LAWS if p.search(question)] + [a for a in {r["act"] for r in idx.rows} if re.sub(r"\W*\d{4}\b.*", "", a).lower() in low]
    return [(1.0, set(words(question)), r) for r in idx.rows if r["sectionNo"] in nums and r["act"] in names][:4]


def general_search(db: Database, question: str, k: int, step, own: Counter, seen: dict) -> list:
    """The Constitution, the codes, the law of evidence and the Contract Act: only those an administrator has verified."""
    names = [t for p, t in GENERAL_LAWS if p.search(question)]
    found = [(1, terms, None) for p, terms in GENERAL_TOPICS if p.search(question)]
    if not names and not found:
        return []
    idx = index(db, True)
    if not idx.rows:
        return []
    exact = cited(idx, question)
    if exact:
        step("Found the section you named", f"{len(exact)} in {exact[0][2]['act']}")
        return exact
    weights = {w: 1.0 for w in own} | {w: 1.6 for _, terms, _ in found for t in terms for w in words(t)}
    held = {r["act"] for r in idx.rows}
    allowed = (lambda r: r["act"] in names) if held & set(names) else (lambda r: True)
    hits = idx.search(weights, allowed, k * 2)
    step("Searched the general laws by words", f"{sum(map(allowed, idx.rows))} sections checked")
    good = [h for h in hits if h[0] >= .5 * hits[0][0] and len(h[1]) >= min(2, len(weights))]
    if idx.meaning:
        good = [h for h in blend(idx, good, question, found, None, None, step) if allowed(h[2])]
    return good[:k]


def search(db: Database, question: str, place: str | None = None, k: int = 4, document: bool = False) -> dict:
    """{status: found | no_match | outside | empty | greeting, area, sections, steps}"""
    t0 = time.perf_counter()
    steps = []

    def step(name, summary, status="ok"):
        nonlocal t0
        t = time.perf_counter()
        steps.append({"name": name, "summary": summary, "status": status, "durationMs": round((t - t0) * 1000)})
        t0 = t

    base = {"urgent": bool(not document and URGENT.search(question)), "area": None, "sections": [], "steps": steps, "generator": NAME}
    if GREET.match(question):
        return {**base, "status": "greeting"}
    own = Counter(words(question))
    seen: dict[str, str] = {}                              # the word as the citizen wrote it
    for w in re.findall(r"[a-z]{2,}", question.lower().replace("’", "").replace("'", "")):
        seen.setdefault(stem(w), w)
    weights = {w: 1.0 + (min(math.log(n), 2) if document else 0) for w, n in own.items()}
    areas: Counter = Counter()
    found = []
    for pat, terms, area in TOPICS:
        n = len(pat.findall(question)) if document else bool(pat.search(question))
        if n >= (2 if document else 1):
            found.append((n, terms, area))
    if not document and any(" ".join(t) not in BROAD for _, t, _ in found):
        for _, t, _ in found:
            for w in BROAD.get(" ".join(t), ()):
                if stem(w) in weights:
                    weights[stem(w)] = .3
        found = [f for f in found if " ".join(f[1]) not in BROAD]
    for n, terms, area in found:
        if n:
            for a in ("property", "family") if area == "both" else (area,) if area else ():
                areas[a] += min(n, 5)
            for w in map(stem, terms):
                weights[w] = max(weights.get(w, 0), 1.6) if not document else weights.get(w, 0) + .8
    area = areas.most_common(1)[0][0] if areas else None
    if not document and (not areas or any(p.search(question) for p, _ in GENERAL_LAWS)):
        rows = general_search(db, question, k, step, own, seen)
        if rows:
            step("Kept the best matches", f"{len(rows)} sections, quoted word for word")
            return {**base, "status": "found", "area": "general", "sections": shown(rows, seen, own)}
    if not document and not areas and any(p.search(question) for p, _ in GENERAL_LAWS):      # better no answer than sections of another law
        step("Looked for the law you named", "It is not verified yet, or nothing in it matches", "failed")
        return {**base, "status": "no_match"}
    if not areas and OUTSIDE.search(question):
        step("Read the question", "It is not about property or family law", "skipped")
        return {**base, "status": "outside"}
    step("Read the question", f"Looks like {area} law" if area else "No clear topic, searching all laws")
    idx = index(db)
    if not idx.rows:
        step("Searched the verified laws", "No verified law is loaded yet", "failed")
        return {**base, "status": "empty", "area": area}
    mixed = len(areas) > 1 and areas.most_common(2)[1][1] == areas.most_common(1)[0][1]
    allowed = lambda r: (not place or place in SCOPES[r["appliesIn"]]) and (not area or mixed or r["legalArea"] == area)      # noqa: E731
    named = [] if document else cited(idx, question)
    if named:
        step("Found the section you named", f"{len(named)} in {named[0][2]['act']}")
        return {**base, "status": "found", "area": named[0][2]["legalArea"], "sections": shown(named, seen, own)}
    pool = sum(1 for r in idx.rows if allowed(r))
    hits = idx.search(weights, allowed, k * 2, any("definitions" in f[1] for f in found))
    step("Searched by words", f"{pool} sections checked")
    # a real match shares the topic's words, or at least two rare words of the question
    good = [h for h in hits if h[0] >= .5 * hits[0][0]] if hits else []
    need = 2 if len(own) > 1 else 1
    if not areas:
        good = [h for h in good if len(h[1]) >= max(2, math.ceil(len(own) * .5)) and h[0] >= 7]
    good = [h for h in good if len(h[1]) >= need][:k * 2]
    if idx.meaning and not document:
        good = blend(idx, good, question, found, place, None if mixed else area, step)
    good = good[:k]
    if not good:
        step("Kept the best matches", "Nothing matched well enough", "failed")
        return {**base, "status": "no_match" if areas or not OUTSIDE.search(question) else "outside", "area": area}
    secs = shown(good, seen, own)
    step("Kept the best matches", f"{len(secs)} sections, quoted word for word")
    return {**base, "status": "found", "area": area or good[0][2]["legalArea"], "sections": secs}


def library(db: Database, text: str, mode: str = "both", area: str | None = None, place: str | None = None, kind: str | None = None, year: int | None = None, k: int = 20) -> list[dict]:
    """Search in the law library with filters. mode: words, meaning or both."""
    out = []
    for general in ([True] if area == "general" else [False] if area else [False, True]):
        idx = index(db, general)
        allowed = lambda r: (not area or r["legalArea"] == area) and (not place or place in SCOPES[r["appliesIn"]]) and (not kind or r["type"] == kind) and (not year or r["year"] == year)      # noqa: E731
        ranks: Counter = Counter()
        hit: dict = {}
        exact = [i for i, r in enumerate(idx.rows) if any(r is x[2] for x in cited(idx, text)) and allowed(r)]
        if mode != "meaning":
            row = {id(r): i for i, r in enumerate(idx.rows)}
            for n, (_, h, r) in enumerate(idx.search({w: 1.0 for w in words(text)}, allowed, k)):
                ranks[row[id(r)]] += 1 / (RANK + n)
                hit[row[id(r)]] = h
        if mode != "words" and idx.meaning:
            near = [x for x in idx.meaning.search(text[:1500], None, None, 200) if x[1] >= LIKE and allowed(idx.rows[x[0]])][:k]
            for n, (i, _, piece) in enumerate(near):
                ranks[i] += 1 / (RANK + n)
                hit[i] = hit.get(i) or set(words(piece))
        for i in exact:
            ranks[i] += 1
            hit.setdefault(i, set())
        out += [(s, hit[i], idx.rows[i]) for i, s in ranks.items()]
    out.sort(key=lambda x: (-x[0], x[2]["act"], x[2]["sectionNo"]))
    return shown(out[:k]) if out else []
