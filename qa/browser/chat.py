"""AI Legal Chat in the citizen and the lawyer portal: send, answer, history, continue, delete, isolation, logout and three screen sizes."""
import time

from common import PW, SITE, suite

T = int(time.time())


def api(g, method, path, token=None, data=None):
    return g.request.fetch(SITE + "/api" + path, method=method, data=data, headers={"Authorization": f"Bearer {token}"} if token else {})


def token(g, email, admin=False):
    return api(g, "POST", "/auth/admin/login" if admin else "/auth/login", data={"identifier": email, "password": PW}).json()["accessToken"]


def new_lawyer(run, n, approve=True):
    k = run.page()                                   # its own cookies, only for these requests
    email = f"qa.chat.law{n}.{T}@example.com"
    r = api(k, "POST", "/auth/register/lawyer", data={"fullName": f"Adv. QA Chat{n}", "email": email, "phone": f"03{n}{T % 10**7:07d}", "password": PW, "acceptTerms": True,
                                                      "barCouncil": "Punjab Bar Council", "enrolmentNo": f"QC-{n}-{T}", "practiceAreas": ["property"], "experienceYears": 5, "city": "Lahore", "consultationFee": 2500})
    assert r.status == 201, r.text()
    api(k, "POST", "/auth/verify", data={"identifier": email, "code": r.json()["verification"]["devCode"]})
    lid = api(k, "GET", "/lawyers/me", token(k, email)).json()["id"]
    if approve:
        r = api(k, "POST", f"/admin/lawyers/{lid}/decision", token(k, "qa.super.1@example.com", True), {"decision": "approved"})
        assert r.status == 200, r.text()
    k.context.close()
    return email


def ask(g, text, answers):
    g.get_by_label("Message", exact=True).fill(text)
    g.get_by_role("button", name="Send", exact=True).click()
    g.locator(".ai-chat-reply").nth(answers - 1).wait_for(timeout=25000)


def portal(run, g, who, first, email):
    """Everything a person does on the page. Returns the address of the first conversation."""
    c = lambda what, good, info="": run.check(f"{who}: {what}", good, info)      # noqa: E731
    g.locator(".sb-nav").get_by_role("link", name="AI Legal Chat").click()
    g.wait_for_url(f"**/{'user' if who == 'citizen' else 'lawyer'}/chat")
    g.get_by_text("No saved conversations yet").first.wait_for()
    c("the sidebar opens an empty page", g.get_by_role("button", name="Send", exact=True).is_disabled())
    run.shot(g, f"{who}_empty")
    g.get_by_label("Message", exact=True).fill(first)
    g.get_by_label("Message", exact=True).press("Enter")
    g.locator(".typing").wait_for()
    c("loading sign while it searches", True)
    g.get_by_role("button", name="Punjab", exact=True).click()                   # it asks for the province once
    g.locator(".law-quote").first.wait_for(timeout=25000)
    c("question in a bubble, answer quotes a section", g.locator(".msg-u").first.inner_text() == first and g.locator(".sec-no").count() > 0)
    c("every message has its time", g.locator(".ai-chat time").count() == 4, g.locator(".ai-chat time").count())
    c("no lawyers and no mode switch on this page", g.locator(".rec-card, .mode-seg").count() == 0)
    row = g.locator(".chat-hist .hist-row", has_text=first[:30])
    row.wait_for()
    c("it is in the history", "2 messages" in row.inner_text(), row.inner_text())
    run.shot(g, f"{who}_answer")
    g.get_by_role("button", name="Read section").or_(g.locator(".res-card button").first).first.click()
    g.locator(".law-text p").first.wait_for()
    c("the full section opens", True)
    g.keyboard.press("Escape")
    address = g.url
    g.locator(".chat-hist").get_by_role("button", name="New Chat").click()
    g.wait_for_url("**/chat")
    c("New Chat is empty", g.locator(".msg-u").count() == 0)
    ask(g, "What is the weather today?", 1)
    c("a question outside the law is refused", "only cover property and family law" in g.locator(".ai-chat-reply").inner_text())
    c("two conversations in the history", g.locator(".chat-hist .hist-row").count() == 2)
    g.go_back()
    g.goto(address)
    g.locator(".law-quote").first.wait_for()
    c("reload shows the whole conversation", g.locator(".msg-u").count() == 2)
    ask(g, "How much notice must be given to a tenant?", 3)
    c("an old conversation continues without asking the place again", g.locator(".law-quote").count() > 0 and g.locator(".msg-u").count() == 3)
    # rename, search, delete
    other = g.locator(".chat-hist .hist-row", has_text="weather today")
    other.hover()
    other.locator(".hist-more").click()
    g.get_by_role("menuitem", name="Rename").click()
    g.get_by_label("Conversation name").fill("Not a legal question")
    g.get_by_label("Conversation name").press("Enter")
    g.locator(".chat-hist").get_by_label("Search previous conversations").fill("not a legal")
    c("rename and search", g.locator(".chat-hist .hist-row").count() == 1)
    g.locator(".chat-hist .hist-row").hover()
    g.locator(".chat-hist .hist-more").click()
    g.get_by_role("menuitem", name="Delete").click()
    g.get_by_role("dialog").get_by_role("button", name="Delete").click()
    g.get_by_text("Conversation deleted").first.wait_for()
    g.locator(".chat-hist").get_by_label("Search previous conversations").fill("")
    g.wait_for_timeout(600)
    c("deleted conversation is gone", g.locator(".chat-hist .hist-row").count() == 1)
    # a failed search keeps the question and can be repeated
    g.route("**/api/ai/ask", lambda r: r.abort())
    g.get_by_label("Message", exact=True).fill("Can rent be increased every year?")
    g.get_by_role("button", name="Send", exact=True).click()
    g.get_by_role("button", name="Try again").wait_for()
    g.unroute("**/api/ai/ask")
    g.get_by_role("button", name="Try again").click()
    g.locator(".ai-chat-reply").nth(3).wait_for(timeout=25000)
    c("after a lost connection Try again answers", g.locator(".msg-u").count() == 4)
    # logout and login again
    g.locator(".tb-user").click()
    g.get_by_role("button", name="Log out").click()
    g.get_by_role("dialog").get_by_role("button", name="Log out").click()
    g.wait_for_url("**/login")
    run.login(g, SITE, email)
    g.wait_for_url("**/dashboard")
    g.goto(SITE + ("/user" if who == "citizen" else "/lawyer") + "/chat")
    g.locator(".chat-hist .hist-row").first.click()
    g.locator(".law-quote").first.wait_for()
    c("history is still there after logout and login", g.locator(".msg-u").count() == 4)
    for name, w, h in (("phone", 375, 812), ("tablet", 820, 1180), ("laptop", 1100, 800)):
        g.set_viewport_size({"width": w, "height": h})
        g.wait_for_timeout(500)
        wide = g.evaluate("document.documentElement.scrollWidth")
        send = g.get_by_role("button", name="Send", exact=True).bounding_box()
        c(f"fits a {name}", wide <= w + 1 and send["x"] + send["width"] <= w, (wide, send))
        run.shot(g, f"{who}_{name}")
        if name == "phone":
            g.get_by_role("button", name="Open chat history").click()
            g.get_by_role("dialog").locator(".hist-row").first.wait_for()
            g.wait_for_timeout(400)
            c("history opens on a phone", True)
            run.shot(g, f"{who}_phone_history")
            g.keyboard.press("Escape")
    g.set_viewport_size({"width": 1360, "height": 900})
    return address


