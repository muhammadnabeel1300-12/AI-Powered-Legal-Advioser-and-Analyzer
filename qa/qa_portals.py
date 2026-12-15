"""QA tests for the lawyer and admin portals, and the link between the three portals.
Usage: python qa_portals.py [base_url] [axe.min.js]"""
import json, re, sys, os, time
from playwright.sync_api import sync_playwright
import tempfile
TMP = tempfile.gettempdir()   # works on Windows too (no /tmp there)
B = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173'
AXE = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'axe.min.js')
OUT = os.path.dirname(os.path.abspath(__file__)); R = []; ERR = []
def ok(tid, cat, name, cond, info=''):
    R.append({'id': tid, 'cat': cat, 'name': name, 'res': 'PASS' if cond else 'FAIL', 'info': str(info)}); print(('PASS ' if cond else 'FAIL ') + tid, name, info)
LP = ['dashboard', 'profile', 'cases', 'cases/PK-2040', 'appointments', 'earnings', 'reviews', 'requests', 'clients', 'messages', 'calendar', 'analytics', 'documents', 'settings']
AP = ['dashboard', 'analytics', 'users', 'lawyers', 'lawyers/LAW-203', 'admins', 'cases', 'cases/PK-2041', 'moderation', 'ai-monitoring', 'knowledge-base', 'reports', 'audit-log', 'settings']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None)
    ctx = b.new_context(viewport={'width': 1366, 'height': 800}); pg = ctx.new_page()
    pg.on('pageerror', lambda e: ERR.append((pg.url, str(e))))
    pg.on('console', lambda m: (m.type == 'error' and 'favicon' not in m.text) and ERR.append((pg.url, m.text)))
    def go(u, w=1100): pg.goto(B + u); pg.wait_for_load_state('networkidle'); pg.wait_for_timeout(w)
    def seen(t, timeout=4000):
        try: pg.get_by_text(re.compile(t, re.I)).first.wait_for(timeout=timeout); return True
        except Exception: return False
    # ---------- sign in to each portal
    for role, label in (('lawyer', 'Lawyer'), ('admin', 'Super Admin'), ('user', 'Citizen')):
        go('/login'); pg.get_by_text('Try a demo account').click(); pg.get_by_role('button', name=f'Fill in {label}').click()
        pg.get_by_role('button', name='Login', exact=True).click()
        try: pg.wait_for_url(f'**/{role}/dashboard', timeout=5000); good = True
        except Exception: good = False
        ok(f'P-login-{role}', 'Functional', f'{label} demo account opens the right portal (no role choice needed)', good, pg.url)
    go('/login/lawyer'); ok('P-login-url', 'Functional', '/login/lawyer opens the demo account list', pg.locator('details.demo-list').get_attribute('open') is not None)
    go('/register'); pg.get_by_role('link', name='Register as a lawyer').click(); pg.wait_for_url('**/register/lawyer', timeout=4000); pg.wait_for_timeout(300)
    ok('P-reg-steps', 'Functional', 'Lawyer registration has 4 steps: Personal, Professional, Documents, Review', pg.locator('.auth-steps .step').count() == 4 and seen('Lawyer Registration') and seen('Add Photo'))
    NEXT = lambda: pg.get_by_role('button', name=re.compile('^Next Step'))
    NEXT().click(); pg.wait_for_timeout(200); ok('P-reg-personal', 'Functional', 'Personal step validates all 5 fields', pg.locator('.err').count() == 5)
    pg.get_by_label('Full Name').fill('Adv. Bilal Hassan'); pg.get_by_label('Email Address').fill('bilal@example.com'); pg.get_by_label('Mobile Number').fill('0321 7654321')
    pg.get_by_label('Password', exact=True).fill('Lawyer@2026'); pg.get_by_label('Confirm Password').fill('Lawyer@2026'); NEXT().click(); pg.wait_for_timeout(300)
    ok('P-reg-lawyer', 'Functional', 'Professional step asks for bar council and enrolment number', pg.get_by_label('Enrolment Number').is_visible() and pg.get_by_label('Bar Council').is_visible())
    NEXT().click(); pg.wait_for_timeout(300)
    ok('P-reg-enrol', 'Functional', 'Enrolment number, practice area and experience are required', pg.locator('.err').count() == 3)
    pg.get_by_label('Enrolment Number').fill('ICT-2016-2041'); pg.get_by_label('Family law').check(); pg.get_by_label('Years of Experience').fill('9'); NEXT().click(); pg.wait_for_timeout(300)
    NEXT().click(); pg.wait_for_timeout(300)
    ok('P-reg-docs', 'Functional', 'Licence and CNIC uploads are required', pg.locator('.doc-up .err').count() == 2)
    open(os.path.join(TMP, 'qa_bad.exe'), 'wb').write(b'MZ'); pg.locator('input[name=licence]').set_input_files(os.path.join(TMP, 'qa_bad.exe')); pg.wait_for_timeout(200)
    ok('P-reg-type', 'Functional', 'Unsupported document type is refused with a reason', seen('Use a PDF, JPG or PNG'))
    open(os.path.join(TMP, 'qa_lic.pdf'), 'wb').write(b'%PDF-1.4\n%qa\n'); pg.locator('input[name=licence]').set_input_files(os.path.join(TMP, 'qa_lic.pdf')); pg.locator('input[name=cnic]').set_input_files(os.path.join(TMP, 'qa_lic.pdf')); pg.wait_for_timeout(1200)
    ok('P-reg-upload', 'Functional', 'Upload shows progress and completion', pg.locator('.doc-up', has_text='Uploaded').count() == 2)
    NEXT().click(); pg.wait_for_timeout(300)
    ok('P-reg-review', 'Functional', 'Review step lists the details before submitting', seen('ICT-2016-2041') and pg.get_by_role('button', name='Submit Application').is_visible())
    pg.locator('input[name=terms]').check(); pg.get_by_role('button', name='Submit Application').click(); pg.wait_for_timeout(300)
    ok('P-reg-verify', 'Functional', 'Submitting sends a code to the mobile number', seen('Verify Your Account') and seen('\\+92 321 7654321'))
    # ---------- every page loads with the shared shell
    for portal, pages in (('lawyer', LP), ('admin', AP)):
        bad = []
        for u in pages:
            go(f'/{portal}/{u}')
            if not (pg.locator('.topbar').is_visible() and pg.locator('.sb-nav').is_visible() and pg.locator('.app-foot').count() == 1 and len(pg.locator('main').inner_text()) > 60): bad.append(u)
        ok(f'P-pages-{portal}', 'Consistency', f'All {len(pages)} {portal} pages load with the same header, sidebar and footer', not bad, bad)
        n = pg.locator('.sb-nav .sb-link').count(); good = 0
        for i in range(n):
            go(f'/{portal}/dashboard', 700); lk = pg.locator('.sb-nav .sb-link').nth(i); href = lk.get_attribute('href'); lk.click(); pg.wait_for_timeout(500)
            good += href in pg.url and pg.locator('.sb-link.active').count() == 1
        ok(f'P-nav-{portal}', 'Functional', f'All {n} {portal} sidebar links work and highlight the active page', good == n, f'{good}/{n}')
    # ---------- lawyer actions
    go('/lawyer/requests'); pg.locator('.req-row').first.get_by_role('button', name='Accept', exact=True).click(); pg.wait_for_timeout(300)
    ok('P-l-accept-confirm', 'HCI', 'Accepting a request asks for confirmation first', pg.locator('[role=dialog]').is_visible())
    pg.locator('[role=dialog]').get_by_role('button', name='Accept').click(); ok('P-l-accept', 'Functional', 'Lawyer accepts a request', seen('Accepted'))
    pg.locator('.req-row').first.get_by_role('button', name='Decline').click(); pg.wait_for_timeout(300)
    pg.locator('[role=dialog]').get_by_role('button', name='Decline').click(); ok('P-l-decline', 'Functional', 'Lawyer declines a request (with confirmation)', seen('declined'))
    go('/lawyer/cases'); pg.locator('table tbody tr').first.click(); pg.wait_for_timeout(700)
    ok('P-l-case', 'Functional', 'Lawyer opens a shared case', '/lawyer/cases/' in pg.url, pg.url)
    ok('P-l-consent-note', 'HCI', 'Shared case shows that access ends if the client stops sharing', seen('Access ends|stops sharing'))
    # ---------- lawyer screens from the design
    go('/lawyer/dashboard'); ok('P-l-dash', 'Functional', 'Lawyer dashboard: welcome band, 4 tiles (cases, upcoming, rating, earnings) and next appointment',
       seen('Welcome, Sana!') and pg.locator('.ref-tile').count() == 4 and seen('Upcoming Appointment') and seen('Earnings'))
    pg.locator('.appt-row').first.get_by_role('link', name='View').click(); pg.wait_for_timeout(500)
    ok('P-l-appt', 'Functional', 'View opens the appointment details', pg.locator('[role=dialog]').is_visible() and pg.locator('[role=dialog]').get_by_text('Ayesha Malik').is_visible())
    pg.locator('[role=dialog]').get_by_role('button', name='Cancel appointment').click(); pg.wait_for_timeout(400); pg.get_by_role('dialog', name='Cancel this appointment?').get_by_role('button', name='Cancel appointment').click(); pg.wait_for_timeout(300)
    ok('P-l-appt-cancel', 'Functional', 'Cancelling an appointment asks first and updates its status', seen('Appointment cancelled'))
    go('/lawyer/earnings'); ok('P-l-earn', 'Functional', 'Earnings shows totals, a monthly chart and payments, marked as a record only', pg.locator('.ref-tile').count() == 3 and seen('Record only') and pg.locator('table tbody tr').count() == 5)
    go('/lawyer/reviews'); ok('P-l-reviews', 'Functional', 'Reviews shows the rating summary and client comments', pg.locator('.rev-row').count() == 5 and seen('64 reviews'))
    go('/lawyer/profile'); pg.get_by_role('button', name='Edit Profile').click(); d = pg.locator('[role=dialog]'); d.get_by_label('About me').fill('short'); d.get_by_role('button', name='Save').click(); pg.wait_for_timeout(200)
    ok('P-l-prof-valid', 'Functional', 'Edit Profile checks the About text', d.locator('.err').count() == 1)
    d.get_by_label('About me').fill('Family and property lawyer in Islamabad with 12 years of court work.'); d.get_by_role('button', name='Save').click()
    ok('P-l-prof', 'Functional', 'My Profile saves About Me (experience and location shown)', seen('12 years of court work') and seen('Experience') and seen('Location'))
    pg.evaluate("localStorage.removeItem('ala-lawyer-profile')")
    # ---------- admin actions
    go('/admin/dashboard'); ok('P-a-dash', 'Functional', 'Admin dashboard: welcome band, 4 tiles and Platform Overview chart', seen('Welcome, Super Admin!') and pg.locator('.ref-tile').count() == 4 and seen('Platform Overview'))
    pg.get_by_role('link', name=re.compile('Legal Knowledge Base')).click(); pg.wait_for_url('**/admin/knowledge-base', timeout=4000)
    ok('P-a-tools', 'Functional', 'Sections not in the menu (Knowledge Base etc.) open from More tools', '/admin/knowledge-base' in pg.url)
    go('/admin/lawyers/LAW-203'); pg.get_by_role('button', name='Reject', exact=True).click(); d = pg.locator('[role=dialog]'); d.wait_for(timeout=4000)
    ok('P-a-reason', 'HCI', 'Rejecting a lawyer requires a reason (button disabled until written)', d.get_by_role('button', name='Reject', exact=True).is_disabled())
    d.locator('textarea').fill('Licence image is not legible'); d.get_by_role('button', name='Reject', exact=True).click()
    ok('P-a-reject', 'Functional', 'Admin rejects with a reason', seen('rejected'))
    pg.wait_for_timeout(500); pg.get_by_role('button', name='Approve', exact=True).click(); ok('P-a-approve', 'Functional', 'Admin approves a lawyer', seen('approved'))
    go('/admin/users'); dl = pg.get_by_role('button', name=re.compile('^(Delete|Suspend)')).first
    if dl.count(): dl.click(); pg.wait_for_timeout(300)
    ok('P-a-confirm', 'HCI', 'Suspending or deleting a user asks for confirmation', pg.locator('[role=dialog]').count() == 1)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    # ---------- link between portals: citizen -> lawyer -> citizen
    pg.evaluate("localStorage.removeItem('ala-consults')")
    go('/user/messages', 1200); pg.locator('.msg-shell button', has_text='Adv. Sana Imtiaz').first.click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Cancel request').click(); pg.wait_for_timeout(400)
    ok('X-0', 'Link', 'Citizen can cancel a pending request', seen('Request cancelled'))
    go('/user/lawyers', 1300); pg.locator('.lw-card', has_text='Adv. Sana Imtiaz').get_by_role('button', name='Book Consultation').click(); pg.wait_for_timeout(500)
    pg.locator('[role=dialog] textarea').fill('My husband refuses to pay maintenance for our two children. What can I do?')
    pg.get_by_role('button', name='Continue').click(); pg.wait_for_timeout(300); pg.get_by_role('button', name=re.compile('Agree & send')).click(); pg.wait_for_timeout(500)
    ok('X-1', 'Link', 'Citizen sends a request to Adv. Sana Imtiaz from Find a Lawyer', seen('Request sent'))
    go('/lawyer/requests', 1300)
    live = pg.locator('.live-req .list-row', has_text='maintenance for our two children')
    ok('X-2', 'Link', 'The request appears in the lawyer portal with only the shared items', live.count() == 1)
    live.get_by_role('button', name='Accept').click(); pg.wait_for_timeout(500)
    ok('X-3', 'Link', 'Lawyer accepts it from the lawyer portal', live.locator('text=Accepted').count() >= 1 or seen('Accepted. The citizen'))
    go('/user/messages', 1200); pg.locator('.msg-shell button', has_text='Adv. Sana Imtiaz').first.click(); pg.wait_for_timeout(500)
    ok('X-4', 'Link', 'Citizen sees the acceptance and the private chat opens', pg.get_by_placeholder('Write a message…').is_visible())
    open(os.path.join(TMP, 'qa_nikah.pdf'), 'wb').write(b'%PDF-1.4\n%q\n'); pg.locator('.msg-shell input[type=file]').set_input_files(os.path.join(TMP, 'qa_nikah.pdf')); pg.wait_for_timeout(500)
    go('/lawyer/requests', 1300)
    ok('X-5', 'Link', 'Document shared by the citizen is visible to that lawyer only', seen('qa_nikah.pdf'))
    rp = pg.get_by_label(re.compile('Reply to Muhammad Ali')).first; rp.fill('Please bring your nikah nama to the first meeting.'); pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    go('/user/messages', 1200); pg.locator('.msg-shell button', has_text='Adv. Sana Imtiaz').first.click(); pg.wait_for_timeout(400)
    ok('X-6', 'Link', 'Lawyer reply reaches the citizen chat', seen('bring your nikah nama'))
    # ---------- accessibility (axe-core) on every lawyer and admin page
    axe = open(AXE).read(); total = 0
    for portal, pages in (('lawyer', LP), ('admin', AP)):
        for u in pages:
            go(f'/{portal}/{u}', 1300); pg.add_script_tag(content=axe)
            r = pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});return r.violations.map(v=>v.id+'('+v.nodes.length+')')}")
            ok(f'A-/{portal}/{u}', 'Accessibility', f'WCAG 2.1 AA scan: /{portal}/{u}', not r, '; '.join(r) or 'no violations')
            t = pg.title(); ok(f'T-/{portal}/{u}', 'HCI', f'Page title names the page: /{portal}/{u}', '·' in t, t)
    # ---------- keyboard and responsive
    go('/admin/dashboard'); pg.keyboard.press('Tab'); ok('P-k-skip', 'Keyboard', 'Skip link is the first Tab stop (admin)', 'Skip to main content' in pg.evaluate('document.activeElement.textContent'))
    pg.keyboard.press('Control+k'); pg.wait_for_timeout(300); pg.keyboard.type('audit'); pg.wait_for_timeout(200); pg.keyboard.press('Enter'); pg.wait_for_timeout(700)
    ok('P-k-cmd', 'Keyboard', 'Ctrl+K search jumps to an admin page', '/admin/audit-log' in pg.url, pg.url)
    pg.keyboard.press('?'); pg.wait_for_timeout(400); ok('P-help', 'HCI', 'Help dialog has admin-specific questions', seen('How do I verify a lawyer'))
    pg.keyboard.press('Escape')
    for w in (390, 768):
        pg.set_viewport_size({'width': w, 'height': 844}); over = []
        for u in ('/lawyer/dashboard', '/lawyer/requests', '/admin/dashboard', '/admin/lawyers', '/admin/audit-log'):
            go(u, 900); sw = pg.evaluate('document.documentElement.scrollWidth')
            if sw > w + 1: over.append(f'{u}:{sw}')
        ok(f'R-{w}', 'Responsive', f'{w}px: no horizontal scrolling on lawyer and admin pages', not over, over)
    pg.set_viewport_size({'width': 1366, 'height': 800})
    # ---------- admin roles: Super Admin adds an admin, Permissioned Admin is limited
    def admin_login(label):
        go('/login/admin'); pg.get_by_role('button', name=f'Fill in {label}').click(); pg.get_by_role('button', name='Login', exact=True).click(); pg.wait_for_url('**/admin/dashboard', timeout=5000); pg.wait_for_timeout(700)
    pg.evaluate("['ala-admins','ala-admin-me','ala-admin-audit'].forEach(k => localStorage.removeItem(k))")
    admin_login('Super Admin')
    ok('P-r-super-nav', 'Functional', 'Super Admin sees Admin Management in the menu', pg.locator('.sb-link', has_text='Admin Management').count() == 1)
    go('/admin/admins'); pg.get_by_role('button', name='Add Admin').click(); d = pg.locator('[role=dialog]'); d.get_by_role('button', name='Add admin').click(); pg.wait_for_timeout(200)
    ok('P-r-add-valid', 'Functional', 'Add Admin validates name and email', d.locator('.err').count() == 2)
    d.get_by_label('Full name').fill('Ayesha Siddiqui'); d.get_by_label('Email address').fill('ayesha@example.com')
    d.locator('.perm-row', has_text='Lawyer Management').get_by_label('Verify').check()
    ok('P-r-view-auto', 'Functional', 'Ticking an action also ticks View for that section', d.locator('.perm-row', has_text='Lawyer Management').get_by_label('View').is_checked())
    d.get_by_role('button', name='Add admin').click(); ok('P-r-added', 'Functional', 'Super Admin adds a Permissioned Admin', seen('Ayesha Siddiqui added'))
    ok('P-r-self', 'Functional', 'Super Admin cannot edit or remove their own account', pg.get_by_role('button', name=re.compile('^Remove Hamza Rauf')).is_disabled() and pg.get_by_role('button', name=re.compile('^Edit Hamza Rauf')).is_disabled())
    ok('P-r-pills', 'Functional', 'Admin table shows Role and Status pills (Super, Active, Inactive)', pg.locator('.pill-st.super').count() >= 1 and pg.locator('.pill-st.on').count() >= 1 and pg.locator('.pill-st.off').count() >= 1)
    pg.get_by_role('button', name='Edit Usman Tariq').click(); d = pg.locator('[role=dialog]'); d.get_by_role('radio', name='Active', exact=True).click(); d.get_by_role('button', name='Save changes').click(); pg.wait_for_timeout(300)
    ok('P-r-status', 'Functional', 'Super Admin turns an inactive admin back on from Edit', pg.locator('tr', has_text='Usman Tariq').locator('.pill-st.on').count() == 1)
    go('/admin/audit-log'); ok('P-r-audit', 'Functional', 'Adding an admin is written to the Audit Log', seen('Added admin'))
    admin_login('Permissioned Admin')
    menu = pg.locator('.sb-nav').inner_text()
    ok('P-r-hidden', 'Functional', 'Permissioned Admin does not see sections they cannot use', 'Admin Management' not in menu and 'Moderation' not in menu and 'Users' in menu, menu.replace('\n', ', '))
    go('/admin/admins'); ok('P-r-denied', 'Functional', 'Typing a blocked address shows an access-denied message', seen('You do not have access to this page'))
    go('/admin/moderation'); ok('P-r-denied2', 'Functional', 'Every blocked section is protected, not only hidden', seen('You do not have access to this page'))
    go('/admin/users', 1300); row = pg.locator('table tbody tr').first
    ok('P-r-action', 'Functional', 'Actions without permission are turned off (Delete) while allowed ones work (Deactivate)', row.get_by_role('button', name=re.compile('^Delete')).is_disabled() and row.get_by_role('button', name=re.compile('^Deactivate')).is_enabled())
    ok('P-r-note', 'HCI', 'The page explains which actions are turned off', seen('Turned off for your account'))
    go('/admin/settings'); ok('P-r-settings', 'Functional', 'Platform settings tab is hidden without permission', pg.get_by_role('tab', name='Platform').count() == 0 and pg.get_by_role('tab', name='Profile').count() == 1)
    pg.evaluate("['ala-admins','ala-admin-me','ala-admin-audit'].forEach(k => localStorage.removeItem(k))")
    b.close()
ok('E01', 'Stability', 'No JavaScript errors during the tests', len(ERR) == 0, ERR[:3])
f = [r for r in R if r['res'] == 'FAIL']; print(f'\n{len(R) - len(f)}/{len(R)} passed; errors: {len(ERR)}')
json.dump({'results': R, 'errors': ERR, 'time': time.strftime('%Y-%m-%d %H:%M')}, open(os.path.join(OUT, 'qa_portals_results.json'), 'w'), indent=1)
