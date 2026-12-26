import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation, useNavigate, Link, Navigate } from 'react-router-dom'
import { motion, AnimatePresence, MotionConfig } from 'framer-motion'
import { ChevronDown, Bell, HelpCircle, LogOut, User, Settings, ChevronRight, Menu, CheckCheck, Keyboard, ShieldCheck, BookOpen, Phone, Headset, MessageSquare } from 'lucide-react'
import { Logo, Illustration, Modal, Btn, useToast, readPrefs, PageSkeleton } from './ui'
import { useSession, PORTAL_HOME } from './session'
import { firstName } from '../lib/api'
import { NAV, PORTALS, CRUMBS, CRUMBS_USER } from '../data/nav'
import { Avatar } from './ui'
import CommandPalette from './CommandPalette'
import UserAvatar from './UserAvatar'
import { ConsultProvider, WaitingCount } from './consults'
import { NotifProvider, useNotifs } from './notifs'
import { AdminProvider, useAdmin, AccessDenied, ROUTE_MODULE } from './admins'

const SHORTCUTS = [['Ctrl + K  or  /', 'Open search'], ['?', 'Open this help'], ['Esc', 'Close a menu, dialog or panel'], ['Enter', 'Send a message to the AI assistant'], ['Shift + Enter', 'New line in a message'], ['Tab / Shift + Tab', 'Move between controls']]

// Log out: with the API, end the server session (refresh cookie revoked) before leaving the portal
function useSignOut() {
  const { logout } = useSession(); const toast = useToast()
  return async () => { try { await logout() } catch (e) { toast(`You are still signed in. ${e.message}`, 'error') } }      // Shell then opens the login page
}

