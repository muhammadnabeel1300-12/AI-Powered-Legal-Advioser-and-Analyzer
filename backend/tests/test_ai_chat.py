"""AI Legal Chat: citizens and approved lawyers, each only their own conversations, kept after logout."""
import pytest
from conftest import login
from test_audit_fixes import boss, citizen, lawyer  # noqa: F401  (boss is a fixture)

S = "/api/ai/sessions"


def talk(api, h, text):
    s = api.post(S, json={"mode": "chat"}, headers=h)
    assert s.status_code == 201, s.text
    sid = s.json()["id"]
    assert api.post(f"{S}/{sid}/messages", json={"role": "user", "content": text}, headers=h).status_code == 201
    return sid, api.post(f"{S}/{sid}/messages", json={"role": "assistant", "content": "Answer to " + text}, headers=h).json()["id"]


@pytest.fixture(scope="module")
def people(api, db, boss):  # noqa: F811
    c1, c2 = citizen(api)[0], citizen(api)[0]
    l1, l2 = lawyer(api, db, boss)[0], lawyer(api, db, boss)[0]
    who = {"c1": c1, "c2": c2, "l1": l1, "l2": l2}
    return who, {k: talk(api, h, f"Question of {k}") for k, h in who.items()}


@pytest.mark.parametrize("me", ["c1", "c2", "l1", "l2"])
def test_only_own_conversations(api, db, people, me):
    who, chats = people
    mine = api.get(S, headers=who[me]).json()
    assert [x["id"] for x in mine["items"]] == [chats[me][0]] and mine["items"][0]["title"] == f"Question of {me}"
    assert mine["items"][0]["userRole"] == ("citizen" if me[0] == "c" else "lawyer")
    full = api.get(f"{S}/{chats[me][0]}", headers=who[me]).json()
    assert [m["role"] for m in full["messages"]] == ["user", "assistant"] and all(m["createdAt"] for m in full["messages"])
    for other in set(who) - {me}:
        sid, mid = chats[other]
        assert api.get(f"{S}/{sid}", headers=who[me]).status_code == 404
        assert api.patch(f"{S}/{sid}", json={"title": "taken"}, headers=who[me]).status_code == 404
        assert api.post(f"{S}/{sid}/messages", json={"role": "user", "content": "x"}, headers=who[me]).status_code == 404
        assert api.delete(f"{S}/{sid}", headers=who[me]).status_code == 404
        assert api.post(f"/api/ai/messages/{mid}/feedback", json={"helpful": True}, headers=who[me]).status_code == 404


def test_kept_after_logout(api, db, boss):  # noqa: F811
    for make in (lambda: lawyer(api, db, boss)[::2], lambda: citizen(api)):      # one after the other: the test client keeps one login cookie
        h, email = make()
        sid, _ = talk(api, h, "Notice before eviction")
        api.post("/api/auth/logout", headers=h)
        again = login(api, email)
        assert [m["content"] for m in api.get(f"{S}/{sid}", headers=again).json()["messages"]] == ["Notice before eviction", "Answer to Notice before eviction"]


def test_who_may_ask(api, db, boss):  # noqa: F811
    q = {"question": "landlord wants to evict me"}
    waiting = lawyer(api, db)[0]
    for h, code in ((lawyer(api, db, boss)[0], 200), (waiting, 403), (boss, 403), ({}, 401)):
        assert api.post("/api/ai/ask", json=q, headers=h).status_code == code
        assert api.get(S, headers=h).status_code == code


def test_citizen_conversations_without_a_role_stay(api, db, people):
    who, chats = people
    from bson import ObjectId
    db.ai_sessions.update_one({"_id": ObjectId(chats["c1"][0])}, {"$unset": {"userRole": ""}})       # made before lawyers had a chat
    assert api.get(f"{S}/{chats['c1'][0]}", headers=who["c1"]).status_code == 200
