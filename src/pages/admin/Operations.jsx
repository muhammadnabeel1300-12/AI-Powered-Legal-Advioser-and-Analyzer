import { useState, useEffect, useCallback } from 'react'
import { MessageSquareWarning, Send, RefreshCw, Database, HardDrive, ShieldAlert, FileLock2, AlertTriangle, CircleCheck, FileText, ScanSearch, Lock, Timer } from 'lucide-react'
import { PageHeader, Btn, Badge, Empty, PageSkeleton, Tabs, useToast } from '../../components/ui'
import { useAdmin, LimitedNote, NO_PERM } from '../../components/admins'
import { api, stamp, sizeLabel } from '../../lib/api'
import { COMPLAINT_KINDS, COMPLAINT_STATUS, DOC_KINDS } from '../../data/constants'

const Fact = ({ icon: Icon, label, value, note, bad }) => <div className={`card tight fact ${bad ? 'bad' : ''}`}><Icon size={20} aria-hidden="true" /><div><b>{value}</b><span>{label}</span>{note && <small>{note}</small>}</div></div>
const Fail = ({ e, again }) => <div className="callout danger" role="alert"><AlertTriangle size={16} /><span>{e}</span><Btn size="sm" onClick={again}>Try again</Btn></div>
const More = ({ d, page, set }) => d.pages > 1 && <div className="pager" style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'flex-end', marginTop: 12 }}><Btn size="sm" disabled={page <= 1} onClick={() => set(page - 1)}>Previous</Btn><span className="muted" style={{ fontSize: 13 }}>Page {page} of {d.pages}</span><Btn size="sm" disabled={page >= d.pages} onClick={() => set(page + 1)}>Next</Btn></div>

/* ---------- complaints from citizens and lawyers ---------- */
export function AdminComplaints() {
  const [tab, setTab] = useState('open'); const [page, setPage] = useState(1); const [d, setD] = useState(null); const [err, setErr] = useState('')
  const load = useCallback(() => { setErr(''); return api.get(`/admin/complaints?limit=20&page=${page}${tab === 'all' ? '' : `&status=${tab}`}`).then(setD).catch(e => setErr(e.message)) }, [tab, page])
  useEffect(() => { load() }, [load])
  if (err) return <Fail e={err} again={load} />
  if (!d) return <PageSkeleton />
  const n = k => k === 'all' ? Object.values(d.counts).reduce((a, b) => a + b, 0) : d.counts[k] || 0
  return (
    <>
      <PageHeader title="Complaints" desc="Problems reported by citizens and lawyers. Your name is not shown to them." />
      <LimitedNote mod="complaints" />
      <Tabs id="cp" value={tab} onChange={k => { setTab(k); setPage(1) }} tabs={[...Object.entries(COMPLAINT_STATUS).map(([key, [label]]) => ({ key, label, count: n(key) })), { key: 'all', label: 'All', count: n('all') }]} />
      {d.items.length === 0 ? <div className="card"><Empty kind="bell" title="Nothing here" text="Complaints with this status appear here." /></div> : d.items.map(c => <Case key={c.id} c={c} onDone={load} />)}
      <More d={d} page={page} set={setPage} />
    </>
  )
}