function useOutside(ref, cb) {
  useEffect(() => {
    const h = e => ref.current && !ref.current.contains(e.target) && cb()
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [ref, cb])
}

// "Need help?" card at the bottom of every sidebar (reference design): citizens go to the AI assistant, lawyers write to the administrators
const HELP_CARD = { user: ['Need Help?', 'Chat with our AI Agent'], lawyer: ['Need Support?', 'Contact Admin', '/lawyer/complaints'] }
function Sidebar({ open, close, portal }) {
  const { can } = useAdmin()
  const navigate = useNavigate(); const signOut = useSignOut()
  const [logout, setLogout] = useState(false)
  const items = NAV[portal].flatMap(g => g.items).filter(it => it.side !== false && (!it.mod || can(it.mod)))
  if (portal === 'admin') return (   // the admin sidebar ends with Log out instead of a help card (reference picture)
    <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Main menu"><div className="sb-panel">
      <nav className="sb-nav" aria-label={PORTALS[portal].label}>
        {items.map(it => (
          <NavLink key={it.to} to={`/${portal}/${it.to}`} onClick={close} className={({ isActive }) => `sb-link ${isActive ? 'active' : ''}`}>
            <it.icon size={20} strokeWidth={2} className="ic" aria-hidden="true" /><span className="txt">{it.label}</span>
          </NavLink>))}
      </nav>
      <button type="button" className="sb-link sb-logout" onClick={() => setLogout(true)}><LogOut size={20} className="ic" aria-hidden="true" /><span className="txt">Logout</span></button>
      <Modal open={logout} onClose={() => setLogout(false)} label="Log out">
        <h3>Log out?</h3>
        <p className="muted sub">You can sign in again at any time.</p>
        <div className="m-actions"><Btn onClick={() => setLogout(false)} data-autofocus>Stay signed in</Btn><Btn variant="primary" onClick={signOut}>Log out</Btn></div>
      </Modal>
    </div></aside>
  )
  const [t, d, to = '/user/advisor'] = HELP_CARD[portal]
  const inner = <><span className="sb-help-ic"><Headset size={22} aria-hidden="true" /></span><b>{t}</b><small>{d}</small></>
  return (
    <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Main menu"><div className="sb-panel">
      <nav className="sb-nav" aria-label={PORTALS[portal].label}>
        {items.map(it => (
          <NavLink key={it.to} to={`/${portal}/${it.to}`} onClick={close} className={({ isActive }) => `sb-link ${isActive ? 'active' : ''}`}>
            <it.icon size={20} strokeWidth={2} className="ic" aria-hidden="true" />
            <span className="txt">{it.label}{it.dot && <i className="sb-dot" aria-hidden="true" />}{it.dot && <span className="sr-only"> (new answers available)</span>}</span>{it.badge && <span className="sb-badge" aria-label={`${it.badge} waiting`}>{it.badge}</span>}{it.to === 'messages' && <WaitingCount />}
          </NavLink>
        ))}
      </nav>
      <Link to={to} className="sb-help" onClick={close}>{inner}</Link>
    </div></aside>
  )
}

const FAQ = {
  lawyer: [['How do I get new clients?', 'Citizens send requests from Find a Lawyer or after the AI assistant recommends you. New requests appear in Consultation Requests.'], ['What can I see of a case?', 'Only the problem description and the items the citizen agreed to share. If the citizen stops sharing, your access ends.'], ['When can I chat with a client?', 'After you accept the request. Documents the client shares in that chat are visible only to you.'], ['Why is my profile not public?', 'An administrator must approve your bar council details first.']],
  admin: [['How do I verify a lawyer?', 'Open Lawyers, choose a pending lawyer, check the documents and approve or reject with a reason.'], ['Which sources does the AI use?', 'The answer service is planned. It will use only sources marked Verified in the Legal Knowledge Base.'], ['Where are actions recorded?', 'Every approval, suspension and source change is written to the Audit Log.']],
}
export function HelpDialog({ open, onClose, portal = 'user' }) {
  return (
    <Modal open={open} onClose={onClose} label="Help and keyboard shortcuts" wide>
      <div className="ico gold" style={{ width: 44, height: 44, borderRadius: 14, marginBottom: 12 }}><HelpCircle size={20} /></div>
      <h3>Help &amp; shortcuts</h3>
      <p className="muted sub" style={{ marginBottom: 16 }}>This platform gives legal information about Pakistani property and family law. It does not replace a qualified lawyer. For anything urgent, contact a verified lawyer.</p>
      <div className="grid g2" style={{ gap: 18 }}>
        <div>
          <b style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}><BookOpen size={16} color="#0B7F57" />Common questions</b>
          {(FAQ[portal] || [['How do I ask a question?', 'Open “Ask AI Assistant”, describe what happened in your own words, and choose your province if it asks.'],
            ['Where do the answers come from?', 'From Pakistani Acts and Ordinances that an administrator has verified. The assistant quotes the sections word for word and links to the official text. If nothing matches, it says so.'],
            ['Who can see my case?', 'Only you. A lawyer sees your case summary only after you give consent.'],
            ['How do I get a lawyer?', 'In the AI chat, Agent mode recommends verified lawyers for your problem; press Connect. If you already know your problem, use Find a Lawyer and send a request directly.'],
            ['Where do I share documents?', 'Keep your files in My Documents. To share one with a lawyer, use the private chat in Messages after the lawyer accepts.']]).map(([q, a]) =>
            <details key={q} className="faq"><summary>{q}</summary><p>{a}</p></details>)}
        </div>
        <div>
          <b style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}><Keyboard size={16} color="#0B7F57" />Keyboard shortcuts</b>
          <table className="kbd-table"><tbody>{SHORTCUTS.map(([k, d]) => <tr key={k}><td><span className="kbd">{k}</span></td><td>{d}</td></tr>)}</tbody></table>
          {portal === 'user' && <div className="callout gold" style={{ marginTop: 14, fontSize: 12.5 }}><Phone size={15} color="#0B7F57" /><span>Need a person? Use “Find a Lawyer” to request a consultation with a verified advocate.</span></div>}
        </div>
      </div>
      <div className="m-actions"><Btn variant="primary" onClick={onClose} data-autofocus>Close</Btn></div>
    </Modal>
  )
}

