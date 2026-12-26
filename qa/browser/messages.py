"""Private messages: request from the lawyer's profile, accept or reject under Messages, chat, unread and read marks, separation, logout, screen sizes."""
import time

from common import PW, SITE, suite

T = int(time.time())
quiet = ("401", "403", "404", "409")                 # refusals this test asks for


def api(g, method, path, token=None, data=None):
    return g.request.fetch(SITE + "/api" + path, method=method, data=data, headers={"Authorization": f"Bearer {token}"} if token else {})


def token(run, email, admin=False):
    k = run.page()                                   # its own cookies, so no open page loses its login
    t = api(k, "POST", "/auth/admin/login" if admin else "/auth/login", data={"identifier": email, "password": PW}).json()["accessToken"]
    k.context.close()
    return t


def person(run, n, name, law=False):
    """A new fictional account, logged in on its dashboard; lawyers are approved first."""
    g, email = run.page(expect=quiet), f"qa.msg{n}.{T}@example.com"
    base = {"fullName": name, "email": email, "password": PW, "acceptTerms": True}
    if law:
        r = api(g, "POST", "/auth/register/lawyer", data={**base, "phone": f"03{n}{T % 10**7:07d}", "barCouncil": "Punjab Bar Council", "enrolmentNo": f"QM-{n}-{T}",
                                                          "practiceAreas": ["property"], "experienceYears": 5, "city": "Lahore", "consultationFee": 2500})
        assert r.status == 201, r.text()
        api(g, "POST", "/auth/verify", data={"identifier": email, "code": r.json()["verification"]["devCode"]})
        lid = api(g, "GET", "/lawyers/me", token(run, email)).json()["id"]
        assert api(g, "POST", f"/admin/lawyers/{lid}/decision", token(run, "qa.super.1@example.com", True), {"decision": "approved"}).status == 200
    else:
        assert api(g, "POST", "/auth/register/citizen", data=base).status == 201
    run.login(g, SITE, email)
    g.wait_for_url("**/dashboard")
    return g, email


def request(g, lawyer, text):
    """The citizen opens the lawyer's profile and sends a request."""
    g.goto(SITE + "/user/lawyers")
    g.get_by_role("link", name=lawyer).click()
    g.get_by_role("button", name="Request consultation").click()
    d = g.get_by_role("dialog")
    d.locator("textarea").fill(text)
    d.get_by_role("button", name="Continue").click()
    d.get_by_role("button", name="Agree & send request").click()
    g.get_by_role("button", name="Request pending").first.wait_for()


def menu(g):
    g.locator(".sb-nav").get_by_role("link", name="Messages").click()
    g.locator(".chat2-list").wait_for()


def say(g, text):
    g.locator(".chat2-write input[aria-label]").last.fill(text)
    g.get_by_role("button", name="Send", exact=True).click()
    g.locator(".bubble.me", has_text=text).wait_for()


