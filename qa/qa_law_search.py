"""Browser test of the law library and the assistant. Usage: python qa/qa_law_search.py <site> <admin email> <admin password> [screenshot folder]
Use it only on a throwaway database that has the laws loaded (scripts/load_laws.py) and none verified."""
import re, sys, time
from playwright.sync_api import sync_playwright, expect
BASE, ADMIN, PW = sys.argv[1:4]; SHOTS = sys.argv[4] if len(sys.argv) > 4 else None
n = str(int(time.time()))[-7:]; done = []; errors = []
def ok(name): done.append(name); print('ok  ', name, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome')
    def page(w=1366, h=900):
        g = b.new_context(viewport={'width': w, 'height': h}).new_page(); g.set_default_timeout(12000)
        g.on('pageerror', lambda e: errors.append(str(e))); g.on('response', lambda r: r.status >= 500 and errors.append(f'{r.status} {r.url}')); return g
    shot = lambda g, name: SHOTS and g.screenshot(path=f'{SHOTS}/{name}.png')
    cit = page(); email = f'qa.law.{n}@example.com'
    r = cit.request.post(f'{BASE}/api/auth/register/citizen', data={'fullName': 'QA Citizen', 'email': email, 'phone': '0345' + n, 'password': PW, 'acceptTerms': True}); assert r.ok, r.text()
    cit.goto(f'{BASE}/login'); cit.fill('input[placeholder="Email or Phone Number"]', email); cit.fill('input[type=password]', PW); cit.click('button[type=submit]'); cit.wait_for_url('**/user**')
    say = lambda t: (cit.fill('textarea[aria-label=Message]', t), cit.keyboard.press('Enter'))
    cit.goto(f'{BASE}/user/advisor'); say('My landlord told me verbally to leave the shop in Lahore'); expect(cit.get_by_text('still being checked by an administrator')).to_be_visible(); ok('no law is quoted before an admin verifies one')
    adm = page(); adm.goto(f'{BASE}/admin/login'); adm.fill('input[placeholder="Email or Phone Number"]', ADMIN); adm.fill('input[type=password]', PW); adm.click('button[type=submit]'); adm.wait_for_url(re.compile('/admin(?!/login)'))
    adm.goto(f'{BASE}/admin/knowledge-base'); adm.get_by_label('Search sources').or_(adm.get_by_placeholder('Search sources')).fill('Rented Premises'); adm.get_by_role('button', name='Read the text').click()
    adm.get_by_label('Search in this law').fill('15'); expect(adm.get_by_role('dialog').get_by_text('A landlord may seek eviction')).to_be_visible(); shot(adm, 'admin-read'); adm.get_by_role('dialog').get_by_role('button', name='Mark verified').click(); expect(adm.get_by_text('is verified and visible')).to_be_visible(); ok('admin reads the text and verifies the law')
    tok = adm.request.post(f'{BASE}/api/auth/admin/login', data={'identifier': ADMIN, 'password': PW}).json()['accessToken']; H = {'Authorization': 'Bearer ' + tok}
    for s in adm.request.get(f'{BASE}/api/admin/kb/sources?limit=100', headers=H).json()['items']:
        if s['status'] != 'verified': assert adm.request.post(f"{BASE}/api/admin/kb/sources/{s['id']}/status", headers=H, data={'status': 'verified'}).ok
    say('My landlord told me verbally to leave the shop in Lahore'); expect(cit.locator('.res-card').first).to_be_visible(); expect(cit.locator('.law-quote', has_text='A landlord may seek eviction')).to_be_visible(); expect(cit.locator('.res-card').first).to_contain_text('Applies in Punjab'); time.sleep(.6); shot(cit, 'answer'); assert cit.locator('.msg-u').last.is_visible(); ok('question gets quoted sections')
    cit.get_by_role('button', name='Read section 15').first.click(); expect(cit.get_by_role('dialog').get_by_text('Verified by an administrator')).to_be_visible(); expect(cit.get_by_role('dialog')).to_contain_text('(b) the tenant has failed to pay'); time.sleep(.5); shot(cit, 'section'); cit.keyboard.press('Escape'); ok('full section opens')
    cit.get_by_role('button', name='Agent steps').click(); expect(cit.get_by_text('Searched the verified laws')).to_be_visible(); ok('real steps are shown')
    cit.get_by_role('button', name='Helpful', exact=True).last.click(); ok('feedback'); time.sleep(1.5)
    cit.get_by_role('button', name='New conversation').first.click(); say('I want khula, my husband beats me'); expect(cit.get_by_text('Where is the property, or where do you live?')).to_be_visible(); cit.get_by_role('button', name='Another province or area').click()
    expect(cit.locator('.res-card').first).to_be_visible(); expect(cit.get_by_text('call the police on')).to_be_visible(); expect(cit.get_by_text('I do not have the provincial laws of your area yet')).to_be_visible(); assert not cit.get_by_text('Applies in Punjab').count(); ok('asks the province, warns about danger and missing provincial laws')
    say('how do I get a UK visa'); expect(cit.get_by_text('I only cover property and family law')).to_be_visible(); ok('other subjects are refused'); time.sleep(2)
    cit.reload(); cit.get_by_role('button', name='History: open previous conversations').click(); cit.get_by_role('dialog').locator('.hist-open').nth(1).click(); expect(cit.locator('.law-quote').first).to_be_visible(); ok('saved conversation opens again with its sections')
    cit.goto(f'{BASE}/user/laws'); cit.get_by_role('button', name=re.compile('Muslim Family Laws')).click(); cit.get_by_label('Search in this law').fill('talaq'); expect(cit.get_by_role('dialog').get_by_text('7. Talaq')).to_be_visible(); time.sleep(.4); shot(cit, 'view-laws'); ok('citizen reads and searches a law')
    m = page(390, 844); m.goto(f'{BASE}/login'); m.fill('input[placeholder="Email or Phone Number"]', email); m.fill('input[type=password]', PW); m.click('button[type=submit]'); m.wait_for_url('**/user**'); m.goto(f'{BASE}/user/advisor'); m.fill('textarea[aria-label=Message]', 'who gets custody of my son after divorce in Lahore'); m.get_by_role('button', name='Send').click(); expect(m.locator('.res-card').first).to_be_visible(); time.sleep(.6); assert m.evaluate('document.documentElement.scrollWidth') <= 391; shot(m, 'phone'); ok('works on a phone without sideways scrolling')
    b.close()
print(len(done), 'checks passed; page errors:', errors); sys.exit(bool(errors))
