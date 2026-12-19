import { useState, useEffect } from 'react'
import { Eye, UserCheck, UserX, Trash2, Download, Filter } from 'lucide-react'
import { PageHeader, Btn, Avatar, Status, useTable, SearchBox, Th, Pager, RowAction, Confirm, Drawer, useToast, Empty, useLoading, Skeleton } from '../../components/ui'
import { USERS } from '../../data/mock'
import { useAdmin, NO_PERM, LimitedNote } from '../../components/admins'
import { useApiMode } from '../../components/session'
import { api, day } from '../../lib/api'

const ST = { active: 'Active', suspended: 'Suspended', pending_verification: 'Inactive', deactivated: 'Inactive' }
const fromApi = u => ({ id: u.id, name: u.fullName, email: u.email, date: day(u.createdAt), status: ST[u.status] || 'Inactive', consults: '—', city: u.city || '—', role: u.role })

export default function AdminUsers() {
  const apiMode = useApiMode()
  const [rows, setRows] = useState(apiMode ? [] : USERS)
  const [fetching, setFetching] = useState(apiMode)
  const [status, setStatus] = useState('All')
  const [year, setYear] = useState('All')
  const [confirm, setConfirm] = useState(null)
  const [view, setView] = useState(null)
  const toast = useToast(); const demoLoading = useLoading(500); const { can, audit } = useAdmin()
  const loading = apiMode ? fetching : demoLoading
  useEffect(() => { if (apiMode) api.get('/admin/users?role=citizen&limit=100').then(r => setRows(r.items.map(fromApi))).catch(e => toast(e.message, 'error')).finally(() => setFetching(false)) }, [apiMode])
  const filtered = rows.filter(r => (status === 'All' || r.status === status) && (year === 'All' || r.date.startsWith(year)))
  const t = useTable(filtered, { searchKeys: ['id', 'name', 'email'], pageSize: 7 })
  const set = async (id, s) => {
    if (apiMode) { try { await api.patch(`/admin/users/${id}/status`, { status: s === 'Active' ? 'active' : 'suspended' }) } catch (e) { toast(e.message, 'error'); return } }
    setRows(r => r.map(x => x.id === id ? { ...x, status: s } : x)); toast(`User ${id} ${s === 'Active' ? 'activated' : 'deactivated'}`); audit(s === 'Active' ? 'Reactivated user' : 'Deactivated user', id) }
  return (
    <>
      <PageHeader eyebrow="People" title="User Management" desc="Search, review and manage citizen accounts. Destructive actions always ask for confirmation.">
        <Btn icon={Download} onClick={() => toast('Exported users.csv (demo)')}>Export CSV</Btn>
      </PageHeader>
      <LimitedNote mod="users" />
      <div className="tbl-wrap">
        <div className="tbl-bar">
          <SearchBox value={t.q} onChange={t.setQ} placeholder="Search by name, email or ID" />
          <Filter size={16} className="muted" />
          <select className="select" style={{ width: 150 }} value={status} onChange={e => setStatus(e.target.value)} aria-label="Status"><option>All</option><option>Active</option><option>Inactive</option><option>Suspended</option></select>
          <select className="select" style={{ width: 150 }} value={year} onChange={e => setYear(e.target.value)} aria-label="Registration"><option value="All">All years</option><option>2026</option><option>2025</option></select>
        </div>
        <div className="tbl-scroll"><table>
          <thead><tr><Th t={t} k="id">User ID</Th><Th>Profile</Th><Th t={t} k="name">Name</Th><Th t={t} k="email">Email</Th><Th t={t} k="date">Registered</Th><Th t={t} k="status">Status</Th><Th t={t} k="consults">Consultations</Th><Th>Actions</Th></tr></thead>
          <tbody>{loading ? Array.from({ length: 5 }, (_, i) => <tr key={i}><td colSpan={8}><Skeleton h={22} /></td></tr>) :
            t.view.map(u => (
              <tr key={u.id}>
                <td className="num" style={{ fontWeight: 700 }}>{u.id}</td><td><Avatar name={u.name} size={34} /></td><td style={{ fontWeight: 700 }}>{u.name}</td><td className="muted">{u.email}</td>
                <td className="num">{u.date}</td><td><Status s={u.status} /></td><td className="num">{u.consults}</td>
                <td><div className="row-actions">
                  <RowAction icon={Eye} label="View" onClick={() => setView(u)} />
                  {u.status === 'Active' ? <RowAction icon={UserX} label="Deactivate" onClick={() => setConfirm({ u, a: 'deactivate' })} disabled={!can('users', 'suspend')} reason={NO_PERM} /> : <RowAction icon={UserCheck} label="Activate" tone="ok" onClick={() => set(u.id, 'Active')} disabled={!can('users', 'suspend')} reason={NO_PERM} />}
                  <RowAction icon={Trash2} label="Delete" tone="danger" onClick={() => setConfirm({ u, a: 'delete' })} disabled={!can('users', 'delete')} reason={NO_PERM} /></div></td>
              </tr>))}</tbody>
        </table>
          {!loading && t.total === 0 && <Empty kind="people" title="No users match" text="Try a different search term or clear the filters." action={<Btn onClick={() => { t.setQ(''); setStatus('All'); setYear('All') }}>Clear filters</Btn>} />}
        </div>
        <Pager t={t} />
      </div>
      <Confirm open={!!confirm} onClose={() => setConfirm(null)} danger title={confirm?.a === 'delete' ? 'Delete this account?' : 'Deactivate this account?'} confirmLabel={confirm?.a === 'delete' ? 'Delete account' : 'Deactivate'}
        body={confirm?.a === 'delete' ? `${confirm?.u.name} (${confirm?.u.id}) and their personal case data will be removed or anonymised. Audit records are retained. This cannot be undone.` : `${confirm?.u.name} will no longer be able to sign in until reactivated.`}
        onConfirm={async () => { if (confirm.a === 'delete') { if (apiMode) { try { await api.del(`/admin/users/${confirm.u.id}`) } catch (e) { toast(e.message, 'error'); return } } setRows(r => r.filter(x => x.id !== confirm.u.id)); toast(`${confirm.u.id} deleted`, 'error'); audit('Deleted user', confirm.u.id) } else set(confirm.u.id, 'Inactive') }} />
      <Drawer open={!!view} onClose={() => setView(null)} title="User details">
        {view && <>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 20 }}><Avatar name={view.name} size={60} /><div><h3 className="serif" style={{ fontSize: 22 }}>{view.name}</h3><div className="muted">{view.email}</div><div style={{ marginTop: 6 }}><Status s={view.status} /></div></div></div>
          <dl className="kv"><dt>User ID</dt><dd>{view.id}</dd><dt>City</dt><dd>{view.city}</dd><dt>Registered</dt><dd>{view.date}</dd><dt>Consultations</dt><dd>{view.consults}</dd></dl>
          <div className="divider" /><h3 style={{ marginBottom: 10 }}>Activity history</h3>
          <div className="tl-list">{(apiMode ? [['Registered', view.date]] : [['Asked AI advisor about tenancy notice', 'Today'], ['Uploaded Rent_Agreement.pdf', '2 days ago'], ['Created case PK-2041', '5 days ago'], ['Registered and verified email', view.date]]).map(([a, d], i) => <div key={i} className={`tl-item ${i < 2 ? 'done' : ''}`}><div className="pt" /><b>{a}</b><span>{d}</span></div>)}</div>
          <div className="callout gold"><span>Admins can moderate accounts but case contents stay private to the owner and consented lawyers.</span></div>
        </>}
      </Drawer>
    </>
  )
}
