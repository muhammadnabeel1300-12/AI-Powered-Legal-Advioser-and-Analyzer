"""Request, acceptance and private chat between a citizen and a lawyer: who may do what, unread and read marks, no duplicates."""
from concurrent.futures import ThreadPoolExecutor

import pytest
from bson import ObjectId
from conftest import login
from test_audit_fixes import boss, citizen, lawyer  # noqa: F401  (boss is a fixture)

C = "/api/conversations"
BODY = {"problem": "My landlord wants me out in a week.", "preferredMode": "online", "preferredTime": "Morning"}


def ask(api, h, lid, **extra):
    return api.post(C, json={**BODY, "lawyerId": lid, **extra}, headers=h)


def write(api, h, cid, text="hello"):
    return api.post(f"{C}/{cid}/messages", json={"body": text}, headers=h)


def row(api, h, cid):
    return next(x for x in api.get(C, headers=h).json()["items"] if x["id"] == cid)


@pytest.fixture(scope="module")
def two(api, db, boss):  # noqa: F811
    c, l = citizen(api), lawyer(api, db, boss)      # noqa: E741
    return c[0], l[0], l[1], c[1], l[2]


def test_request_to_chat(api, db, two):
    c, law, lid, c_mail, l_mail = two
    cid = ask(api, c, lid).json()["id"]
    for h in (c, law):
        assert row(api, h, cid)["status"] == "pending" and write(api, h, cid).status_code == 409           # locked for both
    note = api.get("/api/notifications", headers=law).json()["items"][0]
    assert note["title"] == "New consultation request" and note["link"] == f"/lawyer/messages?c={cid}"
    assert api.post(f"{C}/{cid}/accept", headers=c).status_code == 403                                      # only the lawyer decides
    assert api.post(f"{C}/{cid}/decline", json={}, headers=c).status_code == 403
    assert api.post(f"{C}/{cid}/accept", headers=law).json()["status"] == "accepted"
    assert api.post(f"{C}/{cid}/accept", headers=law).status_code == 409 and api.post(f"{C}/{cid}/decline", json={}, headers=law).status_code == 409
    assert write(api, c, cid, "Salam").status_code == 201 and write(api, law, cid, "Walaikum salam").status_code == 201
    for mail in (c_mail, l_mail):                                                                            # kept after a new login
        full = api.get(f"{C}/{cid}", headers=login(api, mail)).json()
        assert [m["body"] for m in full["messages"]][1:] == ["Salam", "Walaikum salam"] and all(m["createdAt"] for m in full["messages"])
    assert db.conversations.find_one({"_id": ObjectId(cid)})["participants"] == [db.users.find_one({"email": m})["_id"] for m in (c_mail, l_mail)]


def test_unread_and_read(api, two):
    c, law = two[:2]
    cid = api.get(C, headers=c).json()["items"][0]["id"]
    api.post(f"{C}/{cid}/read", headers=c), api.post(f"{C}/{cid}/read", headers=law)
    write(api, c, cid, "one"), write(api, c, cid, "two")
    for _ in range(2):                                  # lists and the background refresh do not count as reading
        assert row(api, law, cid)["unread"] == 2 and api.get(f"{C}/{cid}", headers=law).json()["unread"] == 2
    mine = api.get(f"{C}/{cid}", headers=c).json()
    assert mine["unread"] == 0 and mine["seenAt"] < mine["messages"][-1]["createdAt"]
    waiting = lambda: [n for n in api.get("/api/notifications", headers=law).json()["items"] if n["link"].endswith(cid) and not n["readAt"]]      # noqa: E731
    assert waiting()
    assert api.post(f"{C}/{cid}/read", headers=law).json() == {"read": 2} and not waiting()
    mine = api.get(f"{C}/{cid}", headers=c).json()
    assert row(api, law, cid)["unread"] == 0 and mine["seenAt"] == mine["messages"][-1]["createdAt"]


def test_strangers_are_refused(api, db, boss, two):  # noqa: F811
    cid = api.get(C, headers=two[0]).json()["items"][0]["id"]
    for h, code in ((citizen(api)[0], 404), (lawyer(api, db, boss)[0], 404), (boss, 404), ({}, 401)):
        assert api.get(f"{C}/{cid}", headers=h).status_code == code
        assert write(api, h, cid).status_code == code and api.post(f"{C}/{cid}/read", headers=h).status_code == code
        assert api.post(f"{C}/{cid}/accept", headers=h).status_code in (401, 403, 404)
        if h:
            assert cid not in [x["id"] for x in api.get(C, headers=h).json()["items"]]


def test_rejected_never_opens(api, db, boss):  # noqa: F811
    c, (law, lid, _) = citizen(api)[0], lawyer(api, db, boss)
    cid = ask(api, c, lid).json()["id"]
    assert api.post(f"{C}/{cid}/decline", json={"reason": "Too far away"}, headers=law).status_code == 200
    assert api.post(f"{C}/{cid}/accept", headers=law).status_code == 409
    assert write(api, c, cid).status_code == 409 and write(api, law, cid).status_code == 409
    assert (row(api, c, cid)["status"], row(api, c, cid)["declineReason"]) == ("declined", "Too far away")
    assert ask(api, c, lid).status_code == 201          # a new request may be sent after a refusal


def test_no_duplicates(api, db, boss):  # noqa: F811
    c, (law, lid, _), other = citizen(api)[0], lawyer(api, db, boss), lawyer(api, db, boss)
    with ThreadPoolExecutor(5) as pool:                 # five clicks at the same moment
        codes = sorted(r.status_code for r in pool.map(lambda _: ask(api, c, lid), range(5)))
    assert codes == [201, 409, 409, 409, 409]
    cid = api.get(C, headers=c).json()["items"][0]["id"]
    api.post(f"{C}/{cid}/accept", headers=law)
    assert ask(api, c, lid).status_code == 409          # the open chat is used
    assert ask(api, c, other[1]).status_code == 201 and api.get(C, headers=c).json()["total"] == 2          # one per lawyer


def test_citizen_details_need_consent(api, db, boss):  # noqa: F811
    (c, mail), (law, lid, _) = citizen(api), lawyer(api, db, boss)
    cid = ask(api, c, lid, sharedItems=["case_summary", "contact_details"]).json()["id"]
    assert set(row(api, law, cid)["citizen"]) == {"memberSince"}
    api.post(f"{C}/{cid}/accept", headers=law)
    assert row(api, law, cid)["citizen"]["email"] == mail
    api.post(f"{C}/{cid}/consent/revoke", headers=c)
    assert set(row(api, law, cid)["citizen"]) == {"memberSince"}


def test_long_chat_shows_the_newest(api, db, two):
    c = two[0]
    conv = db.conversations.find_one({"_id": ObjectId(api.get(C, headers=c).json()["items"][0]["id"])})
    t = conv["createdAt"]
    db.messages.insert_many([{"conversationId": conv["_id"], "senderId": conv["citizenId"], "body": f"old {i}", "attachments": [], "readAt": t, "createdAt": t} for i in range(510)])
    write(api, c, conv["_id"], "the newest")
    got = api.get(f"{C}/{conv['_id']}", headers=c).json()["messages"]
    assert len(got) == 500 and got[-1]["body"] == "the newest"
