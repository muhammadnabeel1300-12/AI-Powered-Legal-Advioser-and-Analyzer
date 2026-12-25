"""The general laws, versions of a text, uploading a law, and the library search with filters."""
import io
import json
from pathlib import Path

import pytest
from conftest import login, make_admin
from test_audit_fixes import boss, citizen  # noqa: F401  (boss is a fixture)

from app.services import law_text
from scripts.load_laws import load

DATA = Path(__file__).parents[1] / "data" / "laws"
GENERAL = ["const", "contract", "cpc", "crpc", "ppc", "qso"]
SRC = {"title": "Upload Test Tenancy Act", "type": "Act", "year": 2020, "legalArea": "property", "officialUrl": "https://pakistancode.gov.pk/x"}
TEXT = """THE UPLOAD TEST TENANCY ACT
CONTENTS
1. Short title
2. Definitions
3. Notice of zebrafish
1. Short title.— This Act may be called the Upload Test Tenancy Act.
2. Definitions.— In this Act, a zebrafish means a small
striped fish kept by a tenant.
3. Notice of zebrafish.— A tenant shall give the landlord written notice of
every zebrafish within ten days.
2A. This line belongs to section 3 because its number goes back.
5. Penalty.— Whoever hides a zebrafish shall pay a fine."""


def up(api, h, sid, text, name="law.txt", **form):
    return api.post(f"/api/admin/kb/sources/{sid}/text", files={"file": (name, io.BytesIO(text if isinstance(text, bytes) else text.encode()))}, data=form, headers=h)


def ask(api, h, q, place=None):
    r = api.post("/api/ai/ask", json={"question": q, "place": place}, headers=h)
    assert r.status_code == 200, r.text
    return r.json()


@pytest.mark.parametrize("key", GENERAL)
def test_general_laws_are_complete(key):
    d = json.loads((DATA / f"{key}.json").read_text(encoding="utf-8"))
    nos = [s["no"] for s in d["sections"]]
    assert d["legalArea"] == "general" and d["officialUrl"].startswith("https://pakistancode.gov.pk/") and d["textDate"] and len(nos) == len(set(nos))
    assert all(s["text"] and s["page"] and len(s["text"]) < law_text.PART for s in d["sections"])
    assert [s["page"] for s in d["sections"]] == sorted(s["page"] for s in d["sections"])
    assert [law_text.order(n) for n in nos if n != "Annex"] == sorted(law_text.order(n) for n in nos if n != "Annex")


@pytest.fixture(scope="module")
def laws(api, db, boss):  # noqa: F811
    c, _ = citizen(api)
    db.legal_sources.update_many({"status": "verified"}, {"$set": {"status": "retired"}})
    load(db, DATA)
    for s in db.legal_sources.find({"legalArea": {"$ne": "general"}, "sectionCount": {"$gt": 0}}):
        db.legal_sources.update_one({"_id": s["_id"]}, {"$set": {"status": "verified"}})
    assert ask(api, c, "what is the punishment for theft")["status"] == "outside"      # loaded, but nobody has verified the general laws yet
    assert ask(api, c, "section 420 ppc")["sections"] == []
    db.legal_sources.update_many({"legalArea": "general"}, {"$set": {"status": "verified"}})
    return c


@pytest.mark.parametrize("q,act,no", [
    ("section 420 PPC", "Pakistan Penal Code 1860", "420"),
    ("What does article 10A of the constitution say", "Constitution of the Islamic Republic of Pakistan 1973", "10A"),
    ("s 489-F ppc", "Pakistan Penal Code 1860", "489F"),
    ("police refused to write my FIR", "Code of Criminal Procedure 1898", "154"),
    ("someone gave me a cheque and it bounced", "Pakistan Penal Code 1860", "489F"),
    ("what is the punishment for theft", "Pakistan Penal Code 1860", "379"),
    ("how to get bail", "Code of Criminal Procedure 1898", "497"),
    ("who can be a witness", "Qanun-e-Shahadat Order 1984", "3"),
    ("compensation for breach of contract", "Contract Act 1872", "73"),
    ("is an agreement with a minor valid", "Contract Act 1872", "11"),
    ("section 5 of the Muslim Family Laws Ordinance", "Muslim Family Laws Ordinance 1961", "5"),
])
def test_general_questions(api, laws, q, act, no):
    r = ask(api, laws, q)
    assert r["status"] == "found" and (act, no) in [(s["act"], s["sectionNo"]) for s in r["sections"]], [(s["act"], s["sectionNo"]) for s in r["sections"]]


