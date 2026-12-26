"""Copies the admin pages of this project into admin-panel/, the separate admin website. Run it from the project folder after changing them:
    python tools/sync_admin_panel.py"""
import os,re,shutil,json
from pathlib import Path
R=Path('.'); A=R/'admin-panel'
rd=lambda p:(R/p).read_text(encoding='utf-8-sig').replace('\r\n','\n')
def wr(p,s): (A/p).parent.mkdir(parents=True,exist_ok=True); (A/p).write_text(s,encoding='utf-8',newline='\n')
def sub(s,*prs):
    for a,b in prs:
        assert s.count(a)==1,(s.count(a),a[:90]); s=s.replace(a,b)
    return s
def cut(s,a,b): i=s.index(a); return s[:i]+s[s.index(b,i):]
for p in (R/'src/pages/admin').glob('*.jsx'): wr(f'src/pages/{p.name}',rd(p).replace("'../../","'../").replace("'../user/Cases'","'../lib/cases'"))
wr('src/pages/Notifications.jsx',rd('src/pages/shared/Notifications.jsx').replace("'../../","'../"))
for c in 'ui admins directory overview UserAvatar notifs LawText Art session account'.split(): wr(f'src/components/{c}.jsx',rd(f'src/components/{c}.jsx'))
for f in 'lib/api.js lib/files.js lib/law.js lib/validate.js data/constants.js main.jsx styles/index.css styles/additions.css'.split(): wr('src/'+f,rd('src/'+f))
uc=rd('src/pages/user/Cases.jsx'); i=uc.index('// API case ->'); j=uc.index('// Plain-language "what happens next"')
wr('src/lib/cases.js',"import { useState, useEffect, useCallback } from 'react'\nimport { api, ago, day } from './api'\nimport { CASE_STAGES, STAGE_KEY } from '../data/constants'\n\n"+uc[i:j].rstrip()+'\n')
# menu
n=rd('src/data/nav.js'); n=cut(n,"  user: [\n","  admin: [\n"); n=cut(n,"  user: { label","  admin: { label"); n=cut(n,'export const CRUMBS_USER','\n') if False else re.sub(r'export const CRUMBS_USER.*\n?','',n)
imp=re.match(r"import \{([^}]*)\} from 'lucide-react'",n); body=n[imp.end():]; keep=[x.strip() for x in imp[1].split(',') if re.search(r'\b'+x.strip()+r'\b',body)]
wr('src/data/nav.js',"import { "+', '.join(keep)+" } from 'lucide-react'"+body)
# frame
s=rd('src/components/Shell.jsx')
s=sub(s,("import { ConsultProvider, WaitingCount } from './consults'\n",''),("import { NAV, PORTALS, CRUMBS, CRUMBS_USER }","import { NAV, PORTALS, CRUMBS }"),
 ("  const Admin = portal === 'admin' ? AdminProvider : ConsultProvider      // admins have no private chats\n",""))
