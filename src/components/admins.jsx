import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { ShieldOff, ArrowLeft } from 'lucide-react'
import { LAWYER_DECISIONS } from '../data/mock'

// Admin roles and permissions (prototype: stored in localStorage, the back end will enforce them later).
// Super Admin: everything. Permissioned Admin: only the modules and actions the Super Admin ticked.
export const MODULES = [
  { key: 'users', label: 'User Management', actions: ['view', 'suspend', 'delete'] },
  { key: 'lawyers', label: 'Lawyer Management', actions: ['view', 'verify', 'suspend', 'delete'] },
  { key: 'cases', label: 'Case Management', actions: ['view'] },
  { key: 'moderation', label: 'Moderation', actions: ['view', 'remove'] },
  { key: 'kb', label: 'Legal Knowledge Base', actions: ['view', 'add', 'verify', 'retire'] },
  { key: 'ai', label: 'AI Monitoring', actions: ['view'] },
  { key: 'reports', label: 'Reports and Analytics', actions: ['view', 'export'] },
  { key: 'audit', label: 'Audit Log', actions: ['view'] },
  { key: 'settings', label: 'Platform Settings', actions: ['edit'] },
]
export const ACTION_LABEL = { view: 'View', suspend: 'Suspend / activate', delete: 'Delete', verify: 'Verify', remove: 'Remove content', add: 'Add source', retire: 'Retire source', export: 'Export', edit: 'Change platform settings' }

// page segment → module. Pages not listed (dashboard, notifications, settings) are open to every admin;
// in Settings only the Platform tab needs the 'settings' permission.
export const ROUTE_MODULE = { users: 'users', lawyers: 'lawyers', cases: 'cases', moderation: 'moderation', 'knowledge-base': 'kb', 'ai-monitoring': 'ai', analytics: 'reports', reports: 'reports', 'audit-log': 'audit', admins: 'admins', activity: 'admins', 'lawyer-decisions': 'admins' }

const SEED = [
  { id: 'ADM-01', name: 'Hamza Rauf', email: 'admin@example.com', role: 'Super Admin', status: 'Active', added: '2026-09-01', perms: {} },
  { id: 'ADM-02', name: 'Maryam Khalid', email: 'maryam@example.com', role: 'Permissioned Admin', status: 'Active', added: '2026-09-20',
    perms: { users: ['view', 'suspend'], lawyers: ['view', 'verify'], cases: ['view'], kb: ['view', 'verify', 'retire'], reports: ['view'], audit: ['view'] } },
  { id: 'ADM-03', name: 'Usman Tariq', email: 'usman@example.com', role: 'Permissioned Admin', status: 'Inactive', added: '2026-10-12',
    perms: { cases: ['view'], reports: ['view'] } },
]
export const ADMIN_PASSWORD = 'Admin@123'   // demo only: every seeded admin uses it
const KEY = 'ala-admins', ME = 'ala-admin-me', LOG = 'ala-admin-audit', DEC = 'ala-lawyer-decisions'
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage unavailable */ } }

export const loadAdmins = () => read(KEY, SEED)
export const setAdminSession = id => write(ME, id)
// sign-in is recorded before the admin portal (and its provider) opens
export const logAdminSignIn = (admin, how = 'Signed in') => write(LOG, [[admin.name, how, 'Admin portal', stamp(), admin.id, admin.role], ...read(LOG, [])])
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}` }

const Ctx = createContext(null)
export function AdminProvider({ children }) {
  const [admins, setAdmins] = useState(loadAdmins)
  const [meId] = useState(() => read(ME, 'ADM-01'))
  const [log, setLog] = useState(() => read(LOG, []))
  const [decisions, setDecisions] = useState(() => read(DEC, LAWYER_DECISIONS))
  useEffect(() => write(KEY, admins), [admins])
  useEffect(() => write(LOG, log), [log])
  useEffect(() => write(DEC, decisions), [decisions])
  const me = admins.find(a => a.id === meId) || admins[0]
  const isSuper = me.role === 'Super Admin'
  const can = useCallback((mod, act = 'view') => {
    if (isSuper) return true
    if (mod === 'admins') return false
    return (me.perms[mod] || []).includes(act)
  }, [me, isSuper])
  // entry: [admin name, action, target, time, admin id, admin role]
  const audit = (action, target) => setLog(l => [[me.name, action, target, stamp(), me.id, me.role], ...l])
  // one verification decision on a lawyer: Approved, Rejected, Documents requested or Suspended (append-only)
  const decide = (l, decision, reason = '') => setDecisions(d => [{
    id: `DEC-${String(d.reduce((m, x) => Math.max(m, +x.id.slice(4) || 0), 0) + 1).padStart(3, '0')}`,
    lawyerId: l.id, lawyer: l.name, bar: l.bar, enrol: l.enrol, spec: l.spec, city: l.city,
    decision, reason: reason.trim(), adminId: me.id, admin: me.name, role: me.role, time: stamp(),
  }, ...d])
  const save = a => setAdmins(list => list.some(x => x.id === a.id) ? list.map(x => x.id === a.id ? a : x) : [...list, a])
  const remove = id => setAdmins(list => list.filter(x => x.id !== id))
  const nextId = () => `ADM-${String(Math.max(0, ...admins.map(a => +a.id.slice(4))) + 1).padStart(2, '0')}`
  return <Ctx.Provider value={{ admins, me, isSuper, can, audit, log, decisions, decide, save, remove, nextId }}>{children}</Ctx.Provider>
}
// outside the admin portal there is no provider: everything is allowed (the check only applies to admins)
const OPEN = { admins: [], me: null, isSuper: true, can: () => true, audit: () => {}, log: [], decisions: [], decide: () => {}, save: () => {}, remove: () => {}, nextId: () => '' }
export const useAdmin = () => useContext(Ctx) || OPEN

export const NO_PERM = 'Your admin account does not have permission for this action. Ask the Super Admin.'

export function AccessDenied() {
  return (
    <div className="denied" role="alert">
      <span className="denied-ic"><ShieldOff size={30} aria-hidden="true" /></span>
      <h1>You do not have access to this page</h1>
      <p>Your admin account cannot open this section. If you need it for your work, ask the Super Admin to give you permission in Admin Management.</p>
      <Link to="/admin/dashboard" className="btn primary"><ArrowLeft size={16} />Back to dashboard</Link>
    </div>
  )
}

// shown at the top of a page when the admin can view it but some actions are switched off
export function LimitedNote({ mod }) {
  const { can, isSuper } = useAdmin()
  if (isSuper) return null
  const m = MODULES.find(x => x.key === mod)
  const off = m.actions.filter(a => a !== 'view' && !can(mod, a))
  if (!off.length) return null
  return <div className="callout info" style={{ marginBottom: 14 }}><ShieldOff size={16} aria-hidden="true" /><span>View only for some actions. Turned off for your account: <b>{off.map(a => ACTION_LABEL[a]).join(', ')}</b>.</span></div>
}
