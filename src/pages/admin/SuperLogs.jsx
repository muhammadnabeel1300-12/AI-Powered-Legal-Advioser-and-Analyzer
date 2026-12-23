import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Download, Activity, BadgeCheck, XCircle, FilePlus, Ban, ListChecks } from 'lucide-react'
import { PageHeader, Btn, Avatar, Badge, Status, Tabs, useTable, SearchBox, Th, Pager, useToast, Empty, PageSkeleton } from '../../components/ui'
import { useAdmin, auditRow } from '../../components/admins'
import { api } from '../../lib/api'
import { saveCsv } from '../../lib/files'

// Super Admin only (route guarded in Shell through ROUTE_MODULE → 'admins')

/* ---------- helpers ---------- */
const CATEGORY = [
  [/lawyer|application|documents requested/i, 'Lawyers'],
  [/user/i, 'Users'],
  [/source|re-index/i, 'Knowledge Base'],
  [/review|content/i, 'Moderation'],
  [/administrator|admin|permission/i, 'Admin Management'],
  [/sign/i, 'Sign-in'],
]
const categoryOf = action => (CATEGORY.find(([re]) => re.test(action)) || [null, 'Other'])[1]
const toneOf = action => /Reject|Suspend|Deactivat|Delet|Retire|Remove/i.test(action) ? 'danger' : /request/i.test(action) ? 'warning' : /Sign/i.test(action) ? 'info' : 'success'

function AdminCell({ name, id, role }) {
  return <div className="cell-user"><Avatar name={name} size={32} /><div><b>{name}</b><span>{id || '—'}{role ? ` · ${role}` : ''}</span></div></div>
}

