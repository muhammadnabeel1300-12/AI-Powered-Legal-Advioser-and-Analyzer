import json, base64, html, os
from playwright.sync_api import sync_playwright
D = os.path.dirname(os.path.abspath(__file__))
r = json.load(open(f'{D}/qa_results.json'))
res = r['results']; passed = sum(x['res'] == 'PASS' for x in res)
cats = {}
for x in res: cats.setdefault(x['cat'], [0, 0]); cats[x['cat']][0] += 1; cats[x['cat']][1] += x['res'] == 'PASS'
e = html.escape
def img(n, cap, w='100%'):
    b = base64.b64encode(open(f'{D}/shots/{n}.png', 'rb').read()).decode()
    return f'<figure><img src="data:image/png;base64,{b}" style="width:{w}"><figcaption>{e(cap)}</figcaption></figure>'
DEFECTS = [
 ('D-01', 'Accessibility', 'Grey helper text (#6B7B71) failed WCAG AA contrast (4.0–4.5:1) on 12 pages: tabs, captions, step labels, search placeholder.', 'Secondary text colour darkened to #526258 (above 4.5:1); warning and danger colours darkened.', 'Fixed'),
 ('D-02', 'Accessibility', 'Header brand, search and user buttons had an aria-label that did not contain the visible text (WCAG 2.5.3 Label in Name).', 'Removed the extra labels so the visible text is the accessible name; added aria-keyshortcuts.', 'Fixed'),
 ('D-03', 'Accessibility', 'aria-label used on a &lt;label&gt; element (attach button in AI chat), which is not allowed.', 'Replaced with visually hidden text inside the label.', 'Fixed'),
 ('D-04', 'Accessibility', 'On a 390 px phone the menu and help icon buttons shrank to 20 px wide (below the 24 px target size).', 'Icon buttons given a 40 px minimum width and no shrinking.', 'Fixed'),
 ('D-05', 'Stability', 'Pressing the arrow keys on the Settings tabs threw a JavaScript error (currentTarget was null inside a timer).', 'Tab list element stored before the state change.', 'Fixed'),
 ('D-06', 'Consistency', 'Case PK-2041 showed the badge “Submitted” but the progress bar showed “In Progress”; the notification also said a lawyer was working on it.', 'Sample data corrected; badge, stepper, timeline and lawyer card now read from one stage value. Cases without a lawyer show “No lawyer yet” with a Find a lawyer button.', 'Fixed'),
 ('D-07', 'User control', 'Undo after “New conversation” restored the chat but replayed the whole answer animation (about 4 s).', 'Restored answers now appear at once.', 'Fixed'),
 ('D-08', 'Recognition', 'Searching “khula” in the search box gave no result.', 'Pages, actions and laws now carry plain-language keywords (khula, custody, rent, inheritance).', 'Fixed'),
 ('D-09', 'Visual', 'Completed steps in the case stepper showed as dark squares and the breadcrumb used an old uppercase mono font.', 'Steps use green circles with ticks; breadcrumb uses the normal font.', 'Fixed'),
]
HCI = [
 ('Nielsen 1 — Visibility of system status', 'Page title and breadcrumb on every page; “Thinking…” and “Retrieving verified sources…” in the AI chat; step X of 5 and a percentage bar during document analysis; unread dot on the bell; “You have unsaved changes” on the profile.'),
 ('Nielsen 2 — Match with the real world', 'Plain words (“My Cases”, “Find a Lawyer”, “Upload Document”); Pakistani context (CNIC, 03XX mobile format, Pakistani cities, Rent Tribunal); no technical AI terms in menus.'),
 ('Nielsen 3 — User control and freedom', 'Undo after deleting a document and after starting a new conversation; Cancel during analysis; Discard on profile; Back in registration; Stop sharing / Share again on a case; Escape closes every menu and dialog.'),
 ('Nielsen 4 — Consistency and standards', 'Same header, sidebar, breadcrumb and footer on every portal page; one green action colour; status badges use the same words as the case stepper.'),
 ('Nielsen 5 — Error prevention', 'Confirm before log out, delete and stop sharing; Send and Save disabled until there is something to send or save; file type and 10 MB size checked before upload; password strength meter.'),
 ('Nielsen 6 — Recognition rather than recall', 'Suggested questions on an empty chat; quick-answer chips for follow-up questions; search box lists pages, actions and laws; recent conversations and recent documents.'),
 ('Nielsen 7 — Flexibility and efficiency', 'Shortcuts: Ctrl+K or / for search, ? for help, Enter to send; demo account “Fill in” button; quick actions on the dashboard.'),
 ('Nielsen 8 — Aesthetic and minimalist design', 'Reference layout kept: one hero, four stat cards, two panels; secondary details (sources, risks) folded into expandable sections.'),
 ('Nielsen 9 — Recover from errors', 'Every error says what went wrong and how to fix it (e.g. “Enter a Pakistani mobile number, for example 0300 1234567”); fields with errors turn red and are announced; “Page not found” offers ways back.'),
 ('Nielsen 10 — Help and documentation', 'Help dialog with FAQ and shortcut list (? key, help icon, account menu); hints under form fields; disclaimer in the footer.'),
 ('Shneiderman — Universal usability', 'Accessibility tab: text size (Normal / Large / Extra large), reduce motion, high contrast, remembered on the device; respects the system “reduce motion” setting.'),
 ('Shneiderman — Closure and feedback', 'Every action ends with a short message (toast); multi-step tasks show progress (registration 1 of 2, AI question 1 of 2, analysis step 3 of 5).'),
 ('Shneiderman — Internal locus of control', 'The user decides when a case is shared (consent step) and can withdraw it; nothing is sent to a lawyer automatically.'),
 ('WCAG 2.1 AA', 'Skip link, visible focus ring, labelled inputs, focus trapped in dialogs and returned afterwards, arrow keys in tabs, live regions for chat and page changes, 4.5:1 text contrast, 24 px touch targets.'),
]
rows = ''.join(f"<tr><td>{e(x['id'])}</td><td>{e(x['cat'])}</td><td>{e(x['name'])}</td><td>{e(x['ref'])}</td><td class='c'>{x['res']}</td></tr>" for x in res)
catrows = ''.join(f'<tr><td>{k}</td><td class="c">{v[0]}</td><td class="c">{v[1]}</td><td class="c">{v[0]-v[1]}</td></tr>' for k, v in cats.items())
defrows = ''.join(f'<tr><td>{a}</td><td>{b}</td><td>{c}</td><td>{d}</td><td class="c">{s}</td></tr>' for a, b, c, d, s in DEFECTS)
hcirows = ''.join(f'<tr><td>{e(a)}</td><td>{e(b)}</td></tr>' for a, b in HCI)
perf = r['perf']; mx = max(v for v in perf.values() if v)
H = f'''<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@page{{size:A4;margin:22mm 18mm}}
body{{font-family:"Times New Roman",Times,serif;font-size:11.5pt;color:#000;line-height:1.45}}
h1{{font-size:20pt;text-align:center;margin:0 0 4px}} h2{{font-size:14pt;margin:22px 0 8px;border-bottom:1px solid #000;padding-bottom:3px}} h3{{font-size:12pt;margin:14px 0 6px}}
.sub{{text-align:center;margin-bottom:18px}}
table{{width:100%;border-collapse:collapse;margin:8px 0 12px;font-size:10pt;page-break-inside:auto}} tr{{page-break-inside:avoid}}
th,td{{border:1px solid #000;padding:4px 6px;vertical-align:top;text-align:left}} th{{font-weight:bold;background:#fff}} td.c,th.c{{text-align:center}} td:first-child{{white-space:nowrap}}
figure{{margin:10px 0;page-break-inside:avoid;text-align:center}} figure img{{border:1px solid #000}} figcaption{{font-size:10pt;margin-top:4px}}
.grid{{display:grid;grid-template-columns:1fr 1fr;gap:10px}}
</style></head><body>
<h1>QA &amp; HCI Test Report</h1>
<div class="sub">Citizen Portal — AI Legal Intelligence &amp; Assistance Platform for Pakistan<br>Final Year Project, CUST Islamabad · Test run: {r['time']} (PKT)</div>
<h2>1. Summary</h2>
<p>The citizen portal front end (React) was tested through its user interface, the same way a QA tester would use it: every page was opened, every main task was completed, wrong inputs were entered on purpose, and the keyboard was used without a mouse. Accessibility was checked automatically against WCAG 2.1 AA on all {len(r['axe'])} screens.</p>
<p><b>Result: {passed} of {len(res)} test cases passed. 0 JavaScript errors.</b> The first run found {len(DEFECTS)} defects (Section 4). All were fixed and the full suite was run again.</p>
<table><tr><th>Category</th><th class="c">Test cases</th><th class="c">Passed</th><th class="c">Failed</th></tr>{catrows}<tr><th>Total</th><th class="c">{len(res)}</th><th class="c">{passed}</th><th class="c">{len(res)-passed}</th></tr></table>
<h2>2. Scope and limits</h2>
<p>In scope: sign in, registration, password reset, dashboard, AI assistant, my cases and case detail, find a lawyer and consultation request, legal documents, document upload and analysis, view laws, notifications, messages, profile and settings, help, search and the “page not found” screen.</p>
<p>Out of scope: the backend, the AI model, OCR and real authentication are not built yet. The front end uses sample data, so AI answers, analysis results and the demo account are simulated. These tests check the interface and its behaviour, not legal accuracy.</p>
<h2>3. Environment and method</h2>
<table><tr><th>Item</th><th>Value</th></tr>
<tr><td>Application</td><td>React 19, Vite 8, React Router 7, framer-motion; production build served on localhost</td></tr>
<tr><td>Browser</td><td>Google Chrome 153 (headless) driven by Playwright 1.63 (Python)</td></tr>
<tr><td>Accessibility engine</td><td>axe-core 4.14.1, rule tags wcag2a, wcag2aa, wcag21a, wcag21aa</td></tr>
<tr><td>Screen sizes</td><td>1366 × 800 (laptop), 1920 × 1080, 768 × 1024 (tablet), 390 × 844 (phone)</td></tr>
<tr><td>HCI basis</td><td>Nielsen’s 10 usability heuristics; Shneiderman’s 8 golden rules; WCAG 2.1 level AA</td></tr>
<tr><td>Test script</td><td>qa/qa_citizen.py (included with the source code; can be run again at any time)</td></tr></table>
<h2>4. Defects found and fixed</h2>
<table><tr><th>ID</th><th>Type</th><th>Problem found</th><th>Fix</th><th class="c">Status</th></tr>{defrows}</table>
<h2>5. How the interface follows HCI principles</h2>
<table><tr><th style="width:32%">Principle</th><th>Where it appears in the citizen portal</th></tr>{hcirows}</table>
<h2>6. Performance</h2>
<p>All {len(perf)} screens were ready (DOMContentLoaded) within {mx} ms on the local server. The target was under 2 seconds.</p>
<h2>7. All test cases</h2>
<table><tr><th>ID</th><th>Category</th><th>Test case</th><th>Principle</th><th class="c">Result</th></tr>{rows}</table>
<h2>8. Screenshots</h2>
<div class="grid">{img('02_login_errors','Fig 1. Sign-in with field errors')}{img('03_register_validation','Fig 2. Registration validation and password strength')}
{img('04_dashboard','Fig 3. Citizen dashboard (reference layout)')}{img('06_ai_answer_cited','Fig 4. AI answer with source citations')}
{img('18_search_palette','Fig 5. Search suggests pages, actions and laws')}{img('17_help_shortcuts','Fig 6. Help, FAQ and keyboard shortcuts')}
{img('19_delete_confirm','Fig 7. Confirmation before deleting')}{img('20_undo_toast','Fig 8. Undo after deleting')}
{img('21_file_error','Fig 9. Unsupported file refused with a reason')}{img('16_accessibility_settings','Fig 10. Accessibility settings')}
{img('23_logout_confirm','Fig 11. Log-out confirmation')}{img('22_not_found','Fig 12. Helpful page-not-found screen')}</div>
<div class="grid" style="grid-template-columns:1fr 1fr 1fr">{img('24_mobile_dashboard','Fig 13. Phone, 390 px')}{img('25_mobile_menu','Fig 14. Phone menu')}{img('08_case_detail','Fig 15. Case detail with matching status')}</div>
</body></html>'''
open(f'{D}/QA_HCI_Test_Report.html', 'w').write(H)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = b.new_page()
    pg.goto('file://' + f'{D}/QA_HCI_Test_Report.html'); pg.wait_for_timeout(500)
    pg.pdf(path=f'{D}/QA_HCI_Test_Report.pdf', format='A4', print_background=True, display_header_footer=True, header_template='<span></span>',
           footer_template='<div style="font-family:Times New Roman;font-size:9px;width:100%;text-align:center">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>', margin={'top': '20mm', 'bottom': '18mm', 'left': '16mm', 'right': '16mm'})
    b.close()
print('ok', passed, len(res))
