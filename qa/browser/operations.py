"""Complaints on both websites, the document overview without names, and the System page."""
from common import ADMIN, SITE, suite

with suite("operations") as run:
    g=run.citizen('cp','QA Complaint')
    g.get_by_role('link',name='Report a problem').click(); g.get_by_role('button',name='New complaint').click(); g.get_by_role('button',name='Send').click(); run.check('empty form explains',g.get_by_text('Choose what it is about.').count()==1)
    g.get_by_label('What is it about?').select_option('technical'); g.get_by_label('Title').fill('Page is blank'); g.get_by_label('What happened?').fill('My Documents stays blank after I log in.'); g.get_by_role('button',name='Send').click(); g.get_by_role('heading',name='Page is blank').wait_for(); run.check('complaint sent',True)
    a=run.page(); run.login(a,ADMIN,'qa.super.1@example.com',admin=True); a.wait_for_url('**/admin/dashboard')
    a.locator('.tool',has_text='Complaints').click(); a.get_by_role('heading',name='Page is blank').first.wait_for(); f=a.locator('.cp',has_text='QA Complaint').first; f.locator('textarea').fill('Please reload the page once.'); f.get_by_role('button',name='Save').click(); a.get_by_text('updated').first.wait_for()
    a.get_by_role('tab',name='In progress').click(); a.get_by_text('Please reload the page once.').first.wait_for(); run.check('admin answered',True); run.shot(a,'cp_admin')
    g.goto(SITE+'/user/complaints'); g.get_by_text('Please reload the page once.').wait_for(); run.check('citizen sees the answer without a name',g.get_by_text('Administrator',exact=True).count()==1); run.shot(g,'cp_user')
    a.goto(ADMIN+'/admin/documents'); a.get_by_text('files stored').wait_for(); run.check('document overview, no names','rent.docx' not in a.content()); a.get_by_label('Document type').select_option('legal_notice'); a.wait_for_timeout(500); run.shot(a,'adm_docs')
    a.goto(ADMIN+'/admin/system'); a.get_by_text('files encrypted').wait_for(); a.get_by_role('button',name='Check now').click(); a.get_by_text('No duplicate, orphaned or invalid records').wait_for(); run.check('system page and record check',True); run.shot(a,'adm_sys',full_page=True)
    for path in ('complaints','documents','system'):
        a.set_viewport_size({'width':375,'height':812}); a.goto(ADMIN+'/admin/'+path); a.wait_for_timeout(900); w=a.evaluate('document.documentElement.scrollWidth'); run.check('phone width '+path,w<=376,w)
    asked=[]; g.on('request',lambda r:asked.append(r.url) if '/api/admin' in r.url else None); g.goto(SITE+'/admin/system'); g.wait_for_url('**/user/dashboard'); run.check('citizen cannot open the admin page',not asked,asked)