/* ---------- 1. Admin Activity Log: which admin did what, and when ---------- */
export function AdminActivity() {
  const { admins } = useAdmin()
  const toast = useToast()
  const [log, setLog] = useState(null)
  const [admin, setAdmin] = useState('All')
  const [cat, setCat] = useState('All')
  useEffect(() => { api.all('/admin/activity').then(r => setLog(r.items.map(auditRow))).catch(e => { setLog([]); toast(e.message, 'error') }) }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const all = (log || []).map(a => ({ key: a.id, admin: a.actor, action: a.action, target: a.target, time: a.time, adminId: a.actorId, role: a.role, cat: categoryOf(a.action) }))
  const rows = all.filter(r => (admin === 'All' || r.adminId === admin) && (cat === 'All' || r.cat === cat))
  const t = useTable(rows, { searchKeys: ['action', 'target', 'admin', 'adminId'], pageSize: 10 })
  const cats = ['All', ...new Set(CATEGORY.map(c => c[1])), 'Other']

  // one summary card per admin
  const summary = admins.map(a => {
    const mine = all.filter(r => r.adminId === a.userId)
    return { ...a, count: mine.length, last: mine.reduce((m, r) => r.time > m ? r.time : m, '') }
  })
  if (!log) return <PageSkeleton />
  const exportCsv = () => { saveCsv('admin-activity-log.csv', ['Time', 'Admin ID', 'Admin', 'Role', 'Category', 'Action', 'Target'], rows.map(r => [r.time, r.adminId, r.admin, r.role, r.cat, r.action, r.target])); toast(`Exported ${rows.length} entries`) }

  return (
    <>
      <PageHeader eyebrow="Super Admin" title="Admin Activity Log" desc="Every action taken by every admin: who did it, what they changed and when. Entries cannot be edited or deleted.">
        <Btn icon={Download} onClick={exportCsv} disabled={!rows.length}>Export CSV</Btn>
      </PageHeader>

      <div className="sa-admins" role="list" aria-label="Activity per admin">
        {summary.map(a => (
          <button key={a.id} type="button" role="listitem" className={`sa-admin ${admin === a.userId ? 'on' : ''}`} aria-pressed={admin === a.userId} onClick={() => setAdmin(admin === a.userId ? 'All' : a.userId)}>
            <Avatar name={a.name} size={40} />
            <span className="sa-admin-t"><b>{a.name}</b><small>{a.email} · {a.role}</small><small>{a.last ? `Last active ${a.last}` : 'No activity yet'}</small></span>
            <span className="sa-admin-n"><b>{a.count}</b><small>actions</small></span>
            {a.status !== 'Active' && <Status s={a.status} />}
          </button>))}
      </div>

      <div className="tbl-wrap">
        <div className="tbl-bar">
          <SearchBox value={t.q} onChange={t.setQ} placeholder="Search action, target or admin" />
          <select className="select" style={{ width: 200 }} value={admin} onChange={e => setAdmin(e.target.value)} aria-label="Filter by admin">
            <option value="All">All admins</option>{admins.map(a => <option key={a.id} value={a.userId}>{a.name} ({a.email})</option>)}
          </select>
          <select className="select" style={{ width: 180 }} value={cat} onChange={e => setCat(e.target.value)} aria-label="Filter by category">
            {cats.map(c => <option key={c} value={c}>{c === 'All' ? 'All categories' : c}</option>)}
          </select>
        </div>
        {rows.length ? <div className="tbl-scroll"><table>
          <thead><tr><Th t={t} k="time">Date and time</Th><Th t={t} k="admin">Admin</Th><Th t={t} k="cat">Category</Th><Th t={t} k="action">Action</Th><Th>Target</Th></tr></thead>
          <tbody>{t.view.map(r => (
            <tr key={r.key}>
              <td className="num muted" style={{ whiteSpace: 'nowrap' }}>{r.time}</td>
              <td><AdminCell name={r.admin} id={admins.find(a => a.userId === r.adminId)?.email} role={r.role} /></td>
              <td className="muted">{r.cat}</td>
              <td><Badge tone={toneOf(r.action)}>{r.action}</Badge></td>
              <td>{r.target}</td>
            </tr>))}</tbody>
        </table></div> : <Empty kind="doc" title="No activity found" text="Change the admin, category or search to see more entries." />}
        {rows.length > 0 && <Pager t={t} />}
      </div>
    </>
  )
}

/* ---------- 2. Lawyer Approvals: which admin approved / rejected which lawyer ---------- */
const DECISIONS = ['Approved', 'Rejected', 'Documents requested', 'Suspended', 'Reinstated']
const DEC_TONE = { Approved: 'success', Rejected: 'danger', 'Documents requested': 'warning', Suspended: 'danger', Reinstated: 'success' }
const DEC_ICON = { Approved: BadgeCheck, Rejected: XCircle, 'Documents requested': FilePlus, Suspended: Ban, Reinstated: BadgeCheck }

export function LawyerDecisions() {
  const { decisions, admins } = useAdmin()
  const toast = useToast()
  const [tab, setTab] = useState('All')
  const [admin, setAdmin] = useState('All')
  const n = k => decisions.filter(d => d.decision === k).length
  const rows = decisions.filter(d => (tab === 'All' || d.decision === tab) && (admin === 'All' || d.adminId === admin))
  const t = useTable(rows, { searchKeys: ['id', 'lawyerId', 'lawyer', 'enrol', 'bar', 'admin', 'adminId', 'reason'], pageSize: 8 })

  // totals per admin (every admin, even with no decisions yet, plus anyone found only in the history)
  const ids = [...new Set([...admins.map(a => a.userId), ...decisions.map(d => d.adminId)])]
  const perAdmin = ids.map(id => {
    const a = admins.find(x => x.userId === id), mine = decisions.filter(d => d.adminId === id)
    const c = Object.fromEntries(DECISIONS.map(k => [k, mine.filter(d => d.decision === k).length]))
    const decided = c.Approved + c.Rejected
    return { id, email: a?.email, name: a?.name || mine[0]?.admin, role: a?.role || mine[0]?.role, total: mine.length, ...c, rate: decided ? Math.round(c.Approved / decided * 100) : null, last: mine.reduce((m, d) => d.time > m ? d.time : m, '') }
  })

  const exportCsv = () => { saveCsv('lawyer-approvals.csv', ['Decision ID', 'Date and time', 'Lawyer ID', 'Lawyer', 'City', 'Bar council', 'Enrolment no.', 'Decision', 'Reason', 'Admin ID', 'Admin', 'Admin role'], rows.map(d => [d.id, d.time, d.lawyerId, d.lawyer, d.city, d.bar, d.enrol, d.decision, d.reason, d.adminId, d.admin, d.role])); toast(`Exported ${rows.length} decisions`) }

  const tiles = [['Total decisions', decisions.length, ListChecks, ''], ...DECISIONS.map(k => [k, n(k), DEC_ICON[k], DEC_TONE[k]])]
  return (
    <>
      <PageHeader eyebrow="Super Admin" title="Lawyer Approvals" desc="Which admin approved or rejected which lawyer, with lawyer ID, enrolment number, reason and time.">
        <Btn icon={Download} onClick={exportCsv} disabled={!rows.length}>Export CSV</Btn>
      </PageHeader>

      <div className="sa-tiles">
        {tiles.map(([l, v, I, tone]) => <div key={l} className={`sa-tile ${tone}`}><span className="ic"><I size={20} aria-hidden="true" /></span><b>{v}</b><small>{l}</small></div>)}
      </div>

      <section className="card" style={{ marginBottom: 18 }} aria-labelledby="per-admin">
        <h3 id="per-admin" style={{ marginBottom: 4 }}>Decisions by admin</h3>
        <div className="card-sub" style={{ marginBottom: 12 }}>Approval rate = approved ÷ (approved + rejected). Click an admin to see only their decisions.</div>
        <div className="tbl-scroll"><table>
          <thead><tr><th>Admin</th><th className="num">Approved</th><th className="num">Rejected</th><th className="num">Documents requested</th><th className="num">Suspended</th><th className="num">Total</th><th className="num">Approval rate</th><th>Last decision</th></tr></thead>
          <tbody>{perAdmin.map(a => (
            <tr key={a.id} className={`sa-row ${admin === a.id ? 'on' : ''}`}>
              <td><button type="button" className="sa-link" aria-pressed={admin === a.id} onClick={() => setAdmin(admin === a.id ? 'All' : a.id)}><AdminCell name={a.name} id={a.email} role={a.role} /></button></td>
              <td className="num"><b style={{ color: 'var(--success, #0B7F57)' }}>{a.Approved}</b></td>
              <td className="num"><b style={{ color: a.Rejected ? '#B42318' : undefined }}>{a.Rejected}</b></td>
              <td className="num">{a['Documents requested']}</td>
              <td className="num">{a.Suspended}</td>
              <td className="num"><b>{a.total}</b></td>
              <td className="num">{a.rate == null ? '—' : `${a.rate}%`}</td>
              <td className="num muted">{a.last || '—'}</td>
            </tr>))}</tbody>
        </table></div>
      </section>

      <Tabs id="dec" value={tab} onChange={setTab} tabs={[{ key: 'All', label: 'All', count: decisions.length }, ...DECISIONS.map(k => ({ key: k, label: k, count: n(k) }))]} />
      <div className="tbl-wrap">
        <div className="tbl-bar">
          <SearchBox value={t.q} onChange={t.setQ} placeholder="Search lawyer, ID, enrolment or admin" width={320} />
          <select className="select" style={{ width: 210 }} value={admin} onChange={e => setAdmin(e.target.value)} aria-label="Filter by admin">
            <option value="All">All admins</option>{perAdmin.map(a => <option key={a.id} value={a.id}>{a.name}{a.email ? ` (${a.email})` : ''}</option>)}
          </select>
        </div>
        {rows.length ? <div className="tbl-scroll"><table>
          <thead><tr><Th t={t} k="id">Decision ID</Th><Th t={t} k="lawyer">Lawyer</Th><Th t={t} k="bar">Bar council / Enrolment</Th><Th t={t} k="decision">Decision</Th><Th>Reason</Th><Th t={t} k="admin">Decided by</Th><Th t={t} k="time">Date and time</Th></tr></thead>
          <tbody>{t.view.map(d => (
            <tr key={d.id}>
              <td className="num" style={{ fontWeight: 700 }}>{d.id}</td>
              <td><Link to={`/admin/lawyers/${d.lawyerId}`} className="cell-user sa-lawyer"><Avatar name={d.lawyer} size={32} /><div><b>{d.lawyer}</b><span>{d.lawyerId} · {d.city}</span></div></Link></td>
              <td><div>{d.bar}</div><small className="muted num">{d.enrol}</small></td>
              <td><Badge tone={DEC_TONE[d.decision]} icon={DEC_ICON[d.decision]}>{d.decision}</Badge></td>
              <td className="sa-reason">{d.reason || <span className="muted">—</span>}</td>
              <td><AdminCell name={d.admin} id={admins.find(a => a.userId === d.adminId)?.email} role={d.role} /></td>
              <td className="num muted" style={{ whiteSpace: 'nowrap' }}>{d.time}</td>
            </tr>))}</tbody>
        </table></div> : <Empty kind="doc" title="No decisions found" text="Change the tab, admin or search to see more decisions." />}
        {rows.length > 0 && <Pager t={t} />}
      </div>
      <p className="muted" style={{ fontSize: 12.5, marginTop: 10 }}><Activity size={13} aria-hidden="true" style={{ verticalAlign: -2 }} /> Decisions are append-only: a later decision on the same lawyer is added as a new row, the old one stays.</p>
    </>
  )
}