function Topbar({ openMobile, openCmd, openHelp, mobileOpen, portal }) {
  const navigate = useNavigate()
  const { me } = useAdmin(); const { user } = useSession(); const signOut = useSignOut()
  const meta = portal === 'admin' && me ? { ...PORTALS.admin, user: me.name, role: me.role, email: me.email } : { ...PORTALS[portal], user: user.fullName, email: user.email }; const base = '/' + portal; const settingsTo = portal === 'lawyer' ? '/lawyer/profile' : base + '/settings'
  const short = portal === 'user' ? firstName(user.fullName) : portal === 'admin' ? (me?.role === 'Super Admin' ? 'Super Admin' : meta.user) : meta.user.replace(/^Adv\. /, '')
  const [menu, setMenu] = useState(null)
  const { items: notifs, markRead, markAll } = useNotifs()
  const [logout, setLogout] = useState(false)
  const ref = useRef(null)
  useOutside(ref, () => setMenu(null))
  useEffect(() => { if (!menu) return; const h = e => e.key === 'Escape' && setMenu(null); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [menu])
  const unread = notifs.filter(n => n.unread).length
  return (
    <header className="topbar" ref={ref}>
      <button className="icon-btn mobile-only" onClick={openMobile} aria-label="Open main menu" aria-expanded={mobileOpen}><Menu size={20} /></button>
      <Link to={`${base}/dashboard`} className="tb-brand" title="Go to dashboard"><Logo size={40} strokeWidth={1.6} /><span>AI Legal Advisor<br />and Analyzer</span></Link>
      <div className="spacer" />
      {portal !== 'admin' && <Link to={`${base}/messages`} className="icon-btn" title="Messages"><MessageSquare size={21} aria-hidden="true" /><span className="sr-only">Messages</span><WaitingCount className="tb-count" /></Link>}
      <div style={{ position: 'relative' }}>
        <button className="icon-btn" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} aria-expanded={menu === 'n'} aria-haspopup="true" onClick={() => setMenu(menu === 'n' ? null : 'n')}><Bell size={21} strokeWidth={2} />{unread > 0 && <span className="dot" />}</button>
        <AnimatePresence>
          {menu === 'n' && (
            <motion.div className="menu" style={{ width: 340 }} initial={{ opacity: 0, y: -6, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .15 }}>
              <div className="menu-h" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><b>Notifications</b>
                <button className="muted" style={{ fontSize: 12, fontWeight: 700, display: 'flex', gap: 5, alignItems: 'center' }} disabled={!unread} onClick={markAll}><CheckCheck size={14} />Mark all read</button></div>
              {notifs.length === 0 ? <div className="empty" style={{ padding: 24 }}><Illustration kind="bell" size={70} /><p>You are all caught up.</p></div> :
                notifs.slice(0, 4).map(n => <button key={n.id} className={`notif ${n.unread ? 'unread' : ''}`} onClick={() => { markRead(n.id); setMenu(null); n.to && navigate(n.to) }}>
                  <span className="ico gold" style={{ width: 30, height: 30 }}><Bell size={14} /></span>
                  <span style={{ flex: 1, textAlign: 'left' }}><b style={{ display: 'block' }}>{n.t}{n.unread && <span className="sr-only"> (unread)</span>}</b><span className="muted">{n.d}</span><span className="muted" style={{ display: 'block', fontSize: 11, marginTop: 2 }}>{n.time}</span></span></button>)}
              {<Link to={`${base}/notifications`} className="menu-all" onClick={() => setMenu(null)}>See all notifications <ChevronRight size={14} /></Link>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div style={{ position: 'relative' }}>
        <button className="tb-user" onClick={() => setMenu(menu === 'p' ? null : 'p')} aria-haspopup="true" aria-expanded={menu === 'p'}>{portal === 'user' ? <Avatar name={short} size={36} /> : <Avatar name={short} size={36} />}<span><b>{short}</b></span><ChevronDown size={16} className="tb-chev" aria-hidden="true" /></button>
        <AnimatePresence>
          {menu === 'p' && (
            <motion.div className="menu" initial={{ opacity: 0, y: -6, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .15 }}>
              <div className="menu-h"><b>{meta.user}</b><span className="muted">{meta.email}</span></div><hr />
              <button className="mi" onClick={() => { setMenu(null); navigate(settingsTo) }}><User size={16} />My profile</button>
              <button className="mi" onClick={() => { setMenu(null); navigate(portal === 'user' ? '/user/settings?tab=Accessibility' : base + '/settings') }}><Settings size={16} />{portal === 'user' ? <>Accessibility &amp; settings</> : 'Settings'}</button>
              <button className="mi" onClick={() => { setMenu(null); openHelp() }}><HelpCircle size={16} />Help &amp; shortcuts</button><hr />
              <button className="mi danger" onClick={() => { setMenu(null); setLogout(true) }}><LogOut size={16} />Log out</button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <Modal open={logout} onClose={() => setLogout(false)} label="Log out">
        <div className="ico gold" style={{ width: 44, height: 44, borderRadius: 14, marginBottom: 12 }}><LogOut size={20} /></div>
        <h3>Log out?</h3>
        <p className="muted sub">Your cases and conversations are saved. You can sign in again at any time.</p>
        <div className="m-actions"><Btn onClick={() => setLogout(false)} data-autofocus>Stay signed in</Btn><Btn variant="primary" onClick={signOut}>Log out</Btn></div>
      </Modal>
    </header>
  )
}

const crumb = p => /^[a-f0-9]{24}$/.test(p) ? 'Details' : decodeURIComponent(p)      // a database id says nothing to a person
function Crumbs({ portal }) {
  const loc = useLocation(); const names = portal === 'user' ? { ...CRUMBS, ...CRUMBS_USER } : CRUMBS
  const parts = loc.pathname.split('/').filter(Boolean).slice(1)
  if (parts.length === 0 || (parts.length === 1 && parts[0] === 'dashboard')) return null
  const items = [['Home', `/${portal}/dashboard`], ...parts.map((p, i) => [names[p] || crumb(p), `/${portal}/` + parts.slice(0, i + 1).join('/')])]
  return (
    <nav className="crumbs" aria-label="Breadcrumb"><ol>
      {items.map(([t, to], i) => <li key={to}>{i < items.length - 1 ? <><Link to={to}>{t}</Link><ChevronRight size={13} aria-hidden="true" /></> : <span aria-current="page">{t}</span>}</li>)}
    </ol></nav>
  )
}

// Until an administrator approves the licence, a lawyer can only complete the profile. The server refuses the rest too.
const OPEN_BEFORE_APPROVAL = ['complaints', 'dashboard', 'profile', 'documents', 'settings', 'notifications']
const WAIT = {
  pending: ['Your licence is being checked', 'An administrator is reviewing your application. This page opens as soon as you are approved.'],
  documents_requested: ['More documents are needed', 'An administrator asked for more documents. Read the message in Notifications, then upload them.'],
  rejected: ['Your application was not approved', 'Read the reason in Notifications. You can upload corrected documents to be reviewed again.'],
  suspended: ['Your account is suspended', 'Your profile is hidden and client work is paused. Contact the administrator for help.'],
}
export function NotApproved() {
  const { user, reload } = useSession(); const s = user.lawyer?.verificationStatus || 'pending'
  useEffect(() => { reload().catch(() => {}); const t = setInterval(() => reload().catch(() => {}), 30000); return () => clearInterval(t) }, [reload])
  const [t, d] = WAIT[s] || WAIT.pending
  return (
    <div className="denied" role="status">
      <span className="denied-ic"><ShieldCheck size={30} aria-hidden="true" /></span>
      <h1>{t}</h1><p>{d}</p>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>{s !== 'suspended' && <Link to="/lawyer/documents" className="btn primary">My documents</Link>}<Link to="/lawyer/notifications" className="btn">Notifications</Link></div>
    </div>
  )
}

// admin pages the signed-in admin has no permission for show a clear message, also when the URL is typed directly
function Guarded({ portal }) {
  const { can } = useAdmin(); const loc = useLocation()
  const mod = portal === 'admin' && ROUTE_MODULE[loc.pathname.split('/')[2]]
  const { user } = useSession()
  if (portal === 'lawyer' && user.lawyer?.verificationStatus !== 'approved' && !OPEN_BEFORE_APPROVAL.includes(loc.pathname.split('/')[2])) return <NotApproved />
  return mod && !can(mod) ? <AccessDenied /> : <Outlet />
}

// With the API running, a portal opens only for its own signed-in role; otherwise the login page.
export default function Shell({ portal = 'user' }) {
  const { status, user, left } = useSession(); const loc = useLocation()
  if (status === 'checking') return <div style={{ padding: 40 }}><PageSkeleton /></div>
  // after login the person returns to the page they asked for, except when they chose to log out
  if (!user) return <Navigate to={portal === 'admin' ? '/admin/login' : '/login'} replace state={left ? null : { from: loc.pathname + loc.search }} />
  if (user.portal !== portal) return <Navigate to={PORTAL_HOME[user.portal]} replace />
  return <PortalShell portal={portal} key={user.id} />
}

function PortalShell({ portal }) {
  const Admin = portal === 'admin' ? AdminProvider : ConsultProvider      // admins have no private chats
  const { user: me } = useSession()
  const [mobile, setMobile] = useState(false)
  const loc = useLocation()
  const [cmd, setCmd] = useState(false)
  const [help, setHelp] = useState(false)
  const [announce, setAnnounce] = useState('')
  const reduce = readPrefs().motion
  useEffect(() => {
    const h = e => {
      const typing = /input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCmd(c => !c) }
      else if (!typing && e.key === '/') { e.preventDefault(); setCmd(true) }
      else if (!typing && e.key === '?') { e.preventDefault(); setHelp(true) }
    }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [])
  useEffect(() => { document.documentElement.dataset.portal = portal; document.documentElement.dataset.theme = 'light' }, [portal])
  useLayoutEffect(() => {   // default title for every page; pages with a PageHeader replace it with their own heading
    const segs = loc.pathname.split('/').filter(Boolean).slice(1); const names = portal === 'user' ? { ...CRUMBS, ...CRUMBS_USER } : CRUMBS
    const label = segs.length > 1 ? `${crumb(segs[segs.length - 1])} · ${names[segs[0]] || segs[0]}` : (names[segs[0]] || 'Dashboard')
    document.title = `${label} · AI Legal Advisor and Analyzer`
  }, [loc.pathname])
  useEffect(() => {
    document.querySelector('.content')?.scrollTo(0, 0)
    setMobile(false)
    const seg = loc.pathname.split('/')[2]
    const name = (portal === 'user' ? { ...CRUMBS, ...CRUMBS_USER } : CRUMBS)[seg] || 'Page'
    if (seg === 'dashboard') document.title = 'Dashboard · AI Legal Advisor and Analyzer'
    const t = setTimeout(() => setAnnounce(`${name} page loaded`), 300)
    return () => clearTimeout(t)
  }, [loc.pathname])
  return (
    <NotifProvider portal={portal}><Admin>
    <MotionConfig reducedMotion={reduce ? 'always' : 'user'}>
    <div className="app">
      <a href="#main" className="skip">Skip to main content</a>
      <div className="sr-only" aria-live="polite">{announce}</div>
      <CommandPalette portal={portal} open={cmd} onClose={() => setCmd(false)} openHelp={() => setHelp(true)} />
      <HelpDialog portal={portal} open={help} onClose={() => setHelp(false)} />
      <div className="app-frame">
      <Topbar portal={portal} openMobile={() => setMobile(true)} mobileOpen={mobile} openCmd={() => setCmd(true)} openHelp={() => setHelp(true)} />
      <div className="app-body">
        {mobile && <div className="drawer-ov" style={{ zIndex: 25 }} onClick={() => setMobile(false)} />}
        <Sidebar portal={portal} open={mobile} close={() => setMobile(false)} />
        <main className="content" id="main" tabIndex={-1}>
          <Crumbs portal={portal} />
          {me?.mustChangePassword && <div className="callout" role="status" style={{ marginBottom: 16 }}><ShieldCheck size={16} aria-hidden="true" /><span>You are using a starting password. <Link to={`/${portal}/settings?tab=Security`}>Choose your own password now</Link> under Settings, Security.</span></div>}
          {/* no exit animation: the old frame would show the new page too, so it would load twice and lose what was typed */}
          <motion.div key={loc.pathname} className="page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .2 }}>
            <Guarded portal={portal} />
          </motion.div>
          <footer className="app-foot"><ShieldCheck size={14} aria-hidden="true" />Legal information only. It does not replace advice from a qualified lawyer. Your data is stored securely on the server.{portal !== 'admin' && <> <Link to={`/${portal}/complaints`}>Report a problem</Link></>}</footer>
        </main>
      </div>
      </div>
    </div>
    </MotionConfig>
    </Admin></NotifProvider>
  )
}
