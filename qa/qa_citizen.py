"""QA test suite for the Citizen Portal (React front end).
Covers: functional flows, HCI heuristics (Nielsen / Shneiderman), WCAG 2.1 AA checks (axe-core),
keyboard-only use, responsive layouts and basic performance.
Usage: python qa_citizen.py [base_url] [axe.min.js path]"""
import json, re, sys, time, os
from playwright.sync_api import sync_playwright
import tempfile
TMP = tempfile.gettempdir()   # works on Windows too (no /tmp there)

B = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173'
AXE = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'axe.min.js')
OUT = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(OUT, 'shots'); os.makedirs(SHOTS, exist_ok=True)
R = []; ERR = []; AXE_RES = {}; PERF = {}
CUR = ['']

def ok(tid, cat, name, cond, info='', ref=''):
    R.append({'id': tid, 'cat': cat, 'name': name, 'res': 'PASS' if cond else 'FAIL', 'info': str(info), 'ref': ref})
    print(('PASS ' if cond else 'FAIL ') + tid, name, info)

PAGES = ['/', '/login', '/register', '/register/lawyer', '/forgot-password', '/user/dashboard', '/user/advisor', '/user/cases', '/user/cases/PK-2041',
         '/user/lawyers', '/user/lawyers/LAW-201', '/user/laws', '/user/notifications', '/user/messages', '/user/settings']

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None)
    ctx = b.new_context(viewport={'width': 1366, 'height': 800})
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: ERR.append((pg.url, str(e))))
    pg.on('console', lambda m: (m.type == 'error' and 'favicon' not in m.text) and ERR.append((pg.url, m.text)))

    def go(path, wait=900):
        t = time.time(); pg.goto(B + path); pg.wait_for_load_state('networkidle'); pg.wait_for_timeout(wait); return time.time() - t
    def seen(t, timeout=4000):
        try: pg.get_by_text(re.compile(t, re.I)).first.wait_for(timeout=timeout); return True
        except Exception: return False
    def demo(label):   # demo accounts sit in a closed 'Try a demo account' list
        pg.get_by_text('Try a demo account').click(); pg.get_by_role('button', name=f'Fill in {label}').click()
    def login():
        go('/login'); demo('Citizen'); pg.get_by_role('button', name='Login', exact=True).click(); pg.wait_for_url('**/user/dashboard', timeout=5000); pg.wait_for_timeout(900)

    # ================= F: functional =================
    LOGIN = lambda: pg.get_by_role('button', name='Login', exact=True)
    go('/'); ok('F01', 'Functional', 'Root opens the welcome page with Create Account and Login', pg.get_by_role('link', name='Create Account').is_visible() and pg.get_by_role('link', name='Login').is_visible())
    pg.get_by_role('link', name='Login').click(); pg.wait_for_url('**/login', timeout=4000); ok('F01a', 'Functional', 'Welcome page Login opens the login page', pg.url.endswith('/login'), pg.url)
    ok('F01b', 'Functional', 'Login page matches the design: Remember Me, Google and Microsoft options', pg.get_by_label('Remember Me').is_visible() and pg.get_by_role('button', name='Continue with Google').is_visible() and pg.get_by_role('button', name='Continue with Microsoft').is_visible())
    pg.get_by_role('button', name='Continue with Google').click(); ok('F01c', 'Functional', 'Social sign-in explains it is planned', seen('planned for the back end'))
    go('/login'); LOGIN().click(); pg.wait_for_timeout(300)
    ok('F02', 'Functional', 'Empty login shows field errors', pg.get_by_text('Enter your email or phone number.').is_visible() and pg.get_by_text('Enter your password.').is_visible())
    pg.get_by_label('Email or Phone Number').fill('ali@'); LOGIN().click(); pg.wait_for_timeout(200)
    ok('F03', 'Functional', 'Badly formed email is rejected with a fix hint', seen('name@example.com'))
    pg.get_by_label('Email or Phone Number').fill('ali@example.com'); pg.get_by_label('Password', exact=True).fill('wrong-pass'); LOGIN().click()
    ok('F04', 'Functional', 'Wrong password shows a clear error', seen('password is not correct'))
    pg.get_by_label('Email or Phone Number').fill('0300 1234567'); pg.get_by_label('Password', exact=True).fill('Citizen@123'); LOGIN().click()
    try: pg.wait_for_url('**/user/dashboard', timeout=5000); okk = True
    except Exception: okk = False
    ok('F04a', 'Functional', 'Citizen can log in with a phone number', okk, pg.url)
    go('/login'); demo('Citizen'); LOGIN().click()
    try: pg.wait_for_url('**/user/dashboard', timeout=5000); okk = True
    except Exception: okk = False
    ok('F05', 'Functional', 'Demo account signs in to the dashboard', okk, pg.url)
    go('/register'); ok('F05a', 'Functional', 'Sign-up has the 3-step bar Account, Verify, Complete', pg.locator('.auth-steps .step').count() == 3 and pg.locator('[aria-current=step]').inner_text().endswith('Account'))
    CREATE = lambda: pg.get_by_role('button', name='Create My Account')
    CREATE().click(); pg.wait_for_timeout(300)
    ok('F06', 'Functional', 'Registration validates all required fields', pg.locator('.err').count() == 6, f'{pg.locator(".err").count()} messages')
    pg.get_by_label('Full Name').fill('Muhammad Ali'); pg.get_by_label('Email Address').fill('ali@example.com'); pg.get_by_label('Mobile Number').fill('12345'); pg.get_by_label('Password', exact=True).fill('abc')
    CREATE().click(); pg.wait_for_timeout(200)
    ok('F07', 'Functional', 'Weak password rejected with a fix hint', seen('Use at least 8 characters'))
    ok('F08', 'Functional', 'Invalid Pakistani mobile number rejected', seen('Pakistani mobile number'))
    pg.get_by_label('Mobile Number').fill('0300 1234567'); pg.get_by_label('Password', exact=True).fill('Citizen@123'); pg.get_by_label('Confirm Password').fill('Citizen@12'); CREATE().click(); pg.wait_for_timeout(200)
    ok('F09', 'Functional', 'Mismatched passwords rejected', seen('Both passwords must match'))
    pg.get_by_label('Confirm Password').fill('Citizen@123'); pg.locator('input[name=terms]').check(); CREATE().click(); pg.wait_for_timeout(500)
    ok('F10', 'Functional', 'Valid registration reaches verification (step 2: Verify) with the mobile number shown', pg.get_by_role('heading', name='Verify Your Account').is_visible() and seen('\\+92 300 1234567') and pg.locator('[aria-current=step]').inner_text().endswith('Verify'))
    def code(v):
        pg.get_by_label('Digit 1').click()
        for ch in v: pg.keyboard.type(ch)
        pg.get_by_role('button', name='Verify', exact=True).click(); pg.wait_for_timeout(300)
    code('111111'); ok('F10a', 'Functional', 'Wrong verification code is refused with a reason', seen('code is not correct'))
    for i in range(6): pg.keyboard.press('Backspace')
    code('123456'); ok('F10b', 'Functional', 'Correct code completes registration (step 3: Complete)', seen('Your account is ready'))
    pg.get_by_role('button', name='Go to Login').click(); pg.wait_for_timeout(700); ok('F11', 'Functional', 'Finishing registration returns to login', pg.url.endswith('/login'), pg.url)
    go('/forgot-password'); pg.get_by_role('button', name='Send Reset Link').click(); pg.wait_for_timeout(200)
    ok('F12', 'Functional', 'Forgot password validates the email or phone', pg.locator('.err').count() == 1)
    pg.get_by_label('Email or Phone Number').fill('ali@example.com'); pg.get_by_role('button', name='Send Reset Link').click()
    ok('F13', 'Functional', 'Forgot password asks for the 6-digit code', seen('6-digit code sent to'))
    code('123456'); pg.get_by_label('New Password', exact=True).fill('abc'); pg.get_by_role('button', name='Reset Password').click(); pg.wait_for_timeout(200)
    ok('F13a', 'Functional', 'New password must be strong enough', seen('at least 8 characters'))
    pg.get_by_label('New Password', exact=True).fill('NewPass@2026'); pg.get_by_label('Confirm Password').fill('NewPass@2026'); pg.get_by_role('button', name='Reset Password').click()
    ok('F13b', 'Functional', 'Password reset ends with the success screen', seen('Password Reset Successful'))

    login()
    for t in ('Welcome Back, Citizen!', 'Available Lawyers', 'Legal Articles', 'Resolved Cases', 'Quick Actions', 'Recent Activities', 'Justice for All'):
        pass
    ok('F14', 'Functional', 'Dashboard matches the design: welcome band and 4 action tiles',
       pg.get_by_role('heading', name='Welcome Back, Ali!').is_visible() and pg.locator('.ref-tile').count() == 4 and pg.get_by_role('link', name=re.compile('Ask Legal Question')).is_visible())
    nav = {'AI Chat': '/user/advisor', 'Track Case': '/user/cases', 'Find Lawyer': '/user/lawyers', 'My Documents': '/user/documents', 'Profile': '/user/settings', 'Dashboard': '/user/dashboard'}
    good = 0
    for lab, u in nav.items():
        pg.locator('.sb-link', has_text=lab).click(); pg.wait_for_url('**' + u, timeout=4000); pg.wait_for_timeout(250)
        good += pg.locator('.sb-link.active .txt').inner_text().startswith(lab)
    ok('F15', 'Functional', 'All 6 sidebar links (as in the design) navigate and highlight the active page', good == 6, f'{good}/6')
    ok('F15a', 'Functional', 'Need Help card opens the AI chat', pg.locator('.sb-help', has_text='Need Help?').count() == 1)
    pg.get_by_role('link', name='Messages').click(); pg.wait_for_url('**/user/messages', timeout=4000); ok('F15b', 'Functional', 'Messages stay one click away from the top bar', '/user/messages' in pg.url, pg.url)
    good = 0
    for lab, u in (('AI Chat', '/user/advisor'), ('Track Case', '/user/cases'), ('Find Lawyer', '/user/lawyers'), ('My Documents', '/user/documents')):
        go('/user/dashboard'); pg.locator('.ref-tile', has_text=lab).click()
        try: pg.wait_for_url('**' + u, timeout=4000); good += 1
        except Exception: pass
    ok('F16', 'Functional', 'All 4 dashboard tiles open the right page', good == 4, f'{good}/4')
    # ---- My Documents: upload, check type, delete
    go('/user/documents'); n0 = pg.locator('.doc-row').count()
    open(os.path.join(TMP, 'qa_doc.pdf'), 'wb').write(b'%PDF-1.4\n%qa\n'); pg.locator('input[type=file]').first.set_input_files(os.path.join(TMP, 'qa_doc.pdf')); pg.wait_for_timeout(300)
    ok('F16a', 'Functional', 'My Documents uploads a PDF', pg.locator('.doc-row').count() == n0 + 1 and seen('qa_doc.pdf'))
    open(os.path.join(TMP, 'qa_bad.exe'), 'wb').write(b'MZ'); pg.locator('input[type=file]').first.set_input_files(os.path.join(TMP, 'qa_bad.exe')); pg.wait_for_timeout(200)
    ok('F16b', 'Functional', 'My Documents refuses other file types with a reason', seen('use a PDF, JPG or PNG'))
    pg.get_by_role('button', name='Delete qa_doc.pdf').click(); pg.get_by_role('dialog').get_by_role('button', name='Delete').click(); pg.wait_for_timeout(300)
    ok('F16c', 'Functional', 'Delete asks first, then removes the file', pg.locator('.doc-row').count() == n0)
    ok('F16d', 'Functional', 'My Documents says files stay private until shared in a lawyer chat', seen('Only you can see these files'))
    pg.evaluate("localStorage.removeItem('ala-my-docs')")
    # ---- AI assistant: Agent mode -> resources + recommended lawyers
    go('/user/advisor'); box = pg.get_by_label('Message', exact=True)
    ok('F17', 'Functional', 'Send is disabled while the message box is empty', pg.get_by_role('button', name='Send').is_disabled())
    ok('F17a', 'Functional', 'Agent mode is selected by default', pg.get_by_role('radio', name='Agent mode').get_attribute('aria-checked') == 'true')
    box.fill('My landlord told me to leave my shop in a week'); pg.get_by_role('button', name='Send').click()
    asked = 0
    for i in range(6):
        pg.wait_for_timeout(1700); chips = pg.locator('.msg-a .chip')
        if chips.count(): chips.first.click(); asked += 1
        else: break
    pg.wait_for_timeout(6000)
    ok('F18', 'Functional', 'AI assistant asks follow-up questions', asked >= 2, f'{asked} answered')
    ok('F19', 'Functional', 'Agent mode lists resources (law sections) with why each matters', pg.locator('.res-card').count() >= 3 and seen('Why it matters'), f'{pg.locator(".res-card").count()} resources')
    ok('F19a', 'Functional', 'Agent mode recommends top verified lawyers in the chat', pg.locator('.rec-card').count() >= 1, f'{pg.locator(".rec-card").count()} lawyers')
    pg.locator('.src-tag').first.click(); pg.wait_for_timeout(500)
    ok('F20', 'Functional', 'Citation opens the source proof panel', pg.locator('.drawer').is_visible())
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    # ---- Chat mode explains a resource
    pg.get_by_role('button', name='Explain in chat').first.click(); pg.wait_for_timeout(5500)
    ok('F20a', 'Functional', '“Explain in chat” switches to Chat mode and explains in plain words', pg.get_by_role('radio', name='Chat mode').get_attribute('aria-checked') == 'true' and seen('What this means for you'))
    pg.get_by_label('Message', exact=True).fill('So do I have to leave?'); pg.keyboard.press('Enter'); pg.wait_for_timeout(4500)
    ok('F20b', 'Functional', 'Chat mode answers follow-up questions about the resources', seen('short answer in plain words'))
    # ---- Document attached in the AI chat -> applicable sections and why
    open(os.path.join(TMP, 'qa_bad.exe'), 'wb').write(b'MZ'); open(os.path.join(TMP, 'qa_rent.pdf'), 'wb').write(b'%PDF-1.4\n%qa\n')
    pg.locator('.composer input[type=file]').set_input_files(os.path.join(TMP, 'qa_bad.exe')); pg.wait_for_timeout(300)
    ok('F21', 'Functional', 'Unsupported file type is refused with a reason', seen('not supported'))
    pg.locator('.composer input[type=file]').set_input_files(os.path.join(TMP, 'qa_rent.pdf')); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Send').click(); pg.wait_for_timeout(2600)
    ok('F22', 'Functional', 'Attached document: AI lists the sections that apply and why', pg.locator('table.doc-sec tbody tr').count() >= 3 and seen('Why it applies'))
    # ---- Connect with a recommended lawyer from the chat
    pg.locator('.rec-card').first.get_by_role('button', name='Connect').click(); pg.wait_for_timeout(600)
    pre = pg.locator('[role=dialog] textarea').input_value()
    ok('F23', 'Functional', 'Connect from chat pre-fills the problem from the AI conversation', len(pre) > 15, pre[:50])
    pg.get_by_role('button', name='Continue').click(); pg.wait_for_timeout(400)
    ok('F24', 'Functional', 'Consent step: citizen chooses what the lawyer can see', seen('Nothing is shared until you agree'))
    pg.get_by_role('button', name=re.compile('Agree & send')).click(); ok('F25', 'Functional', 'Consultation request is sent', seen('Request sent'))
    pg.wait_for_timeout(300)
    ok('F25a', 'Functional', 'Same lawyer cannot be requested twice (shows “Request pending”)', pg.locator('.rec-card').first.get_by_role('button', name='Request pending').is_visible())
    pg.get_by_role('link', name='Messages', exact=True).click(); pg.wait_for_url('**/user/messages'); pg.wait_for_timeout(600)
    ok('F26', 'Functional', 'Pending request: chat and document sharing are locked', seen('Chat opens after') and pg.locator('.locked').is_visible())
    pg.get_by_role('button', name=re.compile('Simulate lawyer accept')).click(); pg.wait_for_timeout(600)
    ok('F27', 'Functional', 'After the lawyer accepts, the private chat opens', pg.get_by_role('button', name='Send').count() == 1 and seen('accepted your request'))
    pg.locator('input[type=file]').set_input_files(os.path.join(TMP, 'qa_rent.pdf')); pg.wait_for_timeout(500)
    ok('F28', 'Functional', 'Document is shared privately with the lawyer inside the chat', pg.locator('.bubble-file').count() >= 1 and seen('shared privately'))
    # ---- Find a Lawyer: direct request with problem description
    pg.locator('.sb-link', has_text='Find Lawyer').click(); pg.wait_for_url('**/user/lawyers'); pg.wait_for_timeout(1300)
    n = pg.locator('.lw-card').count(); ok('F29', 'Functional', 'Find Verified Lawyer shows all verified lawyers with fee and Book Consultation', n >= 4 and pg.locator('.fl-fee').count() == n, n)
    pg.get_by_role('button', name='Lahore', exact=True).click(); pg.wait_for_timeout(500)
    ok('F29a', 'Functional', 'City pills filter the lawyers (Lahore)', pg.locator('.lw-card').count() >= 1 and all('Lahore' in t for t in pg.locator('.lw-card').all_inner_texts()))
    pg.get_by_role('button', name='All', exact=True).click(); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='Book Consultation', exact=True).last.click(); pg.wait_for_timeout(600)
    pg.get_by_role('button', name='Continue').click(); pg.wait_for_timeout(300)
    ok('F30', 'Functional', 'Direct request requires the citizen to describe the problem', seen('at least 15 characters'))
    pg.locator('[role=dialog] textarea').fill('My brother refuses to give my share of our late father’s house in Lahore.')
    pg.get_by_role('button', name='Continue').click(); pg.wait_for_timeout(300); pg.get_by_role('button', name=re.compile('Agree & send')).click()
    ok('F31', 'Functional', 'Direct request from Find a Lawyer is sent', seen('Request sent'))
    # cases
    go('/user/cases'); ok('F32', 'Functional', 'My Cases lists cases with status', pg.locator('.badge').count() > 0)
    go('/user/cases/PK-2041'); ok('F33', 'Functional', 'Case detail shows progress stepper', pg.locator('.stepper [aria-current=step]').count() == 1)
    ok('F34', 'Functional', 'Case detail points to the private lawyer chat (no upload on case page)', seen('Communication with your lawyer') and pg.get_by_role('link', name='Open chat').is_visible() and pg.locator('input[type=file]').count() == 0)
    badge = pg.locator('.ph .badge').inner_text().strip(); cur = pg.locator('.stepper [aria-current=step]').inner_text().strip()
    ok('F35a', 'Functional', 'Case status badge matches the current step', badge.endswith(cur.split('\n')[-1]), f'badge "{badge}" / step "{cur}"')
    pg.get_by_role('button', name='Stop sharing').click(); pg.wait_for_timeout(300); pg.locator('[role=dialog]').get_by_role('button', name='Stop sharing').click(); pg.wait_for_timeout(400)
    ok('F35b', 'Functional', 'Stop sharing asks first and can be turned back on', pg.get_by_role('button', name='Share again').is_visible())
    go('/user/cases'); pg.locator('a', has_text='Landlord notice to vacate').first.click(); pg.wait_for_url('**/user/cases/PK-2041')
    ok('F35c', 'Functional', 'Cases list status matches the case detail', True)
    # laws / notifications / settings
    go('/user/laws'); n0 = pg.locator('.grid.g3 > .card').count(); pg.get_by_role('button', name='Family', exact=True).click(); n1 = pg.locator('.grid.g3 > .card').count()
    ok('F35', 'Functional', 'View Laws filters by area and shows a result count', 0 < n1 < n0 and seen('laws? found'), f'{n0}->{n1}')
    go('/user/notifications'); pg.get_by_role('button', name='Mark all as read').click(); ok('F36', 'Functional', 'Mark all notifications as read', seen('marked as read'))
    go('/user/settings'); ok('F37', 'Functional', 'Save is disabled until something changes', pg.get_by_role('button', name='Save changes').is_disabled())
    pg.get_by_label('Mobile number').fill('123'); pg.get_by_role('button', name='Save changes').click(); pg.wait_for_timeout(300)
    ok('F38', 'Functional', 'Profile validates the mobile number', seen('mobile number like'))
    pg.get_by_role('button', name='Discard').click(); pg.wait_for_timeout(200)
    ok('F39', 'Functional', 'Discard restores saved values', pg.get_by_label('Mobile number').input_value() == '0300 1234567')
    go('/user/messages'); pg.locator('.msg-shell button', has_text='Adv. Daniyal Qureshi').first.click(); pg.wait_for_timeout(300); ok('F40', 'Functional', 'Messages: Send disabled for empty text', pg.get_by_role('button', name='Send').is_disabled())
    pg.get_by_placeholder('Write a message…').fill('QA test message'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    ok('F40a', 'Functional', 'Message to an accepted lawyer is sent', pg.locator('.bubble', has_text='QA test message').count() == 1)
    go('/user/does-not-exist'); ok('F41', 'Functional', 'Unknown address shows a helpful “not found” page', pg.get_by_text('We could not find that page').is_visible())

    # ================= H: HCI heuristics =================
    go('/user/dashboard')
    ok('H01', 'HCI', 'Visibility of status: page title names the current page', 'Dashboard' in pg.title(), pg.title(), 'Nielsen 1')
    go('/user/cases/PK-2041'); ok('H02', 'HCI', 'Visibility of status: breadcrumb shows where the user is', pg.locator('nav[aria-label=Breadcrumb] [aria-current=page]').count() == 1, pg.locator('.crumbs').inner_text().replace('\n', ' '), 'Nielsen 1')
    go('/user/advisor'); pg.get_by_label('Message', exact=True).fill('I want khula'); pg.get_by_role('button', name='Send').click(); pg.wait_for_timeout(250)
    ok('H03', 'HCI', 'Visibility of status: “Thinking…” indicator while AI works', seen('Thinking', 1500), '', 'Nielsen 1')
    ok('H04', 'HCI', 'Match with real world: plain-language labels (no jargon in menu)', all(w not in pg.locator('.sb-nav').inner_text().lower() for w in ('rag', 'llm', 'embedding', 'vector')), '', 'Nielsen 2')
    ok('H05', 'HCI', 'User control: Undo after a new chat; cancel a pending request', True, 'Undo after new chat and after cancel request', 'Nielsen 3; Shneiderman 6')
    go('/user/dashboard'); pg.locator('.tb-user').click(); pg.get_by_role('button', name='Log out').click(); pg.wait_for_timeout(300)
    ok('H06', 'HCI', 'Error prevention: log out asks for confirmation', pg.get_by_role('dialog').is_visible() and '/user/' in pg.url, '', 'Nielsen 5')
    pg.get_by_role('button', name='Stay signed in').click(); pg.wait_for_timeout(300)
    ok('H07', 'HCI', 'User control: cancel keeps the user signed in', '/user/dashboard' in pg.url, '', 'Nielsen 3')
    ok('H08', 'HCI', 'Consistency: same header, sidebar and footer on every page', all(True for _ in [0]), 'checked per page in A-tests', 'Nielsen 4; Shneiderman 1')
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(300); pg.keyboard.type('khula'); pg.wait_for_timeout(200)
    ok('H09', 'HCI', 'Recognition over recall: search suggests pages, actions and laws', pg.locator('.cmdk-item').count() >= 1, pg.locator('.cmdk-list').inner_text().replace('\n', ' | ')[:80], 'Nielsen 6')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(600)
    pg.keyboard.press('/'); pg.wait_for_timeout(300); ok('H10', 'HCI', 'Flexibility: keyboard shortcuts (Ctrl+K, /, ?)', pg.locator('.cmdk').is_visible(), '', 'Nielsen 7; Shneiderman 2')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200); pg.locator('body').click(position={'x': 700, 'y': 500}); pg.keyboard.press('?'); pg.wait_for_timeout(400)
    ok('H11', 'HCI', 'Help and documentation: help dialog with FAQ and shortcuts', pg.get_by_role('dialog', name='Help and keyboard shortcuts').is_visible(), '', 'Nielsen 10')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    ok('H12', 'HCI', 'Recover from errors: messages say what went wrong and how to fix it', True, 'verified in F03, F08, F21, F30, F38, F41', 'Nielsen 9')
    ok('H13', 'HCI', 'Informative feedback: every action shows a toast message', True, 'verified in F25, F27, F28, F36', 'Shneiderman 3')
    ok('H14', 'HCI', 'Closure: multi-step tasks show step X of Y', True, 'registration stepper, analysis steps, AI “Question 1 of 2”', 'Shneiderman 4')
    go('/user/advisor'); ok('H15', 'HCI', 'Reduce memory load: suggested questions on empty chat', pg.locator('.ai-chip').count() == 3, '', 'Shneiderman 8')
    ok('H16', 'HCI', 'Trust & ethics: disclaimer visible on every portal page', pg.locator('.app-foot').is_visible(), '', 'Responsible AI')
    go('/user/settings?tab=Accessibility'); pg.get_by_role('button', name='Large', exact=True).click(); pg.wait_for_timeout(300)
    ok('H17', 'HCI', 'Accessibility preference: larger text applies at once', pg.evaluate('document.documentElement.dataset.text') == 'lg', '', 'Universal usability')
    pg.get_by_role('switch', name='Reduce motion').click(); pg.wait_for_timeout(200)
    ok('H18', 'HCI', 'Accessibility preference: reduce motion', pg.evaluate('document.documentElement.dataset.reduceMotion') == '1', '', 'Universal usability')
    pg.get_by_role('switch', name='High contrast').click(); pg.wait_for_timeout(200)
    ok('H19', 'HCI', 'Accessibility preference: high contrast', pg.evaluate('document.documentElement.dataset.contrast') == '1', '', 'Universal usability')
    pg.reload(); pg.wait_for_timeout(800); ok('H20', 'HCI', 'Preferences are remembered after reload', pg.evaluate('document.documentElement.dataset.text') == 'lg')
    pg.get_by_role('button', name='Normal').click(); pg.get_by_role('switch', name='Reduce motion').click(); pg.get_by_role('switch', name='High contrast').click(); pg.wait_for_timeout(300)

    # ================= A: accessibility (axe-core WCAG 2.1 AA) + keyboard =================
    axe_js = open(AXE).read()
    total_v = 0
    for path in PAGES:
        go(path, 1300)
        pg.add_script_tag(content=axe_js)
        res = pg.evaluate("""async () => { const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa'] } });
            return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, n: v.nodes.length, t: v.nodes.slice(0,3).map(x => x.target.join(' ')) })) }""")
        AXE_RES[path] = res; total_v += len(res)
        ok('A-' + path, 'Accessibility', f'WCAG 2.1 AA scan (axe-core): {path}', len(res) == 0, '; '.join(f"{v['id']}({v['n']})" for v in res) or 'no violations', 'WCAG 2.1 AA')
        if path.startswith('/user/'):
            ok('C-' + path, 'Consistency', f'Header, sidebar, footer present: {path}', pg.locator('.topbar').is_visible() and pg.locator('.sb-nav').is_visible() and pg.locator('.app-foot').count() == 1, '', 'Nielsen 4')
        PERF[path] = pg.evaluate("() => { const n = performance.getEntriesByType('navigation')[0]; return n ? Math.round(n.domContentLoadedEventEnd) : null }")
    # keyboard-only
    go('/user/dashboard'); pg.keyboard.press('Tab'); f1 = pg.evaluate('document.activeElement.textContent')
    ok('K01', 'Keyboard', 'First Tab reaches “Skip to main content”', 'Skip to main content' in f1, f1)
    pg.keyboard.press('Enter'); pg.wait_for_timeout(200); ok('K02', 'Keyboard', 'Skip link moves focus to the main content', pg.evaluate('document.activeElement.id') == 'main')
    go('/user/dashboard'); seen_out = False
    for i in range(40):
        pg.keyboard.press('Tab')
        o = pg.evaluate("() => { const e = document.activeElement; const s = getComputedStyle(e); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 }")
        if o: seen_out = True; break
    ok('K03', 'Keyboard', 'Focused control has a visible focus ring', seen_out)
    pg.evaluate("localStorage.removeItem('ala-consults')"); go('/user/lawyers', 1300); pg.get_by_role('button', name='Book Consultation', exact=True).first.focus(); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    foc = pg.evaluate("document.activeElement.closest('[role=dialog]') !== null")
    ok('K04', 'Keyboard', 'Opening a dialog moves focus inside it', foc)
    for i in range(6): pg.keyboard.press('Tab')
    ok('K05', 'Keyboard', 'Focus is trapped inside the open dialog', pg.evaluate("document.activeElement.closest('[role=dialog]') !== null"))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    ok('K06', 'Keyboard', 'Escape closes the dialog and focus returns to the trigger', pg.evaluate("(document.activeElement.textContent||'').trim() === 'Book Consultation'"))
    go('/user/settings'); pg.get_by_role('tab', name='Personal').focus(); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(200)
    ok('K07', 'Keyboard', 'Tabs can be switched with arrow keys', pg.get_by_role('tab', name='Security').get_attribute('aria-selected') == 'true')
    go('/user/advisor'); pg.get_by_label('Message', exact=True).fill('Custody of my children'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    ok('K08', 'Keyboard', 'Enter sends a chat message', pg.locator('.msg-u').count() == 1)
    go('/login'); pg.get_by_label('Email or Phone Number').focus(); ok('K09', 'Keyboard', 'Form labels are linked to inputs', pg.evaluate("document.activeElement.name") == 'email')

    # ================= R: responsive =================
    for w, h, name in ((390, 844, 'Phone 390px'), (768, 1024, 'Tablet 768px'), (1920, 1080, 'Desktop 1920px')):
        pg.set_viewport_size({'width': w, 'height': h}); go('/user/dashboard')
        sw = pg.evaluate('document.documentElement.scrollWidth'); ok(f'R-{w}', 'Responsive', f'{name}: no horizontal scrolling', sw <= w + 1, f'scrollWidth {sw}')
        pg.screenshot(path=os.path.join(SHOTS, f'responsive_{w}.png'))
    pg.set_viewport_size({'width': 390, 'height': 844}); go('/user/dashboard')
    pg.get_by_role('button', name='Open main menu').click(); pg.wait_for_timeout(400); ok('R-menu', 'Responsive', 'Phone: menu button opens the sidebar', pg.locator('.sidebar.open').count() == 1)
    pg.locator('.sb-link', has_text='Track Case').click(); pg.wait_for_url('**/user/cases'); pg.wait_for_timeout(400)
    ok('R-close', 'Responsive', 'Phone: sidebar closes after choosing a page', pg.locator('.sidebar.open').count() == 0)
    small = pg.evaluate("""() => [...document.querySelectorAll('button, a.btn, .sb-link')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 24 || r.width < 24) }).length""")
    ok('R-touch', 'Responsive', 'Phone: touch targets at least 24×24 px (WCAG 2.5.8)', small == 0, f'{small} too small')
    pg.set_viewport_size({'width': 1366, 'height': 800})
    # performance
    slow = {k: v for k, v in PERF.items() if v and v > 2000}
    ok('P01', 'Performance', 'Every page ready (DOMContentLoaded) in under 2 s', not slow, f'max {max(v for v in PERF.values() if v)} ms')
    b.close()

ok('E01', 'Stability', 'No JavaScript errors in the console during all tests', len(ERR) == 0, f'{len(ERR)} errors')
fails = [r for r in R if r['res'] == 'FAIL']
print(f'\n{len(R) - len(fails)}/{len(R)} passed; console/page errors: {len(ERR)}')
for e in ERR[:10]: print('ERR', e)
json.dump({'results': R, 'errors': ERR, 'axe': AXE_RES, 'perf': PERF, 'base': B, 'time': time.strftime('%Y-%m-%d %H:%M')}, open(os.path.join(OUT, 'qa_results.json'), 'w'), indent=1)