def test_property_and_family_answers_stay_the_same(api, db, laws):
    qs = [("My landlord told me verbally to leave the shop", "punjab"), ("I want khula from my husband", None), ("someone did qabza on my plot", "punjab"), ("minimum age for marriage of a girl", "sindh")]
    before = [[(s["act"], s["sectionNo"]) for s in ask(api, laws, q, p)["sections"]] for q, p in qs]
    db.legal_sources.update_many({"legalArea": "general"}, {"$set": {"status": "retired"}})
    after = [[(s["act"], s["sectionNo"]) for s in ask(api, laws, q, p)["sections"]] for q, p in qs]
    db.legal_sources.update_many({"legalArea": "general"}, {"$set": {"status": "verified"}})
    assert before == after and all(before)


@pytest.mark.parametrize("q", ["I was fired from my job", "how do I get a UK visa", "who won the cricket match", "what is the capital of France", "Tell me a joke"])
def test_other_subjects_still_get_no_law(api, laws, q):
    assert ask(api, laws, q)["sections"] == []


def test_answers_say_where_they_come_from(api, laws):
    s = ask(api, laws, "section 420 PPC")["sections"][0]
    assert s["page"] and s["textDate"] == "2025-11-30" and "Under Review" in s["note"] and s["officialUrl"].startswith("https://pakistancode.gov.pk/")


def test_library_search_and_filters(api, laws):
    get = lambda **p: api.get("/api/laws/search", params=p, headers=laws)      # noqa: E731
    for mode in ("words", "meaning", "both"):
        r = get(q="custody of a minor child", mode=mode)
        assert r.status_code == 200 and "Guardians and Wards Act 1890" in [x["act"] for x in r.json()["items"]], mode
    assert {x["legalArea"] for x in get(q="notice", area="family").json()["items"]} == {"family"}
    assert all(x["appliesIn"] in ("sindh", "pakistan", "punjab_version") for x in get(q="rent", place="sindh").json()["items"])
    assert {x["act"] for x in get(q="punishment", type="Code", year=1860).json()["items"]} == {"Pakistan Penal Code 1860"}
    assert get(q="x").status_code == 422 and get(q="rent", area="tax").status_code == 422 and get(q="qwxzv", mode="words").json()["items"] == []
    assert api.get("/api/laws/search?q=rent").status_code == 401
    assert [x["title"] for x in api.get("/api/laws?type=Constitution", headers=laws).json()["items"]] == ["Constitution of the Islamic Republic of Pakistan 1973"]


def test_upload_preview_save_verify_version(api, db, boss, laws):  # noqa: F811
    sid = api.post("/api/admin/kb/sources", json=SRC, headers=boss).json()["id"]
    r = up(api, boss, sid, TEXT)
    assert r.status_code == 200, r.text
    d = r.json()
    assert not d["saved"] and [s["sectionNo"] for s in d["sections"]] == ["1", "2", "3", "5"] and d["sections"][2]["heading"] == "Notice of zebrafish" and "section 4" in d["notes"][0]
    assert api.get(f"/api/admin/kb/sources/{sid}/sections", headers=boss).json()["sections"] == []      # a preview stores nothing
    assert up(api, boss, sid, TEXT, save="true", textDate="2024-05-01").json()["version"] == 1
    seen = lambda: "3" in [x["sectionNo"] for x in api.get("/api/laws/search?q=zebrafish notice", headers=laws).json()["items"] if x["act"] == SRC["title"]]      # noqa: E731
    assert not seen()           # not verified
    api.post(f"/api/admin/kb/sources/{sid}/status", json={"status": "verified"}, headers=boss)
    assert seen()
    assert up(api, boss, sid, TEXT, save="true").status_code == 409
    new = TEXT.replace("ten days", "thirty days")
    r = up(api, boss, sid, new, save="true", textDate="2026-05-01", reason="Amendment Act 2026").json()
    assert r["version"] == 2 and r["changes"] == {"added": [], "removed": [], "changed": ["3"]}
    src = db.legal_sources.find_one({"title": SRC["title"]})
    assert src["status"] == "awaiting_review" and src["version"] == 2 and src["textDate"] == "2026-05-01"
    assert not seen()           # the new text waits for a person again
    v = api.get(f"/api/admin/kb/sources/{sid}/versions", headers=boss).json()
    assert v["current"] == 2 and v["items"][0]["version"] == 1 and v["items"][0]["wasVerified"] and v["items"][0]["reason"] == "Amendment Act 2026"
    old = api.get(f"/api/admin/kb/sources/{sid}/versions/1", headers=boss).json()
    assert "ten days" in old["sections"][2]["text"] and old["changes"]["changed"] == ["3"]
    assert api.get(f"/api/admin/kb/sources/{sid}/versions/9", headers=boss).status_code == 404
    assert db.audit_logs.count_documents({"action": "source.text", "targetId": str(src["_id"])}) == 2


