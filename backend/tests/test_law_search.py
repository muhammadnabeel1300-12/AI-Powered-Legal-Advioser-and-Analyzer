"""The assistant quotes verified law only: search, refusals, place, documents and the text of a law."""
from pathlib import Path

import pytest
from test_audit_fixes import boss, citizen  # noqa: F401  (boss is a fixture)

from scripts.load_laws import load

DATA = Path(__file__).parents[1] / "data" / "laws"


@pytest.fixture(scope="module")
def laws(api, db, boss):  # noqa: F811
    c, _ = citizen(api)
    db.legal_sources.update_many({"status": "verified"}, {"$set": {"status": "retired"}})
    load(db, DATA)
    empty = api.post("/api/ai/ask", json={"question": "landlord wants to evict me"}, headers=c).json()
    assert empty["status"] == "empty" and empty["sections"] == []          # loaded, but nobody has verified it yet
    for s in api.get("/api/admin/kb/sources?limit=100", headers=boss).json()["items"]:
        if s["sectionCount"]:
            assert api.post(f"/api/admin/kb/sources/{s['id']}/status", json={"status": "verified"}, headers=boss).status_code == 200
    return c


def ask(api, h, q, place=None):
    r = api.post("/api/ai/ask", json={"question": q, "place": place}, headers=h)
    assert r.status_code == 200, r.text
    return r.json()


@pytest.mark.parametrize("q,place,act,section", [
    ("My landlord told me verbally to leave the shop", "punjab", "Punjab Rented Premises Act 2009", "15"),
    ("landlord is evicting me from my flat", "islamabad", "Islamabad Rent Restriction Ordinance 2001", "17"),
    ("landlord refuses to accept my rent", "punjab", "Punjab Rented Premises Act 2009", "20"),
    ("I want khula from my husband", None, "Dissolution of Muslim Marriages Act 1939", "2"),
    ("my husband gave me talaq by whatsapp", None, "Muslim Family Laws Ordinance 1961", "7"),
    ("husband married a second wife without my permission", None, "Muslim Family Laws Ordinance 1961", "6"),
    ("husband is not paying maintenance for the children", None, "Muslim Family Laws Ordinance 1961", "9"),
    ("who gets custody of my son after divorce", None, "Guardians and Wards Act 1890", "17"),
    ("my brothers are not giving me my share in our late father's property", "punjab", "West Pakistan Muslim Personal Law (Shariat) Application Act 1962", "2"),
    ("someone did qabza on my plot", "other", "Illegal Dispossession Act 2005", "3"),
    ("how to get a succession certificate from nadra", "punjab", "Punjab Letters of Administration and Succession Certificates Act 2021", "6"),
    ("is it necessary to register a sale deed", "punjab", "Registration Act 1908", "17"),
    ("seller refuses to transfer the plot after the agreement", "punjab", "Specific Relief Act 1877", "12"),
    ("minimum age for marriage of a girl", "punjab", "Punjab Child Marriage Restraint Act 2026", "2"),
    ("we are joint owners and want partition of the house", "punjab", "Punjab Partition of Immovable Property Act 2012", "4"),
    ("haq mehr is not paid", None, "Muslim Family Laws Ordinance 1961", "10"),
])
def test_finds_the_right_section(api, laws, q, place, act, section):
    r = ask(api, laws, q, place)
    assert r["status"] == "found" and (act, section) in [(s["act"], s["sectionNo"]) for s in r["sections"]], [(s["act"], s["sectionNo"]) for s in r["sections"]]


@pytest.mark.parametrize("q,status", [("I was fired from my job", "outside"), ("how do I get a UK visa", "outside"), ("who won the cricket match", "outside"),
                                      ("what is the capital of France", "no_match"), ("salam", "greeting")])
def test_does_not_answer_other_subjects(api, laws, q, status):
    r = ask(api, laws, q)
    assert r["status"] == status and r["sections"] == []


