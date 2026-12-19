"""Account flows through the real web forms on the API (backend + npm run dev): citizen sign-up, login by email and
by mobile, wrong password, 4-step lawyer registration with the 6-digit code and licence upload, forgot password.
Uses only qa.*@example.com accounts and removes them at the end (QA_KEEP=1 keeps them).

Usage: python qa/qa_accounts.py [base_url]      (set CHROME_PATH to your Chrome)
"""
import json, os, re, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
B = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:5173'; RUN = str(int(time.time()))[-7:]
CIT = {'name': 'Muhammad Sara Khan', 'email': f'qa.signup.{RUN}@example.com', 'phone': f'0333{RUN}', 'pw': 'Qa@signup2026'}
LAW = {'name': f'Adv. QA Signup {RUN}', 'email': f'qa.lawsignup.{RUN}@example.com', 'phone': f'0321{RUN}', 'pw': 'Qa@signup2026', 'enrol': f'ICT-{RUN}'}
R = []
def seen(pg, text, t=10000):
    try: pg.get_by_text(text).first.wait_for(timeout=t); return True
    except Exception: return False
def ok(n, c, info=''): R.append(c); print(('PASS ' if c else 'FAIL ') + n, '' if c else info)
pdf = os.path.join(tempfile.gettempdir(), f'qa_licence_{RUN}.pdf'); open(pdf, 'wb').write(b'%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')
def api(path, token):
    r = urllib.request.Request(B + '/api' + path, headers={'Authorization': 'Bearer ' + token}); return json.loads(urllib.request.urlopen(r).read())
def tok(email, pw):
    r = urllib.request.Request(B + '/api/auth/login', data=json.dumps({'identifier': email, 'password': pw}).encode(), headers={'Content-Type': 'application/json'}, method='POST')
    return json.loads(urllib.request.urlopen(r).read())['accessToken']

try:
  with sync_playwright() as p:
      b = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None)
      def fresh():
          pg = b.new_context(viewport={'width': 1366, 'height': 900}).new_page(); pg.set_default_timeout(10000); return pg
      def login(pg, ident, pw, expect):
          pg.goto(B + '/login'); pg.get_by_label('Email or Phone Number').fill(ident); pg.get_by_label('Password', exact=True).fill(pw)
          pg.get_by_role('button', name='Login', exact=True).click()
          try: pg.wait_for_url(f'**{expect}', timeout=8000); return True
          except Exception: return False
      def code_from_hint(pg):
          pg.get_by_text(re.compile('your code is')).first.wait_for(); return re.search(r'code is (\d{6})', pg.inner_text('body')).group(1)
      def type_code(pg, c):
          pg.get_by_label('Digit 1').click(); pg.keyboard.type(c, delay=40); pg.get_by_role('button', name='Verify').click()

      # ---- citizen sign-up through the form
      pg = fresh(); pg.goto(B + '/register')
      pg.get_by_label('Full Name').fill(CIT['name']); pg.get_by_label('Email Address').fill(CIT['email']); pg.get_by_label('Mobile Number').fill(CIT['phone'])
      pg.get_by_label('Password', exact=True).fill(CIT['pw']); pg.get_by_label('Confirm Password').fill(CIT['pw']); pg.locator('input[name=terms]').check()
      pg.get_by_role('button', name='Create My Account').click()
      ok('Citizen sign-up form creates the account', seen(pg, 'Your account is ready'))
      ok('Citizen logs in with email -> citizen portal', login(pg, CIT['email'], CIT['pw'], '/user/dashboard'))
      ok('Dashboard greets the new user by first name', seen(pg, 'Welcome Back, Sara!'), pg.inner_text('h1'))
      pg = fresh(); ok('Citizen logs in with mobile number', login(pg, CIT['phone'], CIT['pw'], '/user/dashboard'))
      pg = fresh(); pg.goto(B + '/login'); pg.get_by_label('Email or Phone Number').fill(CIT['email']); pg.get_by_label('Password', exact=True).fill('Wrong@pass99')
      pg.get_by_role('button', name='Login', exact=True).click(); pg.wait_for_timeout(1500)
      ok('Wrong password is refused with a message', '/login' in pg.url and bool(re.search('not correct', pg.inner_text('body'), re.I)))

      # ---- lawyer registration through the 4-step form + code
      pg = fresh(); pg.goto(B + '/register/lawyer')
      pg.get_by_label('Full Name').fill(LAW['name']); pg.get_by_label('Email Address').fill(LAW['email']); pg.get_by_label('Mobile Number').fill(LAW['phone'])
      pg.get_by_label('Password', exact=True).fill(LAW['pw']); pg.get_by_label('Confirm Password').fill(LAW['pw']); pg.get_by_role('button', name=re.compile('Next Step')).click()
      pg.get_by_label('Bar Council').select_option('Islamabad Bar Council'); pg.get_by_label('Enrolment Number').fill(LAW['enrol'])
      pg.get_by_text('Property law').click(); pg.get_by_label('Years of Experience').fill('6'); pg.get_by_label('City').select_option('Islamabad')
      pg.get_by_role('button', name=re.compile('Next Step')).click()
      pg.locator('input[name=licence]').set_input_files(pdf); pg.locator('input[name=cnic]').set_input_files(pdf); pg.wait_for_timeout(1200)
      pg.get_by_role('button', name=re.compile('Next Step')).click()
      pg.locator('input[name=terms]').check(); pg.get_by_role('button', name='Submit Application').click()
      c = code_from_hint(pg); type_code(pg, c)
      ok('Lawyer registration (4 steps + 6-digit code) completes', seen(pg, 'Application Submitted!'))
      pg = fresh(); ok('New lawyer logs in -> lawyer portal', login(pg, LAW['email'], LAW['pw'], '/lawyer/dashboard'))
      ok('Lawyer dashboard greets by first name', seen(pg, 'Welcome, QA!'), pg.inner_text('h1'))
      t = tok(LAW['email'], LAW['pw']); me = api('/lawyers/me', t); docs = api('/documents', t)['items']
      ok('Lawyer is pending until an admin approves', me.get('verificationStatus') == 'pending', me.get('verificationStatus'))
      ok('Licence and CNIC were uploaded for the admin', len([d for d in docs if d['purpose'] == 'verification']) >= 2, len(docs))

      # ---- forgot password -> code -> new password -> login
      NEW = 'Qa@newpass2026'
      pg = fresh(); pg.goto(B + '/forgot-password'); pg.get_by_label('Email or Phone Number').fill(CIT['email']); pg.get_by_role('button', name='Send Reset Link').click()
      type_code(pg, code_from_hint(pg))
      pg.get_by_label('New Password').fill(NEW); pg.get_by_label('Confirm Password').fill(NEW); pg.get_by_role('button', name='Reset Password').click()
      ok('Forgot password resets with the code', seen(pg, 'Password Reset Successful!'))
      pg = fresh(); ok('Login works with the new password', login(pg, CIT['email'], NEW, '/user/dashboard'))
      pg = fresh(); ok('Old password no longer works', not login(pg, CIT['email'], CIT['pw'], '/user/dashboard'))
      b.close()
finally:
    if os.environ.get('QA_KEEP') != '1':   # remove every qa.*@example.com account this run created
        be = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'backend')
        py = os.path.join(be, '.venv', *(('Scripts', 'python.exe') if os.name == 'nt' else ('bin', 'python')))
        subprocess.run([py if os.path.exists(py) else sys.executable, '-m', 'scripts.qa_fixture', 'purge'], cwd=be, capture_output=True)
print(f'{sum(R)} / {len(R)} passed')
sys.exit(0 if all(R) else 1)
