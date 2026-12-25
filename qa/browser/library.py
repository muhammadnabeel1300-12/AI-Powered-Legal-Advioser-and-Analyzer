"""Law library: general laws, a law added and replaced from a file, versions, search inside the laws and the assistant."""
import time

from common import ADMIN, SITE, TMP, suite

T = str(TMP / "newlaw.txt")
open(T, "w", encoding="utf-8").write("1. Short title.— This Act may be called the QA Lantern Act and is made only for a test of this page.\n2. Lanterns.— Every tenant shall keep a lantern at the gate of the house after sunset.\n3. Penalty.— Whoever breaks a lantern shall pay for it.")

with suite("library") as run:
    a=run.page(); run.login(a,ADMIN,'qa.super.1@example.com',admin=True); a.wait_for_url('**/admin/dashboard')
    a.goto(ADMIN+'/admin/knowledge-base'); a.get_by_role('button',name='General').click(); a.get_by_text('Pakistan Penal Code 1860').wait_for(); run.shot(a,'kb_list'); run.check('general laws listed and unverified',a.locator('tbody tr',has_text='Penal Code').get_by_text('Awaiting Review').count()==1)
    g=run.citizen('kb','QA Library')
    g.goto(SITE+'/user/laws'); g.get_by_text('laws found').wait_for(); run.check('unverified law not shown to citizens',g.get_by_text('Pakistan Penal Code 1860').count()==0)
    row=a.locator('tbody tr',has_text='Penal Code'); row.get_by_role('button',name='Read the text').click(); a.get_by_text('Source, amendments and versions').click(); a.get_by_text('Amending laws named').wait_for(); run.check('note, date and amendments',a.get_by_text('2025-11-30').count()>=1 and a.get_by_text('Under Review').count()>=1); run.shot(a,'kb_read')
    a.get_by_role('button',name='Mark verified').last.click(); a.get_by_text('is verified and visible').first.wait_for()
    a.get_by_role('button',name='Add source').click(); n=f'QA Lantern Act {int(time.time())%100000}'
    a.get_by_label('Title').fill(n); a.get_by_label('Year').fill('2020'); a.get_by_label('Official link').fill('https://pakistancode.gov.pk/qa'); a.get_by_role('dialog').get_by_role('button',name='Add source').click(); a.get_by_text('Source added').first.wait_for()
    a.get_by_role('button',name='Property').click(); a.get_by_label('Search sources').fill(n); r2=a.locator('tbody tr',has_text=n); r2.get_by_role('button',name='Add the text').click()
    a.set_input_files('input[type=file]',T); a.get_by_role('button',name='Read the file').click(); a.get_by_text('3 sections found.').wait_for(); run.shot(a,'kb_upload'); a.get_by_role('button',name='Save this text').click(); a.get_by_text('Version 1 of').first.wait_for(); run.check('law added from a file',True)
    r2.get_by_role('button',name='Mark verified').click(); a.wait_for_timeout(700)
    open(T,'a').write(' The fine is five hundred rupees.')
    r2.get_by_role('button',name='Replace the text').click(); a.set_input_files('input[type=file]',T); a.get_by_role('button',name='Read the file').click(); a.get_by_text('0 new, 1 changed, 0 no longer').wait_for(); a.get_by_role('button',name='Save this text').click(); a.get_by_text('Version 2 of').first.wait_for(); a.wait_for_timeout(500)
    r2.get_by_text('Awaiting Review').wait_for(); run.check('changed law waits for review',r2.get_by_text('Awaiting Review').count()==1)
    r2.get_by_role('button',name='Read the text').click(); a.get_by_text('Source, amendments and versions').click(); a.get_by_role('button',name='Show version 1').click(); a.get_by_text('Changed after it: 3').wait_for(); run.check('earlier version kept',True)
    g.reload(); g.get_by_label('Search laws').fill('punishment for theft'); g.get_by_role('button',name='Search inside the laws').click(); g.get_by_text('sections found').wait_for(); run.check('search inside laws',g.locator('.res-card',has_text='379').count()>=1); run.shot(g,'kb_search')
    g.goto(SITE+'/user/advisor'); t=g.locator('textarea').first; t.fill('someone gave me a cheque and it bounced'); t.press('Enter'); g.get_by_text('Sections found').wait_for(); run.check('assistant quotes the Penal Code',g.locator('.res-card',has_text='489F').count()==1); run.check('no lawyer list for a general law',g.get_by_text('ask a lawyer who handles such cases').count()==1); run.shot(g,'kb_ask')
    g.set_viewport_size({'width':375,'height':812}); g.goto(SITE+'/user/laws'); g.wait_for_timeout(900); run.check('phone width',g.evaluate('document.documentElement.scrollWidth')<=376); run.shot(g,'kb_phone')
