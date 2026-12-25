"""Search by meaning (Qdrant) together with the word search, on questions in everyday words that nothing was tuned on."""
import json
from pathlib import Path

import pytest

from app.config import settings
from app.services import law_search as L
from app.services import meaning as M
from scripts.load_laws import FEDERAL_IN_PUNJAB, SCOPE

# question, place, sections that answer it (file:section)
QUESTIONS = [      # written after the changes and before running them; no setting is chosen with these
("The landlord locked my shop because of a quarrel","punjab","498:15 498:12 498:10 ida:3"),("Is a verbal rent deal valid","punjab","498:5 498:9 498:8"),("My tenant gave my flat to his friend","punjab","498:11 498:13 498:15"),
("Can I get my land back quickly from someone who occupied it","punjab","2998:18 2998:10 2998:7 ida:7 ida:8 8a:9 8a:8 2998:4"),("Fee for the inheritance certificate","punjab","2788:9"),("We are five heirs and one refuses to sell the family house","punjab","2528:4 2528:10 2528:11"),
("Does a gift of land need to be on paper","punjab","8c:123 36a:17"),("My wife refuses to come home, what can I do","punjab","177:5"),("Is my marriage over if I become a Christian","punjab","dmma:4"),
("How much can my parents spend on the wedding","punjab","dowry:6"),("May I live in my husband's house during the case","punjab","2634:5 2634:8"),("Punishment for a false complaint against a man","punjab","2634:19"),
("Who decides about a second marriage","punjab","777a:6"),("What happens if the tenant does not come to court","sindh","si_rent:19 si_rent:15"),("The new owner bought the building, do I still pay","sindh","si_rent:18 si_rent:10"),
("A priest performed a wedding of a small girl","sindh","si_child:4"),("Violent brother in my home in Swat","kp","kp_dv:3 kp_dv:12 kp_dv:14 kp_dv:13 kp_dv:2"),("I am a widow and my in-laws took my husband's land","kp","kp_women:4 kp_women:5 kp_women:7"),
("Landlord in Quetta asks for extra money before giving the house","balochistan","ba_rent:7 ba_rent:6"),("What does a protection officer do","balochistan","ba_dv:19 ba_dv:18"),
]


@pytest.fixture(scope="module")
def rows():
    out = []
    for f in sorted((Path(__file__).parents[1] / "data" / "laws").glob("*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        if d["legalArea"] == "general":      # these have their own index
            continue
        scope = "punjab_version" if f.stem in FEDERAL_IN_PUNJAB else SCOPE[d["appliesIn"]]
        out += [{"sourceId": f.stem, "act": d["title"], "legalArea": d["legalArea"], "officialUrl": d["officialUrl"], "appliesIn": scope, "sectionNo": s["no"], "heading": s["heading"], "text": s["text"]}
                for s in d["sections"]]
    return out


@pytest.fixture(scope="module")
def full(rows):
    ix = L.Index(rows)
    ix.meaning = M.Meaning(rows)
    return ix


def right(monkeypatch, ix):
    monkeypatch.setattr(L, "index", lambda db: ix)
    return sum(any(f"{s['sourceId']}:{s['sectionNo']}" in ok.split() for s in L.search(None, q, place)["sections"]) for q, place, ok in QUESTIONS)


def test_vectors_are_ready_for_every_law(rows):
    have = M._ready()
    assert all(M.key(p) in have for r in rows for p in M.pieces(r["heading"], r["text"])), "run python -m scripts.embed_laws"


def test_both_searches_beat_words_alone(rows, full, monkeypatch):
    words = L.Index(rows)
    words.meaning = None
    both, alone = right(monkeypatch, full), right(monkeypatch, words)
    assert both >= 16 and both > alone + 3, (both, alone)


def test_only_laws_of_the_place(full, monkeypatch):
    monkeypatch.setattr(L, "index", lambda db: full)
    for place in ("sindh", "kp", "balochistan"):
        secs = L.search(None, "the owner of my house wants me to leave", place)["sections"]
        assert secs and all(s["appliesIn"] in (place, "pakistan", "punjab_version") for s in secs) and secs[0]["appliesIn"] == place


@pytest.mark.parametrize("q", ["What is the best phone to buy", "How to cook biryani", "My flight was cancelled and I want my money back", "How can I lose weight", "Is it legal to import a car", "Tell me a joke"])
def test_other_subjects_get_no_law(full, monkeypatch, q):
    monkeypatch.setattr(L, "index", lambda db: full)
    assert L.search(None, q, "punjab")["status"] in ("no_match", "outside")


def test_words_still_work_when_qdrant_fails(full, monkeypatch):
    monkeypatch.setattr(L, "index", lambda db: full)
    monkeypatch.setattr(full.meaning, "search", lambda *a, **k: 1 / 0)
    r = L.search(None, "landlord refuses to accept my rent", "punjab")
    assert r["status"] == "found" and any(s["status"] == "failed" for s in r["steps"]) and settings.qdrant_url == ""


def test_the_quick_filter_gives_the_same_result(full):
    m = full.meaning.models
    for q, scopes, area in (("landlord wants me out", ["punjab", "pakistan", "punjab_version"], "property"), ("custody of my son", ["sindh", "pakistan"], "family"), ("notice", None, "family"), ("rent", ["balochistan"], None)):
        must = ([m.FieldCondition(key="appliesIn", match=m.MatchAny(any=scopes))] if scopes else []) + ([m.FieldCondition(key="legalArea", match=m.MatchValue(value=area))] if area else [])
        want = full.meaning.db.query_points(full.meaning.name, query=M.embed([q])[0].tolist(), query_filter=m.Filter(must=must), limit=50).points
        rows: dict = {}
        for p in want:
            rows.setdefault(full.meaning.owner[p.id], p.score)
        assert [(i, round(s, 5)) for i, s, _ in full.meaning.search(q, scopes, area)] == [(i, round(s, 5)) for i, s in list(rows.items())[:10]]