def test_quotes_are_the_exact_words_and_place_matters(api, db, laws):
    r = ask(api, laws, "landlord wants to evict me from my house in Lahore")
    assert r["place"] == "punjab" and all(s["appliesIn"] != "islamabad" for s in r["sections"])
    for s in r["sections"]:
        text = next(x["text"] for x in api.get(f"/api/laws/{s['sourceId']}/sections", headers=laws).json()["sections"] if x["sectionNo"] == s["sectionNo"])
        assert s["quote"].strip("… ") in text
    assert all(s["appliesIn"] in ("pakistan", "punjab_version") for s in ask(api, laws, "someone grabbed my land in Karachi")["sections"])


def test_only_real_citations_count_as_law_search(api, laws):
    sid = api.post("/api/ai/sessions", json={"mode": "agent"}, headers=laws).json()["id"]
    for cite, name in ({"act": "Punjab Rented Premises Act 2009", "section": "15"}, "law-search"), ({"act": "Punjab Rented Premises Act 2009", "section": "999"}, "client-prototype"):
        m = api.post(f"/api/ai/sessions/{sid}/messages", json={"role": "assistant", "content": "x", "citations": [cite]}, headers=laws).json()
        assert m["agentRun"]["generator"]["name"] == name


def pdf(text: str) -> bytes:
    body = "BT /F1 12 Tf 40 760 Td 14 TL " + " ".join(f"({line}) Tj T*" for line in text.split("\n")) + " ET" if text else ""
    objs = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
            f"<</Length {len(body)}>>stream\n{body}\nendstream", "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"]
    out, at = "%PDF-1.4\n", []
    for i, o in enumerate(objs, 1):
        at.append(len(out))
        out += f"{i} 0 obj{o}endobj\n"
    x = len(out)
    return (out + f"xref\n0 6\n0000000000 65535 f \n" + "".join(f"{a:010} 00000 n \n" for a in at) + f"trailer<</Size 6/Root 1 0 R>>\nstartxref\n{x}\n%%EOF").encode()


def test_matches_a_document_and_admits_a_scan(api, db, laws):
    rent = pdf("RENT AGREEMENT between the landlord and the tenant for a shop in Lahore.\nThe tenant shall pay the rent to the landlord by the fifth day of every month.\n"
               "The landlord may evict the tenant if the rent is not paid. The tenancy is for two years.")
    up = lambda name, data: api.post("/api/documents", files={"file": (name, data, "application/pdf")}, data={"purpose": "ai_analysis"}, headers=laws).json()["id"]      # noqa: E731
    did = up("rent.pdf", rent)
    r = api.post("/api/ai/match-document", json={"documentId": did}, headers=laws).json()
    assert r["status"] == "found" and r["area"] == "property" and "Punjab Rented Premises Act 2009" in [s["act"] for s in r["sections"]], r
    assert api.get("/api/ai/analyses", headers=laws).json()["items"][0]["generator"]["name"] == "law-search"
    assert api.post("/api/ai/match-document", json={"documentId": up("scan.pdf", pdf(""))}, headers=laws).json()["status"] == "no_text"
    other, _ = citizen(api)
    assert api.post("/api/ai/match-document", json={"documentId": did}, headers=other).status_code == 404


def test_citizens_read_verified_text_only(api, db, laws, boss):  # noqa: F811
    s = db.legal_sources.find_one({"title": "Dissolution of Muslim Marriages Act 1939"})
    r = api.get(f"/api/laws/{s['_id']}/sections", headers=laws).json()
    assert [x["sectionNo"] for x in r["sections"]] == ["1", "2", "3", "4", "5"] and "verifiedBy" not in r
    api.post(f"/api/admin/kb/sources/{s['_id']}/status", json={"status": "retired"}, headers=boss)
    assert api.get(f"/api/laws/{s['_id']}/sections", headers=laws).status_code == 404
    assert api.get(f"/api/admin/kb/sources/{s['_id']}/sections", headers=laws).status_code == 403
    assert len(api.get(f"/api/admin/kb/sources/{s['_id']}/sections", headers=boss).json()["sections"]) == 5
    assert "Dissolution of Muslim Marriages Act 1939" not in [x["act"] for x in ask(api, laws, "I want khula")["sections"]]      # the search forgets it at once


def test_reload_changes_nothing_when_the_text_is_the_same(db, laws):
    n = db.legal_sections.count_documents({})
    assert all(x.startswith("same") for x in load(db, DATA, refresh=True)) and db.legal_sections.count_documents({}) == n
