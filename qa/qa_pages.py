"""Opens every page (and tab) of one portal and reports browser and API errors. Run qa_flows.py first: it makes the accounts.
Usage: python qa/qa_pages.py http://localhost:5180 <folder> user|lawyer|admin
"""
import sys, re, time, os
from playwright.sync_api import sync_playwright
B=sys.argv[1]; S=sys.argv[2]; PW='Qa@test2026'; bad=[]
pdf=os.path.join(S,'rent-agreement.pdf')
open(pdf,'wb').write(b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF")
n=[0,0]; WHO=sys.argv[3]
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
    g=person(WHO); k=WHO
    login(g,'/admin/login' if k=='admin' else '/login',{'user':'qa.cit@example.com','lawyer':'qa.law@example.com','admin':'qa.super.1@example.com'}[k]); g.wait_for_url(f'**/{k}/dashboard')
    P={'user':'dashboard chat advisor lawyers cases messages documents appointments payments settings notifications laws','lawyer':'dashboard chat analytics cases clients requests profile documents calendar appointments earnings reviews settings messages notifications','admin':'dashboard analytics users admins activity lawyer-decisions lawyers cases moderation ai-monitoring knowledge-base reports audit-log settings notifications'}
    v=P[k]
    for x in v.split():
        def o():
            go(g,f'/{k}/{x}'); assert f'/{k}/{x}' in g.url, g.url; assert g.locator('main h1, main h2, h1').count(); t=g.inner_text('body'); assert not re.search(r'undefined|NaN|\[object|Invalid Date|sample data|Sample client',t), re.search(r'.{0,60}(undefined|NaN|\[object|Invalid Date|sample data|Sample client).{0,40}',t).group(0)
            for tab in g.get_by_role('tab').all(): tab.click(); g.wait_for_timeout(120)
        step(f'{k}/{x} opens',o)
    b.close()
print(WHO,n[0],'passed',n[1],'failed'); [print(x) for x in dict.fromkeys(bad)]