s=re.sub(r"      \{portal !== 'admin' && <Link to=\{`\$\{base\}/messages`\}.*\n",'',s)      # administrators have no private chats
s=s.replace("portal === 'user' ? { ...CRUMBS, ...CRUMBS_USER } : CRUMBS","CRUMBS").replace('<Admin>','<AdminProvider>').replace('</Admin>','</AdminProvider>')
s=cut(s,'// Until an administrator approves the licence','// admin pages the signed-in admin has no permission for')
s=re.sub(r"  const \{ user \} = useSession\(\)\n  if \(portal === 'lawyer'.*\n",'',s)
s=cut(s,"  const [t, d, to = ","}\n\nconst FAQ"); s=re.sub(r'// "Need help\?" card.*\nconst HELP_CARD.*\n','',s); s=s.replace("  if (portal === 'admin') return (   // the admin sidebar ends with Log out instead of a help card (reference picture)","  return (")
s=re.sub(r"  lawyer: \[\['How do I get new clients.*\n",'',s)
s=sub(s,("portal === 'admin' ? '/admin/login' : '/login'","'/admin/login'"),("  if (user.portal !== portal) return <Navigate to={PORTAL_HOME[user.portal]} replace />\n","  if (user.portal !== 'admin') return <NotAdmin />\n"),("// With the API running, a portal opens only","function NotAdmin() {\n  const signOut = useSignOut()\n  return <div className=\"denied\" role=\"alert\"><h1>Administrators only</h1><p>This account is not an administrator.</p><Btn variant=\"primary\" onClick={signOut}>Log out</Btn></div>\n}\n\n// With the API running, a portal opens only"))
s=s.replace("portal = 'user'","portal = 'admin'").replace("import { useSession, PORTAL_HOME }","import { useSession }")
wr('src/components/Shell.jsx',s)
c=rd('src/components/CommandPalette.jsx'); c=c.replace("portal = 'user'","portal = 'admin'")
a=c.index("    const actions = portal !== 'user'"); b=c.index("    return q ? all"); c=c[:a]+"    const actions = [{ k: 'Help', label: 'Help & keyboard shortcuts', icon: Keyboard, run: openHelp }]\n    const all = [...pages, ...actions]\n"+c[b:]
c=c.replace('Search pages, laws or actions','Search pages'); wr('src/components/CommandPalette.jsx',c)
# session: admins only
s=rd('src/components/session.jsx'); s=cut(s,'  const loginGoogle =','  const logout =').replace('login, loginCode, loginGoogle, logout','login, loginCode, logout')
s=sub(s,('// a new session','// a new session'),('(identifier, password, remember, admin = false)','(identifier, password, remember)'),("admin ? '/auth/admin/login' : '/auth/login'","'/auth/admin/login'"),(" If you run this project yourself, start MongoDB and the API (<code>start-backend.bat</code>), then try again.",""),("{ user: '/user/dashboard', lawyer: '/lawyer/dashboard', admin: '/admin/dashboard' }","{ admin: '/admin/dashboard' }")); wr('src/components/session.jsx',s)
# login and password reset
au=rd('src/pages/auth/Auth.jsx'); g=lambda a,b:au[au.index(a):au.index(b)]
pre=g('// API field names','function Steps(').replace("const BAR_API = { 'Khyber Pakhtunkhwa Bar Council': 'KP Bar Council' }\n",''); lg=g('// second step of the login','const GoogleMark')
lg=lg.replace('export function Login({ admin = false })','export function AdminLogin()').replace("useTitle(admin ? 'Admin login' : 'Login')","useTitle('Admin login')").replace(', remember, admin)',', remember)').replace("{admin ? 'Admin Login' : 'Welcome Back!'}",'Admin Login').replace("{admin ? 'For administrators only' : 'Login to continue your journey'}",'For administrators only')
lg=cut(lg,'  const google = async','  if (ticket) return')
a=lg.index('        {admin ? <p className="auth-foot">'); b=lg.index('</>}\n',a)+5; lg=lg[:a]+lg[b:]
rest=g('function OtpInput','function RoleSwitch'); rest=rest[:rest.rindex('}\n')+2]
fg=au[au.index('export function Forgot()'):].replace('to="/login"','to="/admin/login"')
lib="import { useState, useEffect, useRef, useId } from 'react'\nimport { useNavigate, useLocation, Link } from 'react-router-dom'\nimport { motion, AnimatePresence } from 'framer-motion'\nimport { Mail, Lock, Eye, EyeOff, ArrowLeft, Info, AlertTriangle } from 'lucide-react'\nimport { Logo, Btn, useToast } from '../components/ui'\nimport { PillarsArt, MailLockArt, ShieldChatArt, LockCheckArt, SuccessArt, SkylineArt } from '../components/Art'\nimport { useSession, PORTAL_HOME } from '../components/session'\nimport { api, firstName } from '../lib/api'\n\n"
wr('src/pages/Auth.jsx',lib+pre+lg+'\n/* 6-digit code */\n'+rest.replace("nav('/login')","nav('/admin/login')")+'\n/* forgot password */\n'+fg)
# app
ap=rd('src/App.jsx'); L=[l for l in ap.split('\n') if "'./pages/admin/" in l]
nf=rd('src/pages/user/Extra.jsx'); nf=nf[nf.index('export function NotFound'):]; nf=nf[:nf.index('\n}\n')+3]
wr('src/pages/NotFound.jsx',"import { useEffect } from 'react'\nimport { Link, useLocation } from 'react-router-dom'\nimport { Empty } from '../components/ui'\n\n"+nf.replace("|| 'user'","|| 'admin'"))
rt=ap[ap.index('        <Route index'):ap.index('      <Route path="/lawyer"')]
wr('src/App.jsx',"import { lazy, Suspense } from 'react'\nimport { Routes, Route, Navigate } from 'react-router-dom'\nimport Shell from './components/Shell'\nimport { PageSkeleton } from './components/ui'\nimport { NotFound } from './pages/NotFound'\n\nconst AdminLogin = lazy(() => import('./pages/Auth').then(m => ({ default: m.AdminLogin })))\nconst Forgot = lazy(() => import('./pages/Auth').then(m => ({ default: m.Forgot })))\nconst Notifications = lazy(() => import('./pages/Notifications'))\n"+'\n'.join(L).replace('./pages/admin/','./pages/')+"\n\nexport default function App() {\n  return (\n    <Suspense fallback={<div style={{ padding: 40 }}><PageSkeleton /></div>}>\n    <Routes>\n      <Route path=\"/admin/login\" element={<AdminLogin />} />\n      <Route path=\"/forgot-password\" element={<Forgot />} />\n      <Route path=\"/admin\" element={<Shell portal=\"admin\" />}>\n"+rt+"      <Route path=\"*\" element={<Navigate to=\"/admin/dashboard\" replace />} />\n    </Routes>\n    </Suspense>\n  )\n}\n")
API='https://ai-powered-legal-advioser-and-analy.vercel.app'
wr('index.html',rd('index.html').replace('<title>AI Legal','<meta name="robots" content="noindex" /><title>Admin · AI Legal'))
pk=json.loads(rd('package.json')); pk.update(name='admin-ai-legal-advisor',description='Admin panel of AI Legal Advisor and Analyzer (Pakistan, property and family law)')
for d in ('@tesseract.js-data/eng','pdfjs-dist','tesseract.js'): pk['dependencies'].pop(d)
wr('package.json',json.dumps(pk,indent=2)+'\n')
wr('vite.config.js',f"import {{ defineConfig }} from 'vite'\nimport react from '@vitejs/plugin-react'\nimport {{ readFileSync }} from 'node:fs'\n\n// /api goes to the server of the main project (FastAPI + MongoDB). The browser sees one address, so the httpOnly login cookie works.\n// On your own computer: start the server on port 8000, or set VITE_API_TARGET.\nconst proxy = {{ '/api': {{ target: process.env.VITE_API_TARGET || 'http://127.0.0.1:8000', changeOrigin: true }} }}\nconst headers = Object.fromEntries(JSON.parse(readFileSync('vercel.json')).headers[0].headers.filter(h => h.key !== 'Strict-Transport-Security').map(h => [h.key, h.value]))\nexport default defineConfig({{ plugins: [react()], server: {{ port: 5174, proxy }}, preview: {{ port: 4174, proxy, headers }} }})\n")
wr('vercel.json',json.dumps({"$schema":"https://openapi.vercel.sh/vercel.json","framework":"vite","rewrites":[{"source":"/api/(.*)","destination":API+"/api/$1"},{"source":"/(.*)","destination":"/index.html"}],"headers":json.loads(rd('vercel.json'))["headers"]},indent=2)+'\n')
wr('.gitignore','node_modules/\ndist/\n.vercel\n.env\n.env.*\n')
wr('README.md',f"""# Admin panel: AI Legal Advisor and Analyzer

Website for administrators of the Insaaf project (Pakistan, property and family law): users, lawyers and their approval, cases, the legal knowledge base, reports, logs and settings.

It has no server of its own. Requests to `/api` go to the server of the [main project](https://github.com/muhammadnabeel1300-12/AI-Powered-Legal-Advioser-and-Analyzer) (FastAPI + MongoDB, folder `backend/`), so both websites always show the same data. The address is set in `vercel.json`.

## Run on your computer

```
npm install
npm run dev        # http://localhost:5174, needs the server of the main project on port 8000
```

Another server: set `VITE_API_TARGET`, for example `{API}`.

## Accounts

There is no sign-up. The Super Admin adds other administrators under Admin Management and chooses what each may do. The server checks every permission.
Login email and password are changed under Settings > Security. "Forgot Password" sends a code by email and works once the server has an email service (`BREVO_API_KEY`, `EMAIL_FROM`).

No password or secret is stored in this repository.
""")
