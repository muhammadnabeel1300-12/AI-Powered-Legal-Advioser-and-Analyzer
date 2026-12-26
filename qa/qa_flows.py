"""Main flows in a real browser: sign-up, login by role, case, upload, lawyer approval, consultation, chat, notes.

Needs an API on a THROWAWAY database (never the real one: the accounts and the law it adds are not removed), with
DEV_EXPOSE_CODES=true and a QA Super Admin: python -m scripts.qa_fixture super-admin --email qa.super.1@example.com --password Qa@test2026
Usage: python qa/qa_flows.py http://localhost:5180 <folder for screenshots>
"""
import sys, re, time, os
from playwright.sync_api import sync_playwright
B=sys.argv[1]; S=sys.argv[2]; PW='Qa@test2026'; bad=[]
pdf=os.path.join(S,'rent-agreement.pdf')
open(pdf,'wb').write(b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF")
n=[0,0]
def ok(name,c,info=''):
    n[0 if c else 1]+=1; print(('PASS ' if c else 'FAIL ')+name, '' if c else str(info)[:400], flush=True)
def step(name,f):
    try: r=f(); ok(name, r is not False, r)
    except Exception as e: ok(name, False, str(e).replace('\n',' '))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or 'C:/Program Files/Google/Chrome/Application/chrome.exe')
    def person(tag):
        c=b.new_context(viewport={'width':1360,'height':900},accept_downloads=True); g=c.new_page(); g.set_default_timeout(6000)
        g.on('pageerror',lambda e:bad.append((tag,g.url,str(e)[:300])))
        g.on('console',lambda m:bad.append((tag,g.url,m.text[:300])) if m.type=='error' and '401' not in m.text else None)
        g.on('response',lambda r:bad.append((tag,g.url,f'{r.status} {r.request.method} {r.url}')) if '/api/' in r.url and r.status>=400 and r.status!=401 else None)
        return g
    see=lambda g,t:g.get_by_text(t).first.wait_for()
    def go(g,u): g.goto(B+u,wait_until='domcontentloaded'); g.locator('h1,h2').first.wait_for(); g.wait_for_timeout(250)
    def login(g,u,ident):
        go(g,u); g.fill('[name=email]',ident); g.fill('[name=password]',PW); g.locator('button[type=submit]').click()
    cit,law,adm=person('citizen'),person('lawyer'),person('admin')
    # citizen
    def reg():
        go(cit,'/register/user')
        for k,v in dict(name='Hina Test',email='qa.cit@example.com',phone='03331234567',password=PW,confirm=PW).items(): cit.fill(f'[name={k}]',v)
        for c in cit.locator('input[type=checkbox]').all(): c.check(force=True)
        cit.locator('button[type=submit]').click(); see(cit,re.compile('success|created',re.I))
    step('citizen registers',reg)
    def li(): login(cit,'/login','QA.Cit@example.com'); cit.wait_for_url('**/user/dashboard')
    step('citizen logs in (email in capitals)',li)
    def newcase():
        go(cit,'/user/cases'); cit.get_by_role('button',name='New case').first.click()
        i=cit.locator('[role=dialog]'); i.locator('input').first.fill('Landlord keeps my deposit'); i.locator('textarea').fill('I left the flat in October and the deposit was not returned.')
        i.get_by_role('button',name='Create case').click(); cit.wait_for_url('**/user/cases/PK-*'); see(cit,'Landlord keeps my deposit'); cit.wait_for_timeout(700)
        step.case=cit.url.split('/')[-1]
    step('citizen creates a case',newcase)
    def chk():
        cit.get_by_label('Add a document to the checklist').fill('Rent receipts'); cit.get_by_role('button',name='Add',exact=True).click()
        cit.get_by_role('checkbox',name='Rent receipts').click(); cit.wait_for_timeout(500); cit.reload(); assert cit.get_by_role('checkbox',name='Rent receipts').get_attribute('aria-checked')=='true'
    step('case checklist is saved',chk)
    def up():
        go(cit,'/user/documents'); cit.locator('input[type=file]').first.set_input_files(pdf); see(cit,'rent-agreement.pdf'); cit.reload(); see(cit,'rent-agreement.pdf')
        with cit.expect_download() as d: cit.get_by_role('button',name=re.compile('Download')).first.click()
        assert open(d.value.path(),'rb').read()==open(pdf,'rb').read()
    step('document upload, reload, identical download',up)
    # lawyer
    def lreg():
        go(law,'/register/lawyer')
        for k,v in dict(name='Adv. QA Lawyer',email='qa.law@example.com',phone='03441234567',password=PW,confirm=PW).items(): law.fill(f'[name={k}]',v)
        nx=law.locator('button[type=submit]'); nx.click(); law.fill('[name=enrol]','PB-QA-1')
        for s in law.locator('select').all():
            if s.input_value()=='': s.select_option(index=1)
        for i in law.locator('form input:not([type=file]):not([type=checkbox]):not([type=radio])').all():
            if not i.input_value(): i.fill('5')
        law.locator('[name=areas]').first.check(force=True); law.locator('[name=areas]').last.check(force=True); nx.click(); law.locator('input[type=file]').first.wait_for(state='attached')
        law.locator('[name=licence]').set_input_files(pdf); law.locator('[name=cnic]').set_input_files(pdf)
        law.wait_for_timeout(1500); nx.click(); law.wait_for_timeout(400)
        for c in law.locator('input[type=checkbox]').all(): c.check(force=True)
        nx.click(); law.locator('.otp').wait_for()
    step('lawyer registers with documents',lreg)
    law.screenshot(path=S+'/law_reg.png')
    def otp():
        code=re.search(r'\b(\d{6})\b',law.inner_text('body')).group(1)
        law.locator('.otp input').first.click(); law.keyboard.type(code); law.wait_for_timeout(300)
        if law.locator('.otp').count(): law.locator('button[type=submit]').click()
        law.wait_for_timeout(1500); login(law,'/login','qa.law@example.com'); law.wait_for_url('**/lawyer/dashboard')
    step('lawyer verifies code and logs in',otp)
    # admin
    def al(): login(adm,'/admin/login','qa.super.1@example.com'); adm.wait_for_url('**/admin/dashboard')
    step('admin logs in on own page',al)
    def appr():
        go(adm,'/admin/lawyers'); see(adm,'QA Lawyer'); adm.get_by_role('button',name=re.compile('^(View|Review)')).first.click(); adm.wait_for_url('**/admin/lawyers/*')
        see(adm,'Licence information'); adm.get_by_role('button',name='Approve').click(); see(adm,'Lawyer approved'); adm.wait_for_timeout(600); assert adm.get_by_role('button',name='Approve').is_disabled()
    step('admin approves lawyer',appr); adm.screenshot(path=S+'/adm_law.png',full_page=True)
    def editl():
        adm.get_by_role('button',name='Edit info').click(); adm.get_by_label('Consultation fee (Rs)').fill('2750'); adm.get_by_role('button',name='Save changes').click(); see(adm,re.compile('2,750'))
    step('admin edits listing',editl)
    def kb():
        go(adm,'/admin/knowledge-base'); adm.get_by_role('button',name='Add source').first.click(); d=adm.locator('[role=dialog]')
        d.locator('input').nth(0).fill('QA Sample Tenancy Act'); d.locator('input').nth(1).fill('2009'); d.locator('input[type=url]').fill('https://pakistancode.gov.pk/qa'); d.locator('button[type=submit]').click()
        see(adm,'Awaiting Review'); adm.get_by_role('row',name=re.compile('QA Sample Tenancy Act')).get_by_label('Mark verified').click(); see(adm,'is verified and visible'); go(cit,'/user/laws'); see(cit,'QA Sample Tenancy Act')
    step('law added, verified, visible to citizen',kb)
    def req():
        go(cit,'/user/lawyers'); see(cit,re.compile('QA Lawyer')); cit.get_by_role('button',name=re.compile('Book|Connect|Consult')).first.click(); d=cit.locator('[role=dialog]'); d.locator('textarea').fill('Please help me recover my rent deposit from the landlord.')
        d.locator('select').filter(has_text='No case').select_option(step.case)
        for _ in range(4):
            for c in d.locator('input[type=checkbox]').all():
                if not c.is_checked(): c.check(force=True)
            t=d.get_by_role('button',name=re.compile('Continue|Next|Send|Agree|Request'))
            if not t.count(): break
            t.last.click(); cit.wait_for_timeout(700)
            if not d.count(): break
        go(cit,'/user/messages'); see(cit,'Waiting for the lawyer to accept')
    step('citizen sends request with case',req); cit.screenshot(path=S+'/cit_req.png')
    def acc():
        go(law,'/lawyer/requests'); law.get_by_role('button',name='Accept').click(); law.locator('[role=dialog]').get_by_role('button',name='Accept').click(); see(law,re.compile('Accepted. The citizen'))
    step('lawyer accepts',acc)
    def chat():
        go(cit,'/user/messages'); i=cit.locator('main textarea, main input:not([type=file]):not([type=search])').last; i.fill('Hello from the citizen'); i.press('Enter'); see(cit,'Hello from the citizen')
        cit.locator('main input[type=file]').first.set_input_files(pdf); cit.wait_for_timeout(1200)
        go(law,'/lawyer/messages'); see(law,'Hello from the citizen'); law.locator('.bubble-file',has_text='rent-agreement.pdf').first.wait_for(timeout=6000)
        with law.expect_download(): law.get_by_role('button',name='Download rent-agreement.pdf').click()
    step('chat and private file reach the lawyer',chat); cit.screenshot(path=S+'/cit_chat.png')
    def lcase():
        go(law,'/lawyer/cases/'+step.case); see(law,'deposit was not returned'); law.locator('textarea').last.fill('Check notice period'); law.get_by_role('button',name='Add',exact=True).click(); see(law,'Note saved')
        law.get_by_role('button',name='In Progress').click(); see(law,re.compile('Status updated')); law.reload(); see(law,'Check notice period')
        go(cit,'/user/cases/'+step.case); see(cit,re.compile('In Progress')); assert 'Check notice period' not in cit.inner_text('body')
    step('lawyer note private, status reaches citizen',lcase); law.screenshot(path=S+'/law_case.png',full_page=True)
    def lset():
        go(law,'/lawyer/settings'); law.get_by_role('tab',name='Availability').click(); law.get_by_role('button',name='Mon',exact=True).click(); law.get_by_role('button',name='Save changes').click(); see(law,'Settings saved')
    step('lawyer availability saved',lset)
    def roles():
        go(cit,'/admin/users'); cit.wait_for_timeout(500); assert '/admin/users' not in cit.url or 'Citizen' not in cit.inner_text('main')
    step('citizen cannot open admin pages',roles)
    def exp():
        go(cit,'/user/settings'); cit.get_by_role('tab',name=re.compile('Privacy')).click()
        with cit.expect_download(): cit.get_by_role('button',name='Download').click()
    step('citizen exports data',exp)
    b.close()
print(n[0],'passed',n[1],'failed'); print('--- browser/API errors'); [print(x) for x in dict.fromkeys(bad)]
