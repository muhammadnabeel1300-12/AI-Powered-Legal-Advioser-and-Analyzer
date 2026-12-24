"""End-to-end check of the React app running on the real API + MongoDB (development database only).

Needs: MongoDB running, the backend on :8000 and the front end (npm run dev on :5173, or npm run preview).
No seed data is needed: every run creates its own fictional accounts (all qa.*@example.com) through the API -
a citizen, lawyers in several states, a Permissioned Admin - plus a QA Super Admin through backend/scripts/qa_fixture.py,
and removes all of them again at the end (set QA_KEEP=1 to keep them for inspection).

To use an existing Super Admin instead of creating one, set QA_ADMIN_EMAIL and QA_ADMIN_PASSWORD.

Usage: python qa/qa_api_integration.py [base_url]
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request

from playwright.sync_api import sync_playwright

B = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:5173'
RUN = str(int(time.time()))[-7:]
CIT = {'name': f'Test Citizen {RUN}', 'email': f'qa.citizen.{RUN}@example.com', 'phone': f'0333{RUN}', 'pw': 'Qa@test2026'}
PW = 'Qa@test2026'
# LAW registers as pending; the admin approves it in the UI (I-29). The others are set up through the API.
LAW = {'name': f'Adv. QA Lawyer {RUN}', 'email': f'qa.lawyer.{RUN}@example.com', 'phone': f'0344{RUN}', 'pw': PW, 'enrol': f'PB-QA-{RUN}'}
ISB = {'name': f'Adv. QA Islamabad {RUN}', 'email': f'qa.isb.{RUN}@example.com', 'phone': f'0345{RUN}', 'pw': PW, 'enrol': f'ICT-QA-{RUN}', 'city': 'Islamabad', 'fee': 2000}
KHI = {'name': f'Adv. QA Karachi {RUN}', 'email': f'qa.khi.{RUN}@example.com', 'phone': f'0346{RUN}', 'pw': PW, 'enrol': f'SB-QA-{RUN}', 'city': 'Karachi', 'fee': 2500}
REJ = {'name': f'Adv. QA Rejected {RUN}', 'email': f'qa.rej.{RUN}@example.com', 'phone': f'0347{RUN}', 'pw': PW, 'enrol': f'KP-QA-{RUN}', 'city': 'Peshawar', 'fee': 1800}
SUS = {'name': f'Adv. QA Suspended {RUN}', 'email': f'qa.sus.{RUN}@example.com', 'phone': f'0348{RUN}', 'pw': PW, 'enrol': f'PB-QS-{RUN}', 'city': 'Multan', 'fee': 2200}
PADM = {'name': f'QA Limited Admin {RUN}', 'email': f'qa.admin.{RUN}@example.com', 'pw': PW}
BACKEND = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'backend')
VENV_PY = os.path.join(BACKEND, '.venv', *(('Scripts', 'python.exe') if os.name == 'nt' else ('bin', 'python')))
R = []


def ok(tid, name, cond, info=''):
    R.append({'id': tid, 'name': name, 'res': 'PASS' if cond else 'FAIL', 'info': str(info)[:300]})
    print(('PASS ' if cond else 'FAIL ') + tid, name, info if not cond else '')


def call(method, path, body=None, token=None):
    req = urllib.request.Request(f'{B}/api{path}', method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'Content-Type': 'application/json', **({'Authorization': f'Bearer {token}'} if token else {})})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.loads(r.read() or b'null')
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'null')


def seen(pg, text, timeout=8000):
    try:
        pg.get_by_text(text).first.wait_for(timeout=timeout); return True
    except Exception:
        return False


def token(email, pw):
    body = {'identifier': email, 'password': pw}
    st, r = call('POST', '/auth/login', body)
    return (r if st == 200 else call('POST', '/auth/admin/login', body)[1])['accessToken']      # administrators have their own login


def fixture(*args):
    """backend/scripts/qa_fixture.py (needs direct database access, so it runs with the backend's own Python)."""
    r = subprocess.run([VENV_PY if os.path.exists(VENV_PY) else sys.executable, '-m', 'scripts.qa_fixture', *args], cwd=BACKEND, capture_output=True, text=True)
    if r.returncode:
        print(r.stdout, r.stderr)
    return r.returncode == 0


def register_lawyer(l, city='Lahore', fee=1500):
    st, reg = call('POST', '/auth/register/lawyer', {'fullName': l['name'], 'email': l['email'], 'phone': l['phone'], 'password': l['pw'], 'acceptTerms': True,
                                                    'barCouncil': 'Punjab Bar Council', 'enrolmentNo': l['enrol'], 'practiceAreas': ['property'],
                                                    'experienceYears': 4, 'city': l.get('city', city), 'consultationFee': l.get('fee', fee)})
    st2, _ = call('POST', '/auth/verify', {'identifier': l['email'], 'code': (reg.get('verification') or {}).get('devCode', '')})
    if st == 201 and st2 == 200:
        l['id'] = call('GET', '/lawyers/me', token=token(l['email'], l['pw']))[1]['id']
    return st == 201 and st2 == 200, reg


pdf = os.path.join(tempfile.gettempdir(), f'qa_rent_agreement_{RUN}.pdf')
with open(pdf, 'wb') as f:
    f.write(b'%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')

st, h = call('GET', '/health')
ok('I-00', 'API and MongoDB are reachable through the front-end proxy', st == 200 and h.get('ok'), h)
if st != 200:
    sys.exit(1)

# ---------- own test data (no seed_dev needed)
ADMIN = {'email': os.environ.get('QA_ADMIN_EMAIL'), 'pw': os.environ.get('QA_ADMIN_PASSWORD')}
if not (ADMIN['email'] and ADMIN['pw']):
    ADMIN = {'email': f'qa.super.{RUN}@example.com', 'pw': PW}
    if not fixture('super-admin', '--email', ADMIN['email'], '--password', ADMIN['pw']):
        sys.exit('Could not create the QA Super Admin (backend/.venv and the database must be reachable), or set QA_ADMIN_EMAIL / QA_ADMIN_PASSWORD.')
ST = token(ADMIN['email'], ADMIN['pw'])

okreg, reg = register_lawyer(LAW)
ok('I-01', 'Lawyer registration + 6-digit verification code work through the API', okreg, reg)
for l in (ISB, KHI, REJ, SUS):
    assert register_lawyer(l)[0], f"could not register {l['email']}"
decide = lambda l, d, why=None: call('POST', f"/admin/lawyers/{l['id']}/decision", {'decision': d, 'reason': why}, token=ST)[0]
assert all(decide(l, 'approved') == 200 for l in (ISB, KHI, SUS)), 'approval failed'
assert decide(REJ, 'rejected', 'QA: enrolment could not be confirmed') == 200 and decide(SUS, 'suspended', 'QA: suspended for the test') == 200
st, _ = call('POST', '/admin/admins', {'fullName': PADM['name'], 'email': PADM['email'], 'password': PADM['pw'], 'permissions': ['lawyers.view', 'users.view']}, token=ST)
assert st == 201, f'creating the Permissioned Admin failed ({st})'

try:
  with sync_playwright() as p:
      b = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None)

      def fresh():
          ctx = b.new_context(viewport={'width': 1366, 'height': 820})
          pg = ctx.new_page()
          pg.set_default_timeout(8000)
          return ctx, pg

      def login(pg, email, pw, expect):
          pg.goto(B + ('/admin/login' if expect.startswith('/admin') else '/login')); pg.get_by_label('Email or Phone Number').fill(email); pg.get_by_label('Password', exact=True).fill(pw)
          pg.get_by_role('button', name='Login', exact=True).click()
          try:
              pg.wait_for_url(f'**{expect}', timeout=8000); return True
          except Exception:
              return False

      # ---------- unauthorised access
      ctx, pg = fresh()
      pg.goto(B + '/user/dashboard'); pg.wait_for_timeout(1500)
      ok('I-02', 'A portal page without signing in redirects to the login page', '/login' in pg.url, pg.url)
      pg.goto(B + '/admin/dashboard'); pg.wait_for_timeout(1200)
      ok('I-03', 'Admin portal is closed without a session', '/login' in pg.url, pg.url)

      # ---------- citizen registration (real account)
      pg.goto(B + '/register')
      pg.get_by_label('Full Name').fill(CIT['name']); pg.get_by_label('Email Address').fill(CIT['email']); pg.get_by_label('Mobile Number').fill(CIT['phone'])
      pg.get_by_label('Password', exact=True).fill(CIT['pw']); pg.get_by_label('Confirm Password').fill(CIT['pw'])
      pg.locator('input[name=terms]').check(); pg.get_by_role('button', name='Create My Account').click()
      ok('I-04', 'Citizen sign-up creates the account in MongoDB', seen(pg, 'Your account is ready'))
      pg.goto(B + '/register')
      pg.get_by_label('Full Name').fill('Duplicate Person'); pg.get_by_label('Email Address').fill(CIT['email']); pg.get_by_label('Mobile Number').fill('0300 9998887')
      pg.get_by_label('Password', exact=True).fill(CIT['pw']); pg.get_by_label('Confirm Password').fill(CIT['pw']); pg.locator('input[name=terms]').check()
      pg.get_by_role('button', name='Create My Account').click(); pg.wait_for_timeout(1500)
      ok('I-05', 'A second account with the same email is refused with a clear message', pg.get_by_text(re.compile('already exists', re.I)).first.is_visible())

      # ---------- login
      pg.goto(B + '/login'); pg.get_by_label('Email or Phone Number').fill(CIT['email']); pg.get_by_label('Password', exact=True).fill('Wrong@pass1')
      pg.get_by_role('button', name='Login', exact=True).click(); pg.wait_for_timeout(1500)
      ok('I-06', 'Wrong password shows the error and stays on login', '/login' in pg.url and pg.get_by_text(re.compile('not correct', re.I)).first.is_visible())
      ok('I-07', 'Citizen signs in with the real account', login(pg, CIT['email'], CIT['pw'], '/user/dashboard'))
      pg.reload(); pg.wait_for_timeout(2000)
      ok('I-08', 'Session survives a page reload (httpOnly refresh cookie)', '/user/dashboard' in pg.url, pg.url)
      ok('I-09', 'Access token is not kept in localStorage', not any('eyJ' in (pg.evaluate(f'localStorage.getItem({json.dumps(k)})') or '') for k in pg.evaluate('Object.keys(localStorage)')))

      # ---------- Find a lawyer: approved lawyers only
      pg.goto(B + '/user/lawyers'); pg.wait_for_timeout(2000)
      ok('I-10', 'Find a Lawyer lists approved lawyers from MongoDB', pg.get_by_text(ISB['name']).first.is_visible() and pg.get_by_text(KHI['name']).first.is_visible())
      ok('I-11', 'Pending, rejected and suspended lawyers are hidden', not pg.get_by_text(LAW['name']).count() and not pg.get_by_text(REJ['name']).count() and not pg.get_by_text(SUS['name']).count())
      pg.get_by_role('button', name='Islamabad').click(); pg.wait_for_timeout(500)
      ok('I-12', 'City filter works on API data', not pg.get_by_text(KHI['name']).count() and pg.get_by_text(ISB['name']).first.is_visible())

      # ---------- consultation request to the Islamabad lawyer
      card = pg.locator('article', has_text=ISB['name'])
      card.get_by_role('button', name='Book Consultation').click()
      pg.get_by_label(re.compile('Describe your problem')).fill('My landlord has asked me to vacate my shop within a week without written notice.')
      pg.get_by_role('button', name='Continue').click(); pg.get_by_role('button', name=re.compile('Agree')).click(); pg.wait_for_timeout(2000)
      ok('I-13', 'Consultation request is saved (button turns to Request pending)', card.get_by_role('button', name='Request pending').is_visible())

      # ---------- case creation and tracking
      pg.goto(B + '/user/cases'); pg.wait_for_timeout(1200)
      pg.get_by_role('button', name='New case').first.click()
      pg.get_by_label(re.compile('Case title')).fill('Shop eviction notice test case')
      pg.get_by_label(re.compile('Legal area')).select_option('property')
      pg.get_by_label(re.compile('What happened')).fill('The landlord gave a verbal notice to vacate in seven days.')
      pg.get_by_role('button', name=re.compile('Create')).click()
      try:
          pg.wait_for_url(re.compile(r'/user/cases/PK-\d+'), timeout=8000); made = True
      except Exception:
          made = False
      case_no = pg.url.rsplit('/', 1)[-1]
      ok('I-14', 'New case gets a case number and opens its tracking page', made and seen(pg, 'Shop eviction notice test case'), pg.url)
      pg.goto(B + '/user/cases'); pg.wait_for_timeout(1500)
      ok('I-15', 'Case list shows the new case from MongoDB', pg.get_by_text(case_no).first.is_visible())

      # ---------- document upload
      pg.goto(B + '/user/documents'); pg.wait_for_timeout(1500)
      pg.locator('input[type=file]').first.set_input_files(pdf); pg.wait_for_timeout(2500)
      ok('I-16', 'PDF upload is stored (metadata in MongoDB, file on disk)', pg.get_by_text(os.path.basename(pdf)).first.is_visible())

      # ---------- AI chat history
      pg.goto(B + '/user/advisor'); pg.wait_for_timeout(1500)
      box = pg.get_by_label(re.compile('message|question', re.I)).last
      box.fill('My landlord told me to leave my shop in a week'); box.press('Enter'); pg.wait_for_timeout(2500)
      where = pg.get_by_role('button', name='Islamabad', exact=True)
      if where.count():
          where.click(); pg.wait_for_timeout(2500)
      tok = token(CIT['email'], CIT['pw'])
      st, sess = call('GET', '/ai/sessions', token=tok)
      full = call('GET', f"/ai/sessions/{sess['items'][0]['id']}", token=tok)[1] if sess.get('items') else {'messages': []}
      ok('I-17', 'AI conversation is stored per account', len(full['messages']) >= 2, len(full['messages']))
      ok('I-18', 'Every stored answer that cites a law is marked as found by the law search',
         all(m['agentRun']['generator']['name'] == 'law-search' for m in full['messages'] if m.get('citations')))
      pg.reload(); pg.wait_for_timeout(2500)
      hist = pg.get_by_role('button', name=re.compile('history|previous', re.I)).first
      if hist.count():
          hist.click(); pg.wait_for_timeout(800)
      ok('I-19', 'Conversation history reloads from the server', pg.get_by_text(re.compile('My landlord told me to leave', re.I)).first.count() > 0)
      ctx.close()

      # ---------- the lawyer accepts in the lawyer portal
      ctx, pg = fresh()
      ok('I-20', 'Approved lawyer signs in to the lawyer portal', login(pg, ISB['email'], ISB['pw'], '/lawyer/dashboard'))
      pg.goto(B + '/lawyer/requests'); pg.wait_for_timeout(2500)
      row = pg.locator('.list-row', has_text=CIT['name'])
      ok('I-21', 'The request from the citizen portal reaches the lawyer (real data, citizen name shown)', row.count() > 0)
      row.get_by_role('button', name='Accept').click(); pg.get_by_role('dialog').get_by_role('button', name='Accept').click(); pg.wait_for_timeout(2000)
      ok('I-22', 'Lawyer accepts the request', pg.get_by_text(re.compile('Accepted. The citizen')).first.is_visible())
      ctx.close()

      # ---------- citizen chats, shares a document and creates a payment record
      ctx, pg = fresh()
      login(pg, CIT['email'], CIT['pw'], '/user/dashboard')
      pg.goto(B + '/user/messages'); pg.wait_for_timeout(2500)
      pg.get_by_label(re.compile('Message to ' + re.escape(ISB['name']))).fill('Thank you for accepting. Here is my agreement.')
      pg.get_by_role('button', name='Send').click(); pg.wait_for_timeout(1500)
      pg.locator('input[type=file]').first.set_input_files(pdf); pg.wait_for_timeout(2500)
      tok = token(CIT['email'], CIT['pw'])
      conv = call('GET', '/conversations', token=tok)[1]['items'][0]
      det = call('GET', f"/conversations/{conv['id']}", token=tok)[1]
      ok('I-23', 'Chat messages are stored in MongoDB', any('Thank you for accepting' in m['body'] for m in det['messages']))
      ok('I-24', 'Document shared privately in the accepted chat', any(m['attachments'] for m in det['messages']))
      pg.get_by_role('button', name='Pay fee').click(); pg.get_by_role('button', name='Continue').click(); pg.wait_for_timeout(1500)
      pays = call('GET', '/payments', token=tok)[1]['items']
      ok('I-25', 'Payment record is created as "initiated" (never marked paid without a gateway)', pays and pays[0]['status'] == 'initiated' and pays[0]['amountMinor'] == ISB['fee'] * 100, pays[:1])
      pg.goto(B + '/user/payments'); pg.wait_for_timeout(1500)
      ok('I-26', 'Payment history page shows the record', pg.get_by_text(pays[0]['reference']).first.is_visible() if pays else False)
      pg.goto(B + '/user/notifications'); pg.wait_for_timeout(1500)
      ok('I-27', 'Citizen is notified that the lawyer accepted', pg.get_by_text(re.compile('accepted your request', re.I)).first.is_visible())
      ctx.close()

      # ---------- admin: approve the new lawyer; permission limits
      ctx, pg = fresh()
      ok('I-28', 'Super Admin signs in', login(pg, ADMIN['email'], ADMIN['pw'], '/admin/dashboard'))
      pg.goto(B + '/admin/lawyers'); pg.wait_for_timeout(2000)
      pg.get_by_placeholder('Search lawyers or ID').fill(RUN); pg.wait_for_timeout(600)
      pg.locator('tr', has_text=LAW['name']).get_by_role('button', name='Approve').click(); pg.wait_for_timeout(2000)
      lt = token(LAW['email'], LAW['pw'])
      me = call('GET', '/lawyers/me', token=lt)[1]
      ok('I-29', 'Admin approval is saved (lawyer verificationStatus = approved)', me.get('verificationStatus') == 'approved', me.get('verificationStatus'))
      pg.goto(B + '/admin/lawyer-decisions'); pg.wait_for_timeout(2000)
      ok('I-30', 'Lawyer Approvals log shows the decision from MongoDB', pg.get_by_text(LAW['name']).first.is_visible())
      ctx.close()

      ctx, pg = fresh()
      login(pg, PADM['email'], PADM['pw'], '/admin/dashboard')
      pg.goto(B + '/admin/admins'); pg.wait_for_timeout(1500)
      ok('I-31', 'Permissioned Admin cannot open Admin Management', pg.get_by_text('You do not have access to this page').is_visible())
      st, _ = call('GET', '/admin/admins', token=token(PADM['email'], PADM['pw']))
      ok('I-32', 'The API also refuses it (403), not only the page', st == 403, st)
      ctx.close()
      b.close()

finally:
    if os.environ.get('QA_KEEP') != '1':
        fixture('purge')   # every qa.*@example.com account and what it created

passed = sum(r['res'] == 'PASS' for r in R)
print(f'\n{passed} / {len(R)} passed')
json.dump(R, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'qa_api_results.json'), 'w'), indent=1)
sys.exit(0 if passed == len(R) else 1)
