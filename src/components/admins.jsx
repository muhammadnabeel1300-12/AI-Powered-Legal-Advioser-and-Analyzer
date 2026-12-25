import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ShieldOff, ArrowLeft } from 'lucide-react'
import { useSession } from './session'
import { api, stamp } from '../lib/api'

// Admin roles and permissions come from the server (administrators / roles / permissions collections).
// Super Admin: everything. Permissioned Admin: only the modules and actions the Super Admin ticked.
export const MODULES = [
  { key: 'users', label: 'User Management', actions: ['view', 'suspend', 'delete'] },
  { key: 'lawyers', label: 'Lawyer Management', actions: ['view', 'verify', 'suspend', 'delete'] },
  { key: 'cases', label: 'Case Management', actions: ['view'] },
  { key: 'complaints', label: 'Complaints', actions: ['view', 'manage'] },
  { key: 'documents', label: 'Document Overview', actions: ['view'] },
  { key: 'moderation', label: 'Moderation', actions: ['view', 'remove'] },
  { key: 'kb', label: 'Legal Knowledge Base', actions: ['view', 'add', 'verify', 'retire'] },
  { key: 'ai', label: 'AI Monitoring', actions: ['view'] },
  { key: 'reports', label: 'Reports and Analytics', actions: ['view', 'export'] },
  { key: 'audit', label: 'Audit Log', actions: ['view'] },
  { key: 'settings', label: 'Platform Settings', actions: ['edit'] },
]
export const ACTION_LABEL = { view: 'View', manage: 'Answer and close', suspend: 'Suspend / activate', delete: 'Delete', verify: 'Verify', remove: 'Remove content', add: 'Add source', retire: 'Retire source', export: 'Export', edit: 'Change platform settings' }

// page segment → module. Pages not listed (dashboard, notifications, settings) are open to every admin;
// in Settings only the Platform tab needs the 'settings' permission.
export const ROUTE_MODULE = { users: 'users', lawyers: 'lawyers', cases: 'cases', moderation: 'moderation', 'knowledge-base': 'kb', 'ai-monitoring': 'ai', analytics: 'reports', reports: 'reports', 'audit-log': 'audit', complaints: 'complaints', documents: 'documents', system: 'admins', admins: 'admins', activity: 'admins', 'lawyer-decisions': 'admins' }

const Ctx = createContext(null)
/* The server enforces every permission; these checks only hide and disable controls. */
const ROLE_LABEL = { super_admin: 'Super Admin', admin: 'Permissioned Admin' }
const toPerms = list => (list || []).reduce((m, code) => { const [mod, act] = code.split('.'); (m[mod] = m[mod] || []).push(act); return m }, {})
const fromPerms = perms => Object.entries(perms || {}).flatMap(([mod, acts]) => acts.map(a => `${mod}.${a}`))
const DECISION_API = { Approved: 'approved', Rejected: 'rejected', 'Documents requested': 'documents_requested', Suspended: 'suspended', Reinstated: 'reinstated' }
const DECISION_LABEL = Object.fromEntries(Object.entries(DECISION_API).map(([k, v]) => [v, k]))
// one audit record from the server -> a readable row (Audit Log, Activity Log)
const WORDS = { 'auth.login': 'Signed in', 'auth.logout_all': 'Signed out everywhere', 'user.register': 'Registered', 'user.verify': 'Confirmed the account code' }
const TYPE = { administrator: 'Admin', platform_settings: 'Platform settings' }
export const auditRow = x => ({
  id: x.id, actorId: x.actorId, actor: x.actorName || 'System', role: { super_admin: 'Super Admin', admin: 'Permissioned Admin', lawyer: 'Lawyer', citizen: 'Citizen' }[x.actorRole] || 'System',
  action: WORDS[x.action] || x.action.replace(/[._]/g, ' ').replace(/^\w/, c => c.toUpperCase()), category: x.category || '', time: stamp(x.createdAt),
  target: [TYPE[x.targetType] || (x.targetType || '').replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase()), x.targetName || (/^[0-9a-f]{24}$/.test(x.targetId || '') ? '' : x.targetId)].filter(Boolean).join(' · ') || '—',
})

export function AdminProvider({ children }) {
  const { user } = useSession()
  const isSuper = user?.admin?.roleCode === 'super_admin'
  const me = useMemo(() => ({ id: user.admin?.id, userId: user.id, name: user.fullName, email: user.email, role: ROLE_LABEL[user.admin?.roleCode] || 'Permissioned Admin',
    status: 'Active', perms: toPerms(user.admin?.permissions) }), [user])
  const [admins, setAdmins] = useState([me])
  const [decisions, setDecisions] = useState([])
  const loadAdmins = useCallback(() => isSuper && api.all('/admin/admins').then(r => setAdmins(r.items.map(a => ({
    id: a.id, userId: a.userId, name: a.fullName, email: a.email, role: ROLE_LABEL[a.roleCode], status: a.status === 'active' ? 'Active' : 'Inactive',
    added: (a.createdAt || '').slice(0, 10), perms: toPerms(a.permissions) })))).catch(() => {}), [isSuper])
  const loadDecisions = useCallback(() => isSuper && api.get('/admin/lawyer-decisions?limit=100').then(r => setDecisions(r.items.map((d, i) => ({
    id: `DEC-${String(r.total - i).padStart(3, '0')}`, lawyerId: d.lawyerId, lawyer: d.lawyer, bar: d.barCouncil, enrol: d.enrolmentNo, spec: '', city: d.city,
    decision: DECISION_LABEL[d.decision] || d.decision, reason: d.reason || '', adminId: d.adminId, admin: d.admin, role: ROLE_LABEL[d.adminRole] || d.adminRole, time: stamp(d.at) })))).catch(() => {}), [isSuper])
  useEffect(() => { loadAdmins(); loadDecisions() }, [loadAdmins, loadDecisions])
  const can = useCallback((mod, act = 'view') => isSuper || (mod !== 'admins' && (user.admin?.permissions || []).includes(`${mod}.${act}`)), [isSuper, user])
  const decide = useCallback(async (l, decision, reason = '') => {
    const why = reason.trim() || (decision === 'Approved' ? null : `${decision} by an administrator`)
    await api.post(`/admin/lawyers/${l.id}/decision`, { decision: DECISION_API[decision] || decision, reason: why })
    loadDecisions()
  }, [loadDecisions])
  // new admins: always Permissioned Admin (a Super Admin cannot be created from the web); `password` is the temporary password
  const save = useCallback(async a => {
    if (a.userId || admins.some(x => x.id === a.id && x.userId)) await api.patch(`/admin/admins/${a.id}`, { permissions: fromPerms(a.perms), status: a.status === 'Inactive' ? 'inactive' : 'active' })
    else await api.post('/admin/admins', { fullName: a.name, email: a.email, password: a.password, permissions: fromPerms(a.perms) })
    await loadAdmins()
  }, [admins, loadAdmins])
  const remove = useCallback(async id => { await api.patch(`/admin/admins/${id}`, { status: 'inactive' }); await loadAdmins() }, [loadAdmins])
  return <Ctx.Provider value={{ admins, me, isSuper, can, decisions, decide, save, remove }}>{children}</Ctx.Provider>
}

// outside the admin portal there is no provider: everything is allowed (the check only applies to admins)
const OPEN = { admins: [], me: null, isSuper: true, can: () => true, decisions: [], decide: () => {}, save: () => {}, remove: () => {} }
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
