"""Simple-word answers: only checked sentences are shown; limits are shared through the database; text read from a scan."""
import json

import httpx
import pytest
from test_audit_fixes import boss, citizen  # noqa: F401
from test_law_search import laws, pdf  # noqa: F401

from app.config import settings
from app.security import take
from app.services import explain as ex

SECS = [{"act": "Test Act 2009", "sectionNo": "15", "heading": "Grounds", "text": "A landlord may seek eviction if the rent is not paid within a period of thirty days."},
        {"act": "Test Act 2009", "sectionNo": "20", "heading": "Deposit", "text": "A tenant may deposit the rent in the Rent Tribunal."}]


@pytest.mark.parametrize("text,sources,kept", [
    ("Your landlord can ask for eviction if you do not pay within 30 days.", [1], True),
    ("Your landlord can ask for eviction if you do not pay within thirty days.", [1], True),
    ("Your landlord can ask for eviction if you do not pay within 60 days.", [1], False),
    ("Your landlord can ask for eviction if you do not pay within ninety days.", [1], False),
    ("You may deposit the rent within 30 days in the Tribunal.", [2], False),        # the number stands in another section
    ("You may deposit the rent in the Rent Tribunal.", [3], False),
    ("You may deposit the rent in the Rent Tribunal.", [], False),
    ("Section 20 lets you deposit the rent in the Tribunal.", [2], True),
    ("Read more at https://example.com about your rent.", [2], False),
])
def test_every_sentence_is_checked(text, sources, kept):
    assert bool(ex.check([{"text": text, "sources": sources}], SECS)) is kept


def test_personal_numbers_are_removed():
    t = ex.hide_personal("I am Ali, 35202-1234567-1, 0300 1234567, +923001234567, ali@example.com and rent is 45000")
    assert "1234567" not in t and "@" not in t and "45000" in t


def reply(monkeypatch, sentences, seen=None, status=200):
    monkeypatch.setattr(settings, "llm_api_key", "test-key")

    def post(url, json=None, headers=None, timeout=None):  # noqa: A002
        if seen is not None:
            seen.append(json)
        return httpx.Response(status, json={"choices": [{"message": {"content": __import__("json").dumps({"sentences": sentences})}}]}, request=httpx.Request("POST", url))
    monkeypatch.setattr(ex.httpx, "post", post)


def refs(api, h):
    r = api.post("/api/ai/ask", json={"question": "landlord wants to evict me", "place": "punjab"}, headers=h).json()
    return r, [{"sourceId": s["sourceId"], "sectionNo": s["sectionNo"]} for s in r["sections"]]


def test_explain_endpoint(api, db, laws, monkeypatch):  # noqa: F811
    r, sec = refs(api, laws)
    body = {"question": "landlord wants to evict me, call 03001234567", "sections": sec}
    assert r["canExplain"] is False and api.post("/api/ai/explain", json=body, headers=laws).json()["status"] == "off"
    seen = []
    good = [{"text": "A landlord may ask for eviction when the tenancy has ended.", "sources": [1]}, {"text": "The law lists the reasons for eviction.", "sources": [1]}]
    reply(monkeypatch, good + [{"text": "You must leave within 77 days of the notice.", "sources": [1]}], seen)
    out = api.post("/api/ai/explain", json=body, headers=laws).json()
    assert out["status"] == "ok" and len(out["sentences"]) == 2
    sent = json.dumps(seen[0])
    assert "03001234567" not in sent and "Rented Premises" in sent
    reply(monkeypatch, [{"text": "You must leave within 77 days of the notice.", "sources": [1]}])
    assert api.post("/api/ai/explain", json=body, headers=laws).json() == {"status": "withheld", "sentences": [], "model": None}
    reply(monkeypatch, good, status=429)
    assert api.post("/api/ai/explain", json=body, headers=laws).json()["status"] == "withheld"
    reply(monkeypatch, good)
    monkeypatch.setattr(settings, "llm_daily_user", 3)
    assert api.post("/api/ai/explain", json=body, headers=laws).json()["status"] == "limit"
    assert api.post("/api/ai/explain", json={**body, "sections": [{**sec[0], "sectionNo": "999"}]}, headers=laws).status_code == 404


def test_text_read_from_a_scan(api, laws):  # noqa: F811
    did = api.post("/api/documents", files={"file": ("scan.pdf", pdf(""), "application/pdf")}, data={"purpose": "ai_analysis"}, headers=laws).json()["id"]
    words = "RENT AGREEMENT in Lahore. The tenant shall pay the rent to the landlord every month. The landlord may evict the tenant if rent is not paid. The tenancy is for two years from today."
    r = api.post("/api/ai/match-document", json={"documentId": did, "ocrText": words}, headers=laws).json()
    assert r["status"] == "found" and api.get("/api/ai/analyses", headers=laws).json()["items"][0]["extractionMethod"] == "ocr"


def test_limits_are_shared_and_hide_the_address(api, db, monkeypatch):
    assert [take(db, "login:203.0.113.9", 2, 600) for _ in range(3)] == [True, True, False]
    assert take(db, "login:203.0.113.10", 2, 600)
    assert "203.0.113" not in str(list(db.rate_limits.find()))
    monkeypatch.setattr(settings, "app_env", "development")
    codes = [api.post("/api/auth/password/forgot", json={"identifier": "nobody@example.com"}).status_code for _ in range(11)]
    assert codes[9] != 429 and codes[10] == 429
