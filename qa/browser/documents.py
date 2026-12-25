"""My Documents: refused files, Word and pictures, analysis, questions and the type filter."""
from pathlib import Path

from common import SITE, TMP, suite
from PIL import Image, ImageDraw, ImageFont

FILES = Path(__file__).parent / "files"
im = Image.new("RGB", (1500, 900), "white")
d = ImageDraw.Draw(im)
f = ImageFont.truetype("arial.ttf" if Path("C:/Windows/Fonts/arial.ttf").exists() else "DejaVuSans.ttf", 30)
for i, line in enumerate(["LEGAL NOTICE", "Under instructions from my client Mr. Bilal Ahmed son of Tariq Ahmed", "you are called upon to pay Rs. 250,000 within 15 days of this notice,",
                          "failing which my client will file a suit in the court at Islamabad.", "Dated 3 November 2026. Advocate High Court Islamabad."]):
    d.text((80, 80 + i * 70), line, font=f, fill="black")
im.save(TMP / "notice.png")
(TMP / "bad.exe").write_bytes(b"MZ")
(TMP / "fake.pdf").write_bytes(b"MZ not a pdf")

with suite("documents") as run:
    g=run.citizen('doc','QA Doc',('401','415','status of 404')); g.goto(SITE+'/user/documents'); up=g.locator('input[type=file]').first
    up.set_input_files(str(TMP/'bad.exe')); run.check('exe refused',g.get_by_text('is not supported').wait_for() is None)
    up.set_input_files(str(TMP/'fake.pdf')); g.get_by_text('fake.pdf: ').wait_for(); run.check('false pdf refused',True)
    up.set_input_files([str(FILES/'rent.docx'),str(FILES/'old.doc'),str(TMP/'notice.png')]); g.get_by_role('link',name='notice.png',exact=True).wait_for()
    for n in ('rent.docx','old.doc'):
        g.goto(SITE+'/user/documents'); g.get_by_role('link',name=n,exact=True).click(); g.get_by_role('button',name='Analyse document').click(); g.locator('.dv-sum').wait_for(timeout=30000); run.check(n,'rent agreement' in g.locator('.dv-sum').inner_text() and g.get_by_text('Mst. Sara Khan',exact=True).count()==1)
    g.goto(SITE+'/user/documents'); g.get_by_role('link',name='rent.docx',exact=True).click(); g.locator('.dv-sum').wait_for(timeout=30000); run.check('analysis kept after reload',True)
    q=g.get_by_label('Your question about this document'); q.fill('How much is the rent?'); q.press('Enter'); g.get_by_text('fit best').or_(g.get_by_text('The document says')).first.wait_for(); run.check('question answered','45,000' in g.locator('.dv-ask + div').inner_text())
    q.fill('Can I keep a dog?'); q.press('Enter'); g.wait_for_timeout(1500); run.shot(g,'ask'); g.get_by_text('I did not find an answer').wait_for(); run.check('no answer is said plainly, first answer stays','45,000' in g.locator('.dv-ask + div').inner_text())
    run.shot(g,'doc',full_page=True)
    g.get_by_label('Document type').select_option('sale_agreement'); g.get_by_text('agreement to sell').first.wait_for(); run.check('type corrected',True)
    g.goto(SITE+'/user/documents'); g.get_by_role('link',name='notice.png',exact=True).click(); g.get_by_role('button',name='Analyse document').click(); g.locator('.dv-sum').wait_for(timeout=30000); t=g.locator('.dv-sum').inner_text(); run.check('picture read','legal notice' in t and '250,000' in t,t)
    g.set_viewport_size({'width':375,'height':812}); g.wait_for_timeout(300); run.check('no sideways scroll on a phone',g.evaluate('document.documentElement.scrollWidth')<=376); run.shot(g,'doc_m')
    g.goto(SITE+'/user/documents'); g.get_by_label('Document type').select_option('legal_notice'); run.check('filter by type',g.locator('.doc-row').count()==1); run.check('no sideways scroll on list',g.evaluate('document.documentElement.scrollWidth')<=376)
    g.goto(SITE+'/user/documents/64b7f0f0f0f0f0f0f0f0f0f0'); g.get_by_text('Document not found').wait_for(); run.check('unknown document',True)