with suite("messages") as run:
    c = run.check
    cit, cit_mail = person(run, 31, "Hina Tariq")
    law, law_mail = person(run, 32, "Adv. Qasim Test", law=True)
    law2, _ = person(run, 33, "Adv. Rabia Test", law=True)
    c("no extra AI chat page in the sidebars", all(g.locator(".sb-nav").get_by_text("AI Legal Chat").count() == 0 for g in (cit, law)))
    c("Messages is in both sidebars", all(g.locator(".sb-nav").get_by_role("link", name="Messages").count() == 1 for g in (cit, law)))
    # 1 and 2: request and receipt
    request(cit, "Adv. Qasim Test", "My landlord wants me to leave my shop within one week.")
    c("1 citizen sends a request from the lawyer's profile", True)
    c("11 a second request is not possible while one is open", cit.get_by_role("button", name="Request pending").first.is_disabled())
    law.locator(".sb-nav .sb-badge").wait_for(timeout=15000)
    c("2 the lawyer's menu shows a waiting request without a reload", law.locator(".sb-nav .sb-badge").inner_text().startswith("1"))
    menu(law)
    law.locator(".chat2-row").first.click()
    law.get_by_role("button", name="Accept", exact=True).wait_for()
    body = law.locator(".chat2-main").inner_text()
    c("2 the lawyer sees name, profile and request details", all(x in body for x in ("Hina Tariq", "Member since", "leave my shop", "Morning")), body)
    run.shot(law, "lawyer_pending")
    # 3: locked for both
    menu(cit)
    cit.get_by_text("Chat opens after").wait_for()
    c("3 locked for both before acceptance", all(g.locator(".chat2-write").count() == 0 and g.locator(".chat2-row [aria-label='Chat is locked']").count() == 1 for g in (cit, law)))
    c("12 both pages say Pending", all(g.locator(".chat2-head .badge").inner_text() == "Pending" for g in (cit, law)))
    run.shot(cit, "citizen_pending")
    # 4 and 5: accept, both unlock without a reload
    law.get_by_role("button", name="Accept", exact=True).click()
    law.locator(".chat2-write").wait_for()
    c("4 one click on Accept opens the chat for the lawyer", True)
    cit.locator(".chat2-write").wait_for(timeout=12000)
    c("5 it unlocks for the citizen without a reload", cit.locator(".chat2-row [aria-label='Chat is open']").count() == 1)
    c("12 both pages say Accepted", all(g.locator(".chat2-head .badge").inner_text() == "Accepted" for g in (cit, law)))
    # 6 and 7: messages both ways
    say(cit, "Salam, when can we talk?")
    law.locator(".bubble:not(.me)", has_text="when can we talk").wait_for(timeout=12000)
    c("6 the citizen's message arrives without a reload", True)
    cit.locator(".bubble.me [aria-label='Read']").last.wait_for(timeout=12000)
    c("read mark after the lawyer has it open", True)
    say(law, "Tomorrow at 11 in the morning.")
    cit.locator(".bubble:not(.me)", has_text="Tomorrow at 11").wait_for(timeout=12000)
    c("7 the lawyer replies and the citizen receives it", True)
    c("every message has its time", cit.locator(".bubble time").count() == cit.locator(".bubble").count() == 3, cit.locator(".bubble").count())
    # unread count while the other one is on another page
    law.goto(SITE + "/lawyer/dashboard")
    say(cit, "First question")
    say(cit, "Second question")
    law.locator(".sb-nav .sb-badge", has_text="2").wait_for(timeout=15000)
    cit.wait_for_timeout(3500)
    c("unread: 2 in the menu, and the citizen sees them as not read", cit.locator(".bubble.me [aria-label='Sent, not read yet']").count() == 2)
    law.reload()
    law.get_by_role("button", name="Notifications,").click()
    law.locator(".notif", has_text="New message from Hina Tariq").first.click()
    law.locator(".bubble", has_text="Second question").wait_for()
    law.locator(".sb-nav .sb-badge").wait_for(state="detached", timeout=8000)
    c("the notification opens the chat and the count disappears", True)
    run.shot(law, "lawyer_chat")
    # 9: the second lawyer rejects
    request(cit, "Adv. Rabia Test", "I need help with the transfer of a plot in Lahore.")
    menu(law2)
    law2.get_by_role("button", name="Reject").click()
    law2.get_by_role("dialog").locator("textarea").fill("I do not take land transfers.")
    law2.get_by_role("dialog").get_by_role("button", name="Reject").click()
    law2.get_by_text("The chat stays locked.").last.wait_for()
    menu(cit)
    r = cit.locator(".chat2-row", has_text="Rabia")
    r.get_by_text("Rejected").wait_for(timeout=12000)
    r.click()
    cit.get_by_text("I do not take land transfers.").wait_for()
    c("9 a rejected request stays locked for both, with the reason", all(g.locator(".chat2-write").count() == 0 for g in (cit, law2)))
    c("12 Accepted and Rejected are told apart in one list", cit.locator(".hist-group").all_inner_texts() == ["CHATS (1)", "REJECTED AND CLOSED (1)"], cit.locator(".hist-group").all_inner_texts())
    run.shot(cit, "citizen_rejected")
    # 10: a stranger with the address
    tk = token(run, cit_mail)
    ids = {x["status"]: x["id"] for x in api(cit, "GET", "/conversations", tk).json()["items"]}
    law2.goto(f"{SITE}/lawyer/messages?c={ids['accepted']}")
    law2.locator(".chat2-list").wait_for()
    c("10 another lawyer with the address sees nothing of the chat", "Qasim" not in law2.content() and "First question" not in law2.content() and "leave my shop" not in law2.content())
    # 8: logout and login
    cit.locator(".tb-user").click()
    cit.get_by_role("button", name="Log out").click()
    cit.get_by_role("dialog").get_by_role("button", name="Log out").click()
    cit.wait_for_url("**/login")
    run.login(cit, SITE, cit_mail)
    cit.wait_for_url("**/dashboard")
    menu(cit)
    cit.locator(".bubble", has_text="Second question").wait_for()
    c("8 the whole conversation is there after logout and login", cit.locator(".bubble").count() == 5, cit.locator(".bubble").count())
    run.shot(cit, "citizen_chat")
    for g, who in ((cit, "citizen"), (law, "lawyer")):
        for name, w, h in (("phone", 375, 812), ("tablet", 820, 1180), ("laptop", 1100, 800)):
            g.set_viewport_size({"width": w, "height": h})
            g.goto(f"{SITE}/{'user' if who == 'citizen' else 'lawyer'}/messages")
            g.locator(".chat2-row").first.wait_for()
            if w < 821:
                shown = g.locator(".chat2-main").is_visible()
                run.shot(g, f"{who}_{name}_list")
                g.locator(".chat2-row", has_text="Qasim" if who == "citizen" else "Hina").click()
                g.locator(".chat2-write").wait_for()
                g.wait_for_timeout(400)
                run.shot(g, f"{who}_{name}")
                box = g.get_by_role("button", name="Send", exact=True).bounding_box()
                c(f"{who}, {name}: the field to write is on the screen", box["y"] + box["height"] <= h, box)
                wide = g.evaluate("document.documentElement.scrollWidth")
                g.get_by_role("button", name="Back to all conversations").click()
                g.locator(".chat2-row").first.wait_for()
                c(f"{who}, {name}: list, chat and back, no sideways scroll", not shown and wide <= w + 1, wide)
            else:
                g.locator(".chat2-write").wait_for()
                g.wait_for_timeout(400)
                box = g.get_by_role("button", name="Send", exact=True).bounding_box()
                c(f"{who}, {name}: the field to write is on the screen", box["y"] + box["height"] <= h, box)
                run.shot(g, f"{who}_{name}")
                c(f"{who}, {name}: no sideways scroll", g.evaluate("document.documentElement.scrollWidth") <= w + 1)