with suite("chat") as run:
    quiet = ("401", "404", "403", "ERR_FAILED")      # refused addresses and the connection this test cuts
    g = run.page(expect=quiet)
    cit = f"qa.chat.cit.{T}@example.com"
    assert api(g, "POST", "/auth/register/citizen", data={"fullName": "QA Chat", "email": cit, "password": PW, "acceptTerms": True}).status == 201
    run.login(g, SITE, cit)
    g.wait_for_url("**/user/dashboard")
    law, waiting = new_lawyer(run, 11), new_lawyer(run, 22, approve=False)
    lw = run.page(expect=quiet)
    run.login(lw, SITE, law)
    lw.wait_for_url("**/lawyer/dashboard")
    a = portal(run, g, "citizen", "My landlord wants me to leave the shop", cit)
    b = portal(run, lw, "lawyer", "Grounds for eviction of a tenant", law)

    # strict separation
    for page, who, foreign, home in ((g, "citizen", b, "user"), (lw, "lawyer", a, "lawyer")):
        cid = foreign.split("c=")[1]
        page.goto(f"{SITE}/{home}/chat?c={cid}")
        page.get_by_text("This conversation is not in your account").wait_for()
        run.check(f"{who}: cannot open the other portal's conversation", page.locator(".msg-u").count() == 0)
        page.goto(foreign)
        page.wait_for_url(f"**/{home}/dashboard")
        run.check(f"{who}: the other portal's address leads back home", True)
    # the same saved conversation in Ask AI Assistant, which still has both modes
    g.goto(SITE + "/user/advisor")
    g.get_by_role("button", name="History").click()
    g.get_by_role("dialog").locator(".hist-open").first.click()
    g.locator(".law-quote").first.wait_for()
    run.check("citizen: Ask AI Assistant opens it too and keeps both modes", g.get_by_role("radio").count() == 2 and g.locator(".msg-u").count() == 4)
    w = run.page(expect=quiet)
    run.login(w, SITE, waiting)
    w.wait_for_url("**/lawyer/dashboard")
    w.goto(SITE + "/lawyer/chat")
    w.get_by_text("Your licence is being checked").wait_for()
    run.check("lawyer who is not approved yet cannot use the chat", True)