@pytest.mark.parametrize("name,data,code", [
    ("law.exe", b"MZ\x90\x00", 415), ("law.txt", b"", 422), ("law.txt", b"no numbers in this text at all, only some words that go on and on, one after another, for quite a while, until it ends here today my friends", 422),
    ("law.json", b"{not json", 422), ("law.json", b'{"sections":[{"no":"1","text":"a"},{"no":"1","text":"b"}]}', 422), ("law.json", b'{"sections":[{"no":"<b>","text":"a"}]}', 422), ("law.txt", b"1" * (4 * 1024 * 1024 + 1), 413),
])
def test_bad_files_are_refused(api, boss, db, laws, name, data, code):  # noqa: F811
    sid = str(db.legal_sources.find_one({"title": "Illegal Dispossession Act 2005"})["_id"])
    assert up(api, boss, sid, data, name, save="true").status_code == code
    assert db.legal_sources.find_one({"title": "Illegal Dispossession Act 2005"})["status"] == "verified"


def test_only_allowed_admins_change_a_text(api, db, laws):
    make_admin(db, "kbreader@example.com", "admin", ["kb.view"])
    v = login(api, "kbreader@example.com", admin=True)
    sid = str(db.legal_sources.find_one({"title": "Illegal Dispossession Act 2005"})["_id"])
    assert up(api, v, sid, TEXT).status_code == 403 and up(api, laws, sid, TEXT).status_code == 403
    assert api.patch(f"/api/admin/kb/sources/{sid}", json={"note": "x"}, headers=v).status_code == 403
    assert api.get(f"/api/admin/kb/sources/{sid}/versions", headers=laws).status_code == 403


def test_note_and_amendments(api, db, boss, laws):  # noqa: F811
    sid = str(db.legal_sources.find_one({"title": "Illegal Dispossession Act 2005"})["_id"])
    r = api.patch(f"/api/admin/kb/sources/{sid}", json={"note": "Checked", "textDate": "2024-01-02", "amendments": [{"law": "Test Amendment Act", "year": 2017}]}, headers=boss)
    assert r.status_code == 200 and r.json()["amendments"][0]["year"] == 2017 and r.json()["status"] == "verified"
    assert api.patch(f"/api/admin/kb/sources/{sid}", json={"textDate": "yesterday"}, headers=boss).status_code == 422


def test_refresh_keeps_the_old_text(db, laws, tmp_path):
    d = json.loads((DATA / "ida.json").read_text(encoding="utf-8"))
    d["sections"][0]["text"] += " Changed."
    (tmp_path / "ida.json").write_text(json.dumps(d), encoding="utf-8")
    assert load(db, tmp_path)[0].startswith("different")
    assert "version 2" in load(db, tmp_path, True)[0]
    src = db.legal_sources.find_one({"title": d["title"]})
    assert src["status"] == "awaiting_review" and db.legal_source_versions.find_one({"sourceId": src["_id"], "version": 1})["sections"][0]["text"] + " Changed." == d["sections"][0]["text"]
