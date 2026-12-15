import re,os
from playwright.sync_api import sync_playwright
B='http://localhost:4174';D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'shots');os.makedirs(D,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome');pg=b.new_page(viewport={'width':1366,'height':768},device_scale_factor=1.5)
    def go(u,w=1300): pg.goto(B+u);pg.wait_for_load_state('networkidle');pg.wait_for_timeout(w)
    def s(n): pg.screenshot(path=f'{D}/{n}.png')
    go('/login');s('01_login')
    pg.get_by_role('button',name=re.compile('^Sign in')).click();pg.wait_for_timeout(400);s('02_login_errors')
    go('/register');pg.get_by_label('Mobile number').fill('12345');pg.get_by_label('Password',exact=True).fill('abc12');pg.get_by_role('button',name='Continue').click();pg.wait_for_timeout(400);s('03_register_validation')
    for u,n in [('/user/dashboard','04_dashboard'),('/user/advisor','05_ai_assistant'),('/user/cases','07_my_cases'),('/user/cases/PK-2041','08_case_detail'),('/user/lawyers','09_find_lawyer'),('/user/documents','10_documents'),('/user/analyzer','11_upload_document'),('/user/laws','12_view_laws'),('/user/notifications','13_notifications'),('/user/messages','14_messages'),('/user/settings','15_profile')]:
        go(u);s(n)
    go('/user/advisor');pg.get_by_label('Message',exact=True).fill('My landlord told me to leave in a week');pg.keyboard.press('Enter')
    for i in range(4):
        pg.wait_for_timeout(1700);c=pg.locator('.msg-a .chip')
        if c.count(): c.first.click()
    pg.wait_for_timeout(6000);s('06_ai_answer_cited')
    go('/user/settings?tab=Accessibility');s('16_accessibility_settings')
    go('/user/dashboard');pg.keyboard.press('?');pg.wait_for_timeout(600);s('17_help_shortcuts')
    pg.keyboard.press('Escape');pg.wait_for_timeout(500);pg.keyboard.press('Control+k');pg.wait_for_timeout(300);pg.keyboard.type('khula');pg.wait_for_timeout(300);s('18_search_palette')
    go('/user/documents');pg.get_by_role('button',name=re.compile('^Delete ')).first.click();pg.wait_for_timeout(500);s('19_delete_confirm')
    pg.locator('[role=dialog]').get_by_role('button',name='Delete').click();pg.wait_for_timeout(600);s('20_undo_toast')
    go('/user/analyzer');open('/tmp/qa_bad.exe','wb').write(b'MZ');pg.locator('input[type=file]').set_input_files('/tmp/qa_bad.exe');pg.wait_for_timeout(500);s('21_file_error')
    go('/user/nothing-here');s('22_not_found')
    go('/user/dashboard');pg.locator('.tb-user').click();pg.get_by_role('button',name='Log out').click();pg.wait_for_timeout(500);s('23_logout_confirm')
    pg.set_viewport_size({'width':390,'height':844});go('/user/dashboard');s('24_mobile_dashboard')
    pg.get_by_role('button',name='Open main menu').click();pg.wait_for_timeout(500);s('25_mobile_menu')
    b.close()
