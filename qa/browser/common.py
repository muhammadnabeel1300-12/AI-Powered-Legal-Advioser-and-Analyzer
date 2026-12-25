"""Shared by the browser tests: a page that records errors, and results that run.py collects."""
import json
import os
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import sync_playwright

SITE, ADMIN = os.environ.get("QA_SITE", "http://localhost:5291"), os.environ.get("QA_ADMIN_SITE", "http://localhost:5292")
PW = "Qa@test2026"                                  # only for accounts in the throwaway database
OUT = Path(os.environ.get("QA_OUT", Path(__file__).parents[1] / "results"))
TMP = Path(tempfile.gettempdir()) / "insaaf-qa"
OUT.mkdir(parents=True, exist_ok=True)
TMP.mkdir(exist_ok=True)


class Run:
    def __init__(self, name, browser):
        self.name, self.browser, self.rows, self.errors = name, browser, [], []

    def check(self, what, good, info=""):
        self.rows.append({"suite": self.name, "test": what, "result": "Passed" if good else "Failed", "info": "" if good else str(info)[:300]})
        print("PASS" if good else "FAIL", what, "" if good else info)

    def page(self, width=1360, expect=("401", "status of 400")):
        """expect: parts of error messages the test causes on purpose, such as a refused login."""
        g = self.browser.new_context(viewport={"width": width, "height": 900}).new_page()
        g.set_default_timeout(12000)
        g.on("pageerror", lambda e: self.errors.append(str(e)[:300]))
        g.on("console", lambda m: self.errors.append(m.text[:300]) if m.type == "error" and not any(x in m.text for x in expect) else None)
        return g

    def shot(self, g, name, **kw):
        g.screenshot(path=str(OUT / f"{self.name}_{name}.png"), **kw)

    def login(self, g, site, email, pw=PW, admin=False):
        g.goto(site + ("/admin/login" if admin else "/login"))
        g.fill("[name=email]", email)
        g.fill("[name=password]", pw)
        g.click("button[type=submit]")

    def citizen(self, tag, name, expect=("401", "415")):
        """A new fictional citizen, logged in on the dashboard."""
        import time
        g, email = self.page(expect=expect), f"qa.{tag}.{int(time.time())}@example.com"
        r = g.request.post(SITE + "/api/auth/register/citizen", data={"fullName": name, "email": email, "password": PW, "acceptTerms": True})
        assert r.status == 201, r.text()
        self.login(g, SITE, email)
        g.wait_for_url("**/user/dashboard")
        return g


@contextmanager
def suite(name):
    with sync_playwright() as p:
        b = p.chromium.launch(channel=os.environ.get("QA_BROWSER", "chrome") or None)
        run = Run(name, b)
        try:
            yield run
            run.check("no error in the browser console", not run.errors, run.errors)
        except Exception as e:
            run.check("test ran to its end", False, f"{type(e).__name__}: {e}")
            for i, c in enumerate(b.contexts):
                for g in c.pages:
                    run.shot(g, f"stopped_{i}")
        finally:
            (OUT / f"{name}.json").write_text(json.dumps(run.rows, indent=1), encoding="utf-8")
            b.close()
    sys.exit(any(r["result"] == "Failed" for r in run.rows))
