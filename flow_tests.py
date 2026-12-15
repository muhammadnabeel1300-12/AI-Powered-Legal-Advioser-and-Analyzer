"""End-to-end flow tests for the green-theme front-end prototype."""
import json,re
from playwright.sync_api import sync_playwright, expect
B='http://localhost:4173'
R=[];ERR=[]
def ok(name,cond,info=''): R.append((name,'PASS' if cond else 'FAIL',info));print(('PASS ' if cond else 'FAIL ')+name,info)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1366,'height':800})
    pg=ctx.new_page()
    pg.on('pageerror',lambda e:ERR.append((pg.url,str(e))))
    pg.on('console',lambda m:(m.type=='error' and 'favicon' not in m.text) and ERR.append((pg.url,m.text)))
    def go(path): pg.goto(B+path);pg.wait_for_load_state('networkidle');pg.wait_for_timeout(1000)
    def toast_has(t):
        try: pg.get_by_text(re.compile(t,re.I)).first.wait_for(timeout=4000);return True
        except Exception: return False
    # ---- 1 Auth
    go('/');ok('Root redirects to login','/login' in pg.url,pg.url)
    for role,k in (('Citizen','user'),('Lawyer','lawyer'),('Admin','admin')):
        go('/login');pg.get_by_role('radio',name=role).click();pg.get_by_role('button',name=re.compile('^Sign in')).click()
        pg.wait_for_url(f'**/{k}/dashboard',timeout=5000);ok(f'Login as {role} opens {k} dashboard',pg.url.endswith(f'/{k}/dashboard'))
    go('/login');pg.get_by_role('link',name=re.compile('Forgot password')).click();pg.wait_for_url('**/forgot-password');ok('Forgot password link',True)
    pg.locator('input[type=email]').fill('ali@example.com');pg.get_by_role('button',name=re.compile('reset',re.I)).click()
    ok('Password reset request confirmation',toast_has('sent|check your|reset link'))
    go('/login/user');pg.get_by_role('link',name=re.compile('Create a citizen account')).click();pg.wait_for_url('**/register/user');pg.wait_for_timeout(900)
    inputs=pg.locator('form input:visible');vals=['Muhammad Ali','ali@example.com','03001234567','Secret123!']
    for i in range(inputs.count()): inputs.nth(i).fill(vals[i])
    pg.get_by_role('button',name='Continue').click();pg.wait_for_timeout(700)
    ok('Registration shows email verification step',pg.get_by_text('Check your inbox').is_visible())
    pg.get_by_role('button',name='Finish').click();pg.wait_for_timeout(900);ok('Citizen registration completes and returns to login','/login/user' in pg.url,pg.url)
    go('/register/lawyer');ok('Lawyer registration page loads',pg.get_by_text('Join as an advocate').is_visible())
    inputs=pg.locator('form input:visible')
    for i in range(inputs.count()): inputs.nth(i).fill(['Sana Imtiaz','sana@example.com','03001112233','Secret123!'][i])
    pg.get_by_role('button',name='Continue').click();pg.wait_for_timeout(600)
    pg.locator('form input:visible').first.fill('ENROL-0000');pg.locator('input[type=file]').set_input_files('/tmp/test_rent.pdf') if open('/tmp/test_rent.pdf','wb').write(b'%PDF-1.4\n') else None
    pg.get_by_role('button',name='Continue').click();pg.wait_for_timeout(600);ok('Lawyer registration reaches review step',pg.get_by_text('Ready for verification').is_visible())
    pg.get_by_role('button',name='Submit application').click();ok('Lawyer application submitted (pending verification)',toast_has('pending admin verification'))
    # ---- 2 Citizen dashboard (reference design)
    go('/user/dashboard')
    for t in ('Welcome Back, Citizen!','My Cases','Available Lawyers','Legal Articles','Resolved Cases','Quick Actions','Recent Activities','Justice for All'):
        ok(f'Dashboard shows "{t}"',pg.get_by_text(t,exact=False).first.is_visible())
    ok('Header brand text',pg.get_by_text('Assistance Platform for Pakistan').first.is_visible())
    ok('Header user name',pg.locator('.tb-user').get_by_text('Muhammad Ali').is_visible())
    nav=['Dashboard','Ask AI Assistant','My Cases','Find a Lawyer','Legal Documents','Notifications','Profile']
    ok('Sidebar items match reference',[x.strip() for x in pg.locator('.sb-link .txt').all_inner_texts()]==nav,str(pg.locator('.sb-link .txt').all_inner_texts()))
    exp={'Ask AI Assistant':'/user/advisor','My Cases':'/user/cases','Find a Lawyer':'/user/lawyers','Legal Documents':'/user/documents','Notifications':'/user/notifications','Profile':'/user/settings','Dashboard':'/user/dashboard'}
    for lab,u in exp.items():
        pg.locator('.sb-link',has_text=lab).click();pg.wait_for_url('**'+u,timeout=4000);pg.wait_for_timeout(300)
        ok(f'Sidebar "{lab}" navigates and is active',pg.locator('.sb-link.active .txt').inner_text().strip()==lab)
    go('/user/dashboard')
    for lab,u in (('Ask AI Assistant','/user/advisor'),('Find a Lawyer','/user/lawyers'),('View Laws','/user/laws'),('Upload Document','/user/analyzer')):
        go('/user/dashboard');pg.locator('.qa',has_text=lab).click();pg.wait_for_url('**'+u,timeout=4000);ok(f'Quick action "{lab}"',True)
    go('/user/dashboard');pg.locator('.dash-hero a.btn').click();pg.wait_for_url('**/user/advisor');ok('Hero "Ask AI Assistant" button',True)
    for lab,u in (('My Cases','/user/cases'),('Available Lawyers','/user/lawyers'),('Legal Articles','/user/laws')):
        go('/user/dashboard');pg.locator('.dash-stat',has_text=lab).click();pg.wait_for_url('**'+u);ok(f'Stat card "{lab}" link',True)
    go('/user/dashboard');pg.get_by_role('link',name=re.compile('View All')).click();pg.wait_for_url('**/user/notifications');ok('Recent activities "View All"',True)
    go('/user/dashboard');pg.locator('.act-row',has_text='Your case has been updated').click();pg.wait_for_url('**/user/cases/PK-2041');ok('Activity item opens case detail',True)
    # header: bell + user menu + search
    go('/user/dashboard');pg.get_by_role('button',name='Notifications').click();ok('Bell opens notification menu',pg.get_by_text('Mark all read').is_visible())
    pg.get_by_text('Mark all read').click();pg.wait_for_timeout(200);ok('Mark all read clears red dot',pg.locator('.topbar .dot').count()==0)
    pg.keyboard.press('Escape');pg.mouse.click(700,400)
    pg.locator('.tb-user').click();ok('User menu opens',pg.get_by_role('button',name='Log out').first.is_visible())
    pg.get_by_role('button',name='Log out').first.click();pg.wait_for_url('**/login');ok('Log out returns to login',True)
    go('/user/dashboard');pg.locator('.tb-search').click();pg.wait_for_timeout(300);ok('Search opens command palette',pg.locator('.cmdk, [role=dialog]').first.is_visible())
    pg.keyboard.type('lawyer');pg.wait_for_timeout(200);pg.keyboard.press('Enter');pg.wait_for_timeout(500);ok('Command palette navigates','/lawyer' in pg.url,pg.url)
    # ---- 3 AI assistant flow
    go('/user/advisor');box=pg.locator('textarea, input[aria-label*="Describe" i], input[placeholder*="Describe" i]').first
    box.fill('My landlord told me to leave my shop in a week');pg.get_by_role('button',name='Send').click()
    asked=0
    for i in range(6):
        pg.wait_for_timeout(1700)
        chips=pg.locator('.msg-a .chip')
        if chips.count(): chips.first.click();asked+=1
        else: break
    pg.wait_for_timeout(4500)
    ok('AI flow asks follow-up questions',asked>=1,f'{asked} answered')
    ok('AI flow shows cited guidance',pg.locator('.src-tag').count()>0,f'{pg.locator(".src-tag").count()} source tags')
    if pg.locator('.src-tag').count(): pg.locator('.src-tag').first.click();pg.wait_for_timeout(400);ok('Citation tag opens source',pg.locator('[role=dialog], .drawer').first.is_visible());pg.keyboard.press('Escape');pg.wait_for_timeout(500);ok('Escape closes source drawer',pg.locator('.drawer-ov').count()==0)
    ok('Disclaimer shown',pg.get_by_text(re.compile('does not replace a qualified lawyer',re.I)).first.is_visible())
    pg.get_by_role('button',name='Find a lawyer').first.click();pg.wait_for_url('**/user/lawyers');ok('"Find a lawyer" from AI answer',True)
    # ---- 4 Lawyer search & consultation with consent
    go('/user/lawyers');cards=pg.locator('.card:has-text("View profile")').count();ok('Lawyer directory lists lawyers',cards>0,f'{cards}')
    pg.get_by_role('button',name='View profile').first.click();pg.wait_for_url(re.compile('/user/lawyers/LAW-'));pg.wait_for_timeout(900);ok('View profile opens public profile',True)
    pg.wait_for_timeout(900);pg.get_by_role('button',name='Request consultation').click();pg.wait_for_timeout(800)
    pg.get_by_role('button',name='Continue').click();pg.wait_for_timeout(300)
    ok('Consent step shown before sending',pg.get_by_text(re.compile('share',re.I)).first.is_visible())
    pg.get_by_role('button',name=re.compile('Agree & send')).click();ok('Consultation request sent',toast_has('Request sent'))
    # ---- 5 Documents
    go('/user/analyzer');ok('Document analyzer upload area',pg.get_by_text(re.compile('Drag',re.I)).first.is_visible())
    fi=pg.locator('input[type=file]')
    if fi.count():
        open('/tmp/test_rent.pdf','wb').write(b'%PDF-1.4\n%test\n');fi.first.set_input_files('/tmp/test_rent.pdf');pg.wait_for_timeout(3500)
        ok('Uploading a PDF shows analysis',pg.get_by_text(re.compile('clause|analy',re.I)).first.is_visible())
    go('/user/documents');ok('Legal Documents page lists files',pg.get_by_text('Rent_Agreement_2024.pdf').first.is_visible())
    # ---- 6 Cases
    go('/user/cases');pg.get_by_role('button',name='New case').click();pg.wait_for_timeout(300)
    pg.get_by_role('button',name=re.compile('Create & continue')).click();pg.wait_for_url('**/user/advisor');ok('New case flow opens AI assistant',True)
    go('/user/cases/PK-2041');ok('Case detail shows timeline',pg.get_by_text(re.compile('Case progress|timeline',re.I)).first.is_visible())
    m=pg.get_by_placeholder('Write a message…')
    if m.count(): m.fill('Test message from flow test');m.press('Enter');ok('Case message sends',pg.get_by_text('Test message from flow test').is_visible())
    pg.get_by_role('button',name='Stop sharing').click();pg.wait_for_timeout(300)
    dlg=pg.locator('[role=dialog]');dlg.get_by_role('button').last.click();pg.wait_for_timeout(400)
    ok('Stop sharing revokes consent',pg.get_by_text(re.compile('Sharing is off',re.I)).is_visible())
    # ---- 7 Notifications / laws / profile
    go('/user/notifications');ok('Notifications page lists items',pg.locator('.act-row').count()>0)
    pg.get_by_role('button',name='Mark all as read').click();ok('Mark all as read',toast_has('marked as read'))
    go('/user/laws');n0=pg.locator('.card.hover').count();pg.get_by_role('button',name='Family',exact=True).click();n1=pg.locator('.card.hover').count()
    ok('View Laws filter by area',n0>0 and 0<n1<=n0,f'{n0}->{n1}')
    pg.locator('.card.hover').first.click();ok('Law detail modal',pg.locator('[role=dialog]').is_visible());pg.keyboard.press('Escape')
    pg.get_by_label('Search laws',exact=True).fill('zzzz');ok('Law search empty state',pg.get_by_text('No laws found').is_visible())
    go('/user/settings');ok('Profile page loads',pg.locator('.content').inner_text().strip()!='')
    go('/user/messages');ok('Messages page loads',pg.get_by_text('Messages').first.is_visible())
    # ---- 8 Lawyer portal
    go('/lawyer/dashboard');ok('Lawyer dashboard (green shell)',pg.locator('.sb-link.active').count()==1 and pg.locator('.sb-justice').is_visible())
    go('/lawyer/requests');pg.get_by_role('button',name='Accept',exact=True).first.click();pg.wait_for_timeout(300)
    d=pg.locator('[role=dialog]')
    if d.count(): d.get_by_role('button').last.click()
    ok('Lawyer accepts a request',toast_has('accept|scheduled|confirmed'))
    pg.get_by_role('button',name='Decline').first.click();pg.wait_for_timeout(300)
    d=pg.locator('[role=dialog]');ta=d.locator('textarea,input')
    if ta.count(): ta.first.fill('Not my area of practice')
    d.get_by_role('button').last.click();ok('Lawyer declines a request',toast_has('declin'))
    go('/lawyer/cases');pg.locator('table tbody tr').first.click() if pg.locator('table tbody tr').count() else None;pg.wait_for_timeout(500)
    ok('Lawyer opens a shared case','/lawyer/cases/' in pg.url,pg.url)
    for u in ('profile','calendar','clients','analytics','documents','settings'):
        go('/lawyer/'+u);ok(f'Lawyer page /{u} loads',len(pg.locator('.content').inner_text())>50)
    # ---- 9 Admin portal
    go('/admin/lawyers');pg.get_by_role('button',name='Review').first.click();pg.wait_for_url(re.compile('/admin/lawyers/LAW-'));pg.wait_for_timeout(1000);ok('Admin opens verification detail',True)
    pg.get_by_role('button',name='Reject',exact=True).click();d=pg.locator('[role=dialog]');d.wait_for(timeout=5000)
    ok('Reject needs a reason (button disabled)',d.get_by_role('button',name='Reject',exact=True).is_disabled())
    d.locator('textarea').fill('Licence image is not legible');d.get_by_role('button',name='Reject',exact=True).click();ok('Admin rejects with reason',toast_has('rejected'))
    pg.wait_for_timeout(600);pg.get_by_role('button',name='Approve',exact=True).click();ok('Admin approves lawyer',toast_has('approved'))
    for u in ('dashboard','users','cases','moderation','ai-monitoring','knowledge-base','reports','audit-log','settings','analytics'):
        go('/admin/'+u);ok(f'Admin page /{u} loads',len(pg.locator('.content').inner_text())>50)
    # ---- 10 Responsive
    pg.set_viewport_size({'width':390,'height':844});go('/user/dashboard')
    ok('Mobile: sidebar hidden',not pg.locator('.sidebar').is_visible() or pg.locator('.sidebar').bounding_box()['x']<0)
    pg.get_by_role('button',name='Open menu').click();pg.wait_for_timeout(400);ok('Mobile: menu opens sidebar',pg.locator('.sidebar.open').count()==1)
    pg.locator('.sb-link',has_text='My Cases').click();pg.wait_for_url('**/user/cases');ok('Mobile: sidebar navigation',True)
    b.close()
fails=[r for r in R if r[1]=='FAIL']
print(f'\n{len(R)-len(fails)}/{len(R)} passed; console/page errors: {len(ERR)}')
for e in ERR[:10]: print('ERR',e)
json.dump({'results':R,'errors':ERR},open('results.json','w'),indent=1)
