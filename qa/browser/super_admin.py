"""Super Admin: protected pages, starting password, two-factor login. Needs the account that run.py makes with scripts.seed_super_admin."""
import base64
import hashlib
import hmac
import struct
import time

from common import ADMIN as B
from common import suite

BOSS, START, OWN = "seed.boss@example.com", "Start@123456", "Mine@2027boss"


def totp(k, off=0):
    h = hmac.new(base64.b32decode(k), struct.pack(">Q", int(time.time()) // 30 + off), hashlib.sha1).digest()
    o = h[-1] & 15
    return f"{(struct.unpack('>I', h[o:o + 4])[0] & 0x7FFFFFFF) % 10 ** 6:06d}"


with suite("super_admin") as run:
    g = run.page()
    g.goto(B + "/admin/admins"); g.wait_for_url("**/admin/login"); run.check("a protected page sends to the login", True); g = run.page()
    run.login(g, B, BOSS, START, True); g.wait_for_url("**/admin/dashboard"); g.get_by_text("You are using a starting password").wait_for(); run.check("login opens the dashboard and warns about the starting password", True)
    g.get_by_role("link", name="Choose your own password now").click()
    g.get_by_label("Current password").fill(START); g.get_by_label("New password", exact=False).first.fill(OWN); g.get_by_label("Confirm new password").fill(OWN); g.get_by_role("button", name="Update password").click()
    g.get_by_text("Password updated").wait_for(); g.wait_for_timeout(400); run.check("password changed, warning gone", g.get_by_text("You are using a starting password").count() == 0)
    g.get_by_role("button", name="Turn on").click(); g.get_by_label("Your password").fill(OWN); g.get_by_role("button", name="Continue").click()
    k = g.locator("code.key").inner_text(); g.locator('img[alt^="QR code"]').wait_for(); g.get_by_label("Code from the app").fill(totp(k)); g.get_by_role("button", name="Confirm").click()
    rc = g.locator(".recovery-codes code").first; rc.wait_for(); rc = rc.inner_text(); g.get_by_role("button", name="I saved them").click(); g.get_by_text("Two-factor login is on").wait_for(); run.check("two-factor login turned on", True)
    h = run.page(); run.login(h, B, BOSS, OWN, True); h.get_by_text("Enter your code").wait_for(); h.fill("[name=code]", "000000"); h.click("button[type=submit]"); h.get_by_text("not correct").wait_for(); run.check("a wrong code is refused", True)
    h.fill("[name=code]", totp(k, 1)); h.click("button[type=submit]"); h.wait_for_url("**/admin/dashboard"); run.check("login with a code from the app", True)
    i = run.page(); run.login(i, B, BOSS, OWN, True); i.get_by_text("Enter your code").wait_for(); i.fill("[name=code]", rc); i.click("button[type=submit]"); i.wait_for_url("**/admin/dashboard"); run.check("login with a recovery code", True)
    j = run.page(); run.login(j, B, BOSS, OWN, True); j.get_by_text("Enter your code").wait_for(); j.fill("[name=code]", rc); j.click("button[type=submit]"); j.get_by_text("not correct").wait_for(); run.check("a recovery code works once", True)
    j = run.page(); run.login(j, B, BOSS, START, True); j.get_by_text("not correct").wait_for(); run.check("the starting password is refused afterwards", True)