function Case({ c, onDone }) {
  const { can } = useAdmin(); const ok = can('complaints', 'manage'); const toast = useToast()
  const [text, setText] = useState(''); const [status, setStatus] = useState(c.status); const [busy, setBusy] = useState(false)
  const save = async e => {
    e.preventDefault(); setBusy(true)
    try { await api.patch(`/admin/complaints/${c.id}`, { reply: text.trim() || null, status: status === c.status && c.status === 'open' ? null : status }); toast(`${c.number} updated`); setText(''); await onDone() } catch (x) { toast(x.message, 'error') }
    setBusy(false)
  }
  const [label, tone] = COMPLAINT_STATUS[c.status]
  return <section className="card cp" aria-label={`Complaint ${c.number}`}>
    <div className="cp-head"><MessageSquareWarning size={18} aria-hidden="true" /><div className="grow"><h2>{c.subject}</h2><span>{c.number} · {COMPLAINT_KINDS[c.kind]} · {c.userName || 'Deleted account'} ({c.userRole}{c.userEmail ? `, ${c.userEmail}` : ''}) · {stamp(c.createdAt)}</span></div><Badge tone={tone}>{label}</Badge></div>
    {c.lawyerName && <p style={{ fontSize: 13.5 }}>About the lawyer <b>{c.lawyerName}</b></p>}
    <p className="cp-body">{c.body}</p>
    {c.replies.map((r, i) => <div key={i} className={`cp-reply ${r.from}`}><b>{r.byName || (r.from === 'admin' ? 'Administrator' : 'User')}{r.from === 'admin' ? ' (admin)' : ''}</b><small>{stamp(r.at)}</small><p>{r.text}</p></div>)}
    <form onSubmit={save} title={ok ? undefined : NO_PERM}>
      <textarea className="input" rows={2} maxLength={3000} disabled={!ok} value={text} onChange={e => setText(e.target.value)} placeholder="Write a reply" aria-label={`Reply to ${c.number}`} />
      <div className="cp-acts"><label>Status <select className="input" disabled={!ok} value={status} onChange={e => setStatus(e.target.value)}>{Object.entries(COMPLAINT_STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <Btn variant="primary" type="submit" icon={Send} disabled={!ok || busy || (text.trim().length < 2 && status === c.status)}>Save</Btn></div>
    </form>
  </section>
}

/* ---------- which files are stored (no names, no contents) ---------- */
const TYPE = { 'application/pdf': 'PDF', 'image/jpeg': 'JPG', 'image/png': 'PNG', 'application/msword': 'DOC', 'text/plain': 'TXT', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX' }
const WHY = { personal: 'Personal', case: 'Case', chat: 'Private chat', verification: 'Licence check', ai_analysis: 'AI chat' }
export function AdminDocuments() {
  const [cat, setCat] = useState(''); const [page, setPage] = useState(1); const [d, setD] = useState(null); const [err, setErr] = useState('')
  const load = useCallback(() => { setErr(''); api.get(`/admin/documents?limit=20&page=${page}${cat ? `&category=${cat}` : ''}`).then(setD).catch(e => setErr(e.message)) }, [cat, page])
  useEffect(() => { load() }, [load])
  if (err) return <Fail e={err} again={load} />
  if (!d) return <PageSkeleton />
  return (
    <>
      <PageHeader title="Documents" desc="Which kinds of files are stored. Names and contents are private, so they are not shown here." />
      <div className="facts"><Fact icon={FileText} value={d.totals.files} label="files stored" /><Fact icon={HardDrive} value={sizeLabel(d.totals.bytes)} label="in total" /><Fact icon={ScanSearch} value={d.totals.analysed} label="analysed" /></div>
      <div className="card">
        <div className="card-head"><h3>{d.total} file{d.total === 1 ? '' : 's'}</h3><select className="input" style={{ width: 'auto' }} value={cat} onChange={e => { setCat(e.target.value); setPage(1) }} aria-label="Document type"><option value="">All types</option>{Object.entries(DOC_KINDS).map(([k, l]) => <option key={k} value={k}>{l}{d.totals.byCategory[k] ? ` (${d.totals.byCategory[k]})` : ''}</option>)}</select></div>
        {d.items.length === 0 ? <Empty kind="folder" title="No files" text="Nothing of this type is stored." /> : <div className="tbl-scroll" tabIndex={0} role="region" aria-label="Stored files"><table><thead><tr><th>Uploaded</th><th>Kind</th><th>Format</th><th>Size</th><th>Owner</th><th>Used for</th><th>Shared</th><th>Encrypted</th></tr></thead>
          <tbody>{d.items.map(x => <tr key={x.id}><td>{stamp(x.createdAt)}</td><td>{DOC_KINDS[x.category] || 'Not analysed'}</td><td>{TYPE[x.mimeType] || x.mimeType}</td><td>{sizeLabel(x.sizeBytes)}</td><td>{x.ownerRole || 'Deleted account'}</td><td>{WHY[x.purpose] || x.purpose}</td><td>{x.shares ? `With ${x.shares}` : 'No'}</td><td>{x.encrypted ? 'Yes' : <Badge tone="warning">No</Badge>}</td></tr>)}</tbody></table></div>}
        <More d={d} page={page} set={setPage} />
      </div>
    </>
  )
}

/* ---------- database and server (Super Admin) ---------- */
export function AdminSystem() {
  const [d, setD] = useState(null); const [err, setErr] = useState(''); const [chk, setChk] = useState(null); const [busy, setBusy] = useState(false); const toast = useToast()
  const load = useCallback(() => { setErr(''); return api.get('/admin/system').then(setD).catch(e => setErr(e.message)) }, [])
  useEffect(() => { load() }, [load])
  const check = async () => { setBusy(true); try { setChk(await api.get('/admin/system/check')) } catch (e) { toast(e.message, 'error') } setBusy(false) }
  if (err) return <Fail e={err} again={load} />
  if (!d) return <PageSkeleton />
  const open = d.files.stored - d.files.encrypted, s = d.security
  return (
    <>
      <PageHeader title="System" desc={`Database ${d.database} · MongoDB ${d.version} · ${d.environment}`}><Btn icon={RefreshCw} onClick={load}>Refresh</Btn></PageHeader>
      <div className="facts">
        <Fact icon={Timer} value={`${d.pingMs} ms`} label="database answer time" bad={d.pingMs > 500} />
        <Fact icon={HardDrive} value={sizeLabel(d.storageBytes)} label="space used" note={d.environment === 'production' ? 'The free plan allows 512 MB' : undefined} bad={d.environment === 'production' && d.storageBytes > 430 * 1048576} />
        <Fact icon={FileLock2} value={`${d.files.encrypted} of ${d.files.stored}`} label="files encrypted" note={!d.files.encryptionOn ? 'Encryption is off: DATA_KEY is not set' : open ? `${open} stored before encryption was added` : undefined} bad={!d.files.encryptionOn} />
        <Fact icon={AlertTriangle} value={d.errorsToday} label="server errors in 24 hours" bad={d.errorsToday > 0} />
        <Fact icon={ShieldAlert} value={s.failedLogins} label="failed logins in 24 hours" note={s.lockedAccounts ? `${s.lockedAccounts} account(s) locked now` : undefined} />
        <Fact icon={Lock} value={s.adminsWithoutTwoFactor} label="admins without two-factor login" bad={s.adminsWithoutTwoFactor > 0} />
      </div>
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-head"><h3>Check the records</h3><Btn icon={CircleCheck} disabled={busy} onClick={check}>{busy ? 'Checking…' : 'Check now'}</Btn></div>
        <div aria-live="polite">{!chk ? <p className="muted" style={{ fontSize: 13.5 }}>Looks for duplicate, orphaned and invalid records. It changes nothing.</p> : chk.total === 0 ? <p><Badge tone="success">Fine</Badge> No duplicate, orphaned or invalid records ({stamp(chk.checkedAt)}).</p> : <><p><Badge tone="danger">{chk.total} problem(s)</Badge></p><ul className="dv-list">{chk.problems.map(x => <li key={x}>{x}</li>)}</ul></>}</div>
      </div>
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-head"><h3><Database size={16} aria-hidden="true" /> Collections ({d.collections.length})</h3></div>
        {d.missingCollections.length > 0 && <div className="callout danger" style={{ marginBottom: 10 }}>Missing: {d.missingCollections.join(', ')}. Run “python -m scripts.init_db” in the backend folder.</div>}
        <div className="tbl-scroll" tabIndex={0} role="region" aria-label="Collections"><table><thead><tr><th>Name</th><th>Records</th><th>Data</th><th>Indexes</th></tr></thead><tbody>{d.collections.map(c => <tr key={c.name}><td><code>{c.name}</code></td><td>{c.records}</td><td>{c.bytes == null ? '—' : sizeLabel(c.bytes)}</td><td>{c.indexes == null ? '—' : `${c.indexes} (${sizeLabel(c.indexBytes)})`}</td></tr>)}</tbody></table></div>
      </div>
      <div className="card"><div className="card-head"><h3>Latest server errors</h3></div>
        {d.errors.length === 0 ? <p className="muted">No errors in the last 30 days.</p> : <div className="tbl-scroll" tabIndex={0} role="region" aria-label="Server errors"><table><thead><tr><th>Time</th><th>Request</th><th>Error</th><th>Request ID</th></tr></thead><tbody>{d.errors.map(x => <tr key={x.requestId}><td>{stamp(x.at)}</td><td>{x.method} {x.path}</td><td>{x.error}</td><td><code>{x.requestId}</code></td></tr>)}</tbody></table></div>}
      </div>
    </>
  )
}
