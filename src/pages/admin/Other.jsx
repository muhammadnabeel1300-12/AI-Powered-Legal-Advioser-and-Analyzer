import { useState, useEffect } from 'react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar } from 'recharts'
import { Sparkles, CheckCircle2, XCircle, Timer, FileSearch, Plus, Download, FileText, Check, Trash2, Eye, RefreshCw, Archive, ShieldCheck, Lock } from 'lucide-react'
import { PageHeader, Counter, Spark, Trend, ChartTip, Legend, Btn, Status, Badge, Modal, Field, useToast, Tabs, Switch, Empty, useTable, SearchBox, Th, Pager, RowAction, Confirm, Avatar, Seg, PageSkeleton } from '../../components/ui'
import * as mock from '../../data/mock'
import { useOverview } from '../../components/overview'
import { useApiMode } from '../../components/session'
import { api } from '../../lib/api'
import { useAdmin, NO_PERM, LimitedNote } from '../../components/admins'

const ax = { tickLine: false, axisLine: false, tick: { fontSize: 11, fill: 'var(--text-2)' } }

export function AIMonitoring() {
  const ov = useOverview()
  if (ov.loading) return <PageSkeleton />
  if (ov.apiMode) return <AIMonitoringLive ov={ov} />
  const { responseTime, topics, consults } = mock
  const m = [
    { l: 'Total AI queries', v: 61820, p: 14.3, i: Sparkles }, { l: 'Successful responses', v: 59840, p: 13.9, i: CheckCircle2 },
    { l: 'Failed requests', v: 214, p: -8.2, i: XCircle }, { l: 'Avg. response time', v: 14.2, p: -5.1, i: Timer, sfx: 's', d: 1 }, { l: 'Document analyses', v: 17460, p: 19.6, i: FileSearch },
  ]
  return (
    <>
      <PageHeader eyebrow="Intelligence" title="AI System Monitoring" desc="Track reliability, response speed and how often the system declines to answer without a verified source." />
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', marginBottom: 18 }}>
        {m.map(x => <div className="card hover stat" key={x.l}><div className="lbl"><span className="ico"><x.i size={16} /></span>{x.l}</div><div className="val"><Counter value={x.v} decimals={x.d || 0} suffix={x.sfx || ''} /></div><div className="cmp"><Trend pct={x.p} /> vs last period</div></div>)}
      </div>
      <div className="grid g-8-4" style={{ marginBottom: 18 }}>
        <div className="card"><div className="card-head"><div><h3>Response time & failures</h3><div className="card-sub">Seconds per complete guidance answer · target &lt; 30s (NFR-PRF-02)</div></div><Legend items={[['var(--c1)', 'Seconds'], ['#C95757', 'Failed requests']]} /></div>
          <ResponsiveContainer width="100%" height={260}><LineChart data={responseTime} margin={{ left: -18 }}><CartesianGrid stroke="var(--line-2)" vertical={false} /><XAxis dataKey="name" {...ax} interval={2} /><YAxis {...ax} /><Tooltip content={<ChartTip />} />
            <Line type="monotone" dataKey="sec" name="Seconds" stroke="var(--c1)" strokeWidth={1.75} dot={false} animationDuration={1000} /><Line type="monotone" dataKey="failed" name="Failed" stroke="#C95757" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>
        <div className="card"><h3>Answer integrity</h3><div className="card-sub">Every cited source must be retrieved & verified</div>
          {[['Citation coverage', 99.4, 'var(--success)'], ['Citation check passed', 96.8, 'var(--success)'], ['Withheld (no verified source)', 3.2, 'var(--gold)']].map(([n, v, c]) => <div key={n} style={{ marginBottom: 16 }}><div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 6 }}><span>{n}</span><span className="num">{v}%</span></div><div className="bar-track"><div className="bar-fill" style={{ width: `${v}%`, background: c }} /></div></div>)}</div>
      </div>
      <div className="grid g2">
        <div className="card"><h3>Most searched legal topics</h3><div className="card-sub">Last 30 days</div>
          {topics.map((t, i) => <div className="list-row" key={t.name}><span className="num muted" style={{ width: 18, fontWeight: 800 }}>{i + 1}</span><div className="grow"><b>{t.name}</b><div className="bar-track" style={{ marginTop: 6 }}><div className="bar-fill" style={{ width: `${t.n / 18.42}%` }} /></div></div><span className="num" style={{ fontWeight: 800 }}>{t.n.toLocaleString()}</span></div>)}</div>
        <div className="card"><h3>AI usage trend</h3><div className="card-sub">Monthly consultations</div>
          <ResponsiveContainer width="100%" height={270}><BarChart data={consults} margin={{ left: -14 }}><CartesianGrid stroke="var(--line-2)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} cursor={{ fill: 'var(--line-2)' }} /><Bar dataKey="consultations" name="Consultations" fill="var(--c2)" radius={[1, 1, 0, 0]} animationDuration={900} /></BarChart></ResponsiveContainer></div>
      </div>
    </>
  )
}

// AI Monitoring on the real API: counts from ai_sessions / ai_messages / legal_analyses. Response time is not recorded yet.
function AIMonitoringLive({ ov }) {
  const a = ov.data?.ai || {}; const topics = ov.data?.topics || []; const monthly = ov.data?.monthly || []
  const rated = (a.helpful || 0) + (a.notHelpful || 0)
  const m = [{ l: 'AI chats started', v: a.sessions || 0, i: Sparkles }, { l: 'Questions asked', v: a.queries || 0, i: CheckCircle2 }, { l: 'Answers given', v: a.answers || 0, i: Timer },
    { l: 'Rated helpful', v: rated ? Math.round(a.helpful / rated * 100) : 0, i: CheckCircle2, sfx: '%' }, { l: 'Document analyses', v: a.analyses || 0, i: FileSearch }]
  const top = Math.max(1, ...topics.map(t => t.n))
  return (
    <>
      <PageHeader eyebrow="Intelligence" title="AI System Monitoring" desc="Usage of the AI Assistant, recorded in the database." />
      <div className="callout info" style={{ marginBottom: 16, fontSize: 13 }}><Sparkles size={16} /><span>Answers currently come from the front-end prototype (<b>client-prototype</b>). Response time and citation checks will be measured once the RAG answer service is connected.</span></div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', marginBottom: 18 }}>
        {m.map(x => <div className="card hover stat" key={x.l}><div className="lbl"><span className="ico"><x.i size={16} /></span>{x.l}</div><div className="val"><Counter value={x.v} suffix={x.sfx || ''} /></div></div>)}
      </div>
      <div className="grid g2">
        <div className="card"><h3>Most asked legal topics</h3><div className="card-sub">From AI chats</div>
          {topics.length === 0 ? <Empty kind="doc" title="No AI chats yet" text="Topics appear here when citizens use the AI Assistant." /> :
            topics.map((t, i) => <div className="list-row" key={t.name}><span className="num muted" style={{ width: 18, fontWeight: 800 }}>{i + 1}</span><div className="grow"><b>{t.name}</b><div className="bar-track" style={{ marginTop: 6 }}><div className="bar-fill" style={{ width: `${t.n / top * 100}%` }} /></div></div><span className="num" style={{ fontWeight: 800 }}>{t.n}</span></div>)}</div>
        <div className="card"><h3>AI usage trend</h3><div className="card-sub">AI chats per month</div>
          <ResponsiveContainer width="100%" height={270}><BarChart data={monthly} margin={{ left: -14 }}><CartesianGrid stroke="var(--line-2)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} allowDecimals={false} /><Tooltip content={<ChartTip />} cursor={{ fill: 'var(--line-2)' }} /><Bar dataKey="consultations" name="AI chats" fill="var(--c2)" radius={[1, 1, 0, 0]} /></BarChart></ResponsiveContainer></div>
      </div>
    </>
  )
}

export function KnowledgeBase() {
  const apiMode = useApiMode()
  const [rows, setRows] = useState(apiMode ? [] : mock.KB)   // API mode: no sources until the RAG ingestion pipeline (planned) adds verified Acts
  const [add, setAdd] = useState(false)
  const [chunks, setChunks] = useState(null)
  const [area, setArea] = useState('All')
  const toast = useToast(); const { can, audit } = useAdmin(); const gate = (m, a) => can(m, a) ? {} : { disabled: true, title: NO_PERM, 'aria-label': undefined }
  const filtered = rows.filter(r => area === 'All' || r.area === area)
  const t = useTable(filtered, { searchKeys: ['title', 'id'], pageSize: 7 })
  const upd = (id, patch, msg) => { setRows(r => r.map(x => x.id === id ? { ...x, ...patch } : x)); toast(msg); audit(msg.split(' — ')[0], id) }
  return (
    <>
      <PageHeader eyebrow="Intelligence" title="Legal Knowledge Base" desc="The AI answers only from sources listed here and marked Verified. Add, re-index or retire sources.">
        <Btn variant="gold" icon={Plus} onClick={() => setAdd(true)} {...(apiMode ? { disabled: true, title: 'Source ingestion (RAG pipeline) is planned and not connected yet.' } : gate('kb', 'add'))}>Add source</Btn>
      </PageHeader>
      <div className="callout gold" style={{ marginBottom: 18 }}><Lock size={17} color="var(--gold)" /><span>Scope: <b>property</b> and <b>family</b> law under Pakistani law. New areas can be added by ingesting verified sources, without changing the pipeline.</span></div>
      <LimitedNote mod="kb" />
      <div className="tbl-wrap">
        <div className="tbl-bar"><SearchBox value={t.q} onChange={t.setQ} placeholder="Search sources" /><Seg options={['All', 'Family', 'Property']} value={area} onChange={setArea} /></div>
        <div className="tbl-scroll"><table>
          <thead><tr><Th t={t} k="id">ID</Th><Th t={t} k="title">Source</Th><Th>Type</Th><Th t={t} k="year">Year</Th><Th>Area</Th><Th t={t} k="sections">Indexed sections</Th><Th t={t} k="status">Status</Th><Th>Actions</Th></tr></thead>
          <tbody>{t.view.length === 0 && <tr><td colSpan={8}><Empty kind="doc" title="No legal sources yet" text={apiMode ? 'Verified Pakistani Acts appear here once the ingestion pipeline (planned) indexes them.' : 'No sources match this filter.'} /></td></tr>}{t.view.map(s => <tr key={s.id}><td className="num" style={{ fontWeight: 700 }}>{s.id}</td><td style={{ fontWeight: 700 }}>{s.title}</td><td>{s.type}</td><td className="num">{s.year}</td><td><Badge tone={s.area === 'Family' ? 'gold' : 'info'}>{s.area}</Badge></td><td className="num">{s.sections || '—'}</td><td><Status s={s.status} /></td>
            <td><div className="row-actions"><RowAction icon={Eye} label="Review chunks" onClick={() => setChunks(s)} />
              {s.status === 'Awaiting Review' && <RowAction icon={Check} label="Mark verified" tone="ok" onClick={() => upd(s.id, { status: 'Verified' }, `${s.title} verified and searchable`)} disabled={!can('kb', 'verify')} reason={NO_PERM} />}
              {s.status === 'Verified' && <RowAction icon={RefreshCw} label="Re-index" onClick={() => toast(`Re-indexing ${s.title}…`)} disabled={!can('kb', 'add')} reason={NO_PERM} />}
              {s.status !== 'Retired' && <RowAction icon={Archive} label="Retire" tone="danger" onClick={() => upd(s.id, { status: 'Retired' }, `${s.title} retired — no longer retrieved`)} disabled={!can('kb', 'retire')} reason={NO_PERM} />}</div></td></tr>)}</tbody></table></div>
        <Pager t={t} />
      </div>
      <Modal open={add} onClose={() => setAdd(false)} wide>
        <h3>Add legal source</h3><p className="muted sub" style={{ marginBottom: 16 }}>Text is extracted, split into section-wise chunks, embedded and indexed. Only verified sources are searchable.</p>
        <Field label="Title"><input className="input" placeholder="e.g. Muslim Family Laws Ordinance" /></Field>
        <div className="row"><Field label="Type"><select className="select"><option>Statute</option><option>Ordinance</option><option>Rules</option><option>Judgment</option></select></Field><Field label="Year"><input className="input" type="number" defaultValue={2026} /></Field><Field label="Legal area"><select className="select"><option>Family</option><option>Property</option></select></Field></div>
        <Field label="Official URL"><input className="input" placeholder="https://" /></Field>
        <label className="dropzone" style={{ display: 'block', padding: 22, borderRadius: 14, cursor: 'pointer' }}><input type="file" hidden /><FileText color="var(--gold)" /><div style={{ fontWeight: 800 }}>Upload PDF or scan</div><div className="muted" style={{ fontSize: 12 }}>Digital PDFs use text extraction; scans use OCR</div></label>
        <div className="m-actions"><Btn onClick={() => setAdd(false)}>Cancel</Btn><Btn variant="primary" onClick={() => { setRows(r => [{ id: `SRC-0${r.length + 1}`, title: 'New legal source (sample)', type: 'Statute', year: 2026, area: 'Family', status: 'Processing', sections: 0 }, ...r]); setAdd(false); toast('Source uploaded — indexing in the background') }}>Upload & index</Btn></div>
      </Modal>
      <Modal open={!!chunks} onClose={() => setChunks(null)} wide>
        <h3>Chunk review</h3><p className="muted sub" style={{ marginBottom: 14 }}>{chunks?.title} ({chunks?.year})</p>
        {[['Section 1', 'Short title, extent and commencement.'], ['Section 2', 'Definitions used throughout this Act.'], ['Section 3', 'Sample text for illustration — chunk boundaries follow section headings.']].map(([a, b]) => <div key={a} className="list-row"><Badge tone="info">{a}</Badge><div className="grow"><span className="s">{b}</span></div><Badge tone="success" icon={Check}>Embedded</Badge></div>)}
        <div className="m-actions"><Btn variant="primary" onClick={() => setChunks(null)}>Done</Btn></div>
      </Modal>
    </>
  )
}

export function Reports() {
  const [type, setType] = useState('User growth')
  const [range, setRange] = useState('Monthly')
  const toast = useToast(); const { can, audit } = useAdmin(); const gate = (m, a) => can(m, a) ? {} : { disabled: true, title: NO_PERM, 'aria-label': undefined }
  const kinds = ['User growth', 'Lawyer registrations', 'Legal cases', 'AI usage', 'Monthly summary', 'Annual summary']
  const ov = useOverview()
  if (ov.loading) return <PageSkeleton />
  // API mode: each report type reads its own real series; demo mode keeps the sample growth chart
  const KEY = { 'Lawyer registrations': 'Lawyers', 'Legal cases': 'cases', 'AI usage': 'consultations' }
  const growth = ov.apiMode ? (ov.data?.growth || {}) : mock.growth
  const chart = ov.apiMode && KEY[type] ? (ov.data?.monthly || []).map(x => ({ name: x.name, users: x[KEY[type]] })) : (growth[range === 'Weekly' ? 'Weekly' : range === 'Yearly' ? 'Yearly' : 'Monthly'] || [])
  return (
    <>
      <PageHeader eyebrow="Intelligence" title="Reports & Exports" desc="Generate summaries for stakeholders and the supervisory committee.">
        <Btn icon={Download} onClick={() => toast('CSV export started')} {...gate('reports', 'export')}>CSV</Btn><Btn variant="primary" icon={Download} onClick={() => toast('PDF export started')} {...gate('reports', 'export')}>PDF</Btn>
      </PageHeader>
      <div className="grid g-2-1">
        <div className="card">
          <div className="card-head"><div><h3>{type}</h3><div className="card-sub">Preview · {range.toLowerCase()} view</div></div><Seg options={['Weekly', 'Monthly', 'Yearly']} value={range} onChange={setRange} /></div>
          <ResponsiveContainer width="100%" height={300}><BarChart data={chart} margin={{ left: -14 }}><CartesianGrid stroke="var(--line-2)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} cursor={{ fill: 'var(--line-2)' }} /><Bar key={type + range} dataKey="users" name="Value" fill="var(--c1)" radius={[1, 1, 0, 0]} animationDuration={800} /></BarChart></ResponsiveContainer>
          <div className="divider" />
          <div className="row"><Field label="From"><input className="input" type="date" defaultValue="2026-01-01" /></Field><Field label="To"><input className="input" type="date" defaultValue="2026-11-15" /></Field></div>
        </div>
        <div className="card"><h3 style={{ marginBottom: 12 }}>Report type</h3>
          {kinds.map(k => <button key={k} onClick={() => setType(k)} className={`hist-item ${type === k ? 'on' : ''}`} style={{ marginBottom: 4, display: 'flex', justifyContent: 'space-between' }}>{k}{type === k && <Check size={15} color="var(--gold)" />}</button>)}
        </div>
      </div>
    </>
  )
}

export function Moderation() {
  const apiMode = useApiMode()
  const [rows, setRows] = useState(apiMode ? [] : mock.REPORTS)   // API mode: no report queue on the server yet, so nothing invented
  const toast = useToast(); const { can, audit } = useAdmin(); const gate = (m, a) => can(m, a) ? {} : { disabled: true, title: NO_PERM, 'aria-label': undefined }
  return (
    <>
      <PageHeader eyebrow="Operations" title="Reports & Moderation" desc="Review profile content and lawyer reviews reported by users." />
      <LimitedNote mod="moderation" />
      {rows.length === 0 ? <div className="card"><Empty kind="shield" title="Queue is clear" text="No reported items need review right now." /></div> :
        <div style={{ display: 'grid', gap: 12 }}>{rows.map(r => <div className="card hover" key={r.id} style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <Badge tone={r.type === 'Review' ? 'info' : 'gold'}>{r.type}</Badge><div style={{ flex: 1, minWidth: 220 }}><b>{r.target}</b><div className="muted" style={{ fontSize: 12.5 }}>Reason: {r.reason} · Reported by {r.by} · {r.date}</div></div>
          <Btn icon={Check} onClick={() => { setRows(x => x.filter(y => y.id !== r.id)); toast('Kept — report dismissed'); audit('Dismissed report', r.target) }} {...gate('moderation', 'remove')}>Keep</Btn>
          <Btn variant="danger" icon={Trash2} onClick={() => { setRows(x => x.filter(y => y.id !== r.id)); toast('Content removed and logged', 'error'); audit('Removed content', r.target) }} {...gate('moderation', 'remove')}>Remove</Btn></div>)}</div>}
    </>
  )
}

export function AuditLog() {
  const [admin, setAdmin] = useState('All')
  const { log, admins } = useAdmin()
  const apiMode = useApiMode()
  const [server, setServer] = useState([])
  useEffect(() => { if (apiMode) api.get('/admin/audit-logs?limit=100').then(r => setServer(r.items.map(x => [x.actorName || 'System', x.action.replace(/[._]/g, ' ').replace(/^\w/, c => c.toUpperCase()),
    [x.targetType, x.targetId].filter(Boolean).join(' · ') || '—', new Date(x.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })]))).catch(() => {}) }, [apiMode])
  const AUDIT = apiMode ? server : mock.AUDIT
  const names = [...new Set([...admins.map(a => a.name), ...AUDIT.map(a => a[0])])]
  const rows = [...(apiMode ? [] : log), ...AUDIT].map((a, i) => ({ id: i, admin: a[0], action: a[1], target: a[2], time: a[3] })).filter(r => admin === 'All' || r.admin === admin)
  const t = useTable(rows, { searchKeys: ['action', 'target'], pageSize: 8 })
  return (
    <>
      <PageHeader eyebrow="System" title="Audit Log" desc="Every administrative action, who took it and when." />
      <div className="tbl-wrap"><div className="tbl-bar"><SearchBox value={t.q} onChange={t.setQ} placeholder="Filter by action or target" /><select className="select" style={{ width: 170 }} value={admin} onChange={e => setAdmin(e.target.value)} aria-label="Admin"><option>All</option>{names.map(n => <option key={n}>{n}</option>)}</select></div>
        <div className="tbl-scroll"><table><thead><tr><Th>Admin</Th><Th t={t} k="action">Action</Th><Th>Target</Th><Th t={t} k="time">Timestamp</Th></tr></thead>
          <tbody>{t.view.map(r => <tr key={r.id}><td><div className="cell-user"><Avatar name={r.admin} size={30} /><b>{r.admin}</b></div></td><td><Badge tone={/Reject|Suspend|Deactivat|Delet|Retire|Remove/.test(r.action) ? 'danger' : 'success'}>{r.action}</Badge></td><td>{r.target}</td><td className="num muted">{r.time}</td></tr>)}</tbody></table></div><Pager t={t} /></div>
    </>
  )
}

export function AdminSettings() {
  const [tab, setTab] = useState('Profile')
  const [n, setN] = useState({ a: true, b: true, c: false, d: true })
  const [p, setP] = useState({ maint: false, signups: true, lawyerReg: true })
  const toast = useToast(); const { me, can } = useAdmin()
  return (
    <>
      <PageHeader eyebrow="System" title="Settings" desc="Manage your admin profile, security and platform behaviour." />
      <Tabs id="as" value={tab} onChange={setTab} tabs={can('settings', 'edit') ? ['Profile', 'Security', 'Notifications', 'Platform'] : ['Profile', 'Security', 'Notifications']} />
      <div className="card" style={{ maxWidth: 720 }}>
        {tab === 'Profile' && <><div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 20 }}><Avatar name={me.name} size={64} /><Btn onClick={() => toast('Photo picker opened (demo)')}>Change photo</Btn></div><div className="row"><Field label="Full name"><input className="input" defaultValue={me.name} /></Field><Field label="Email"><input className="input" defaultValue={me.email} /></Field></div></>}
        {tab === 'Security' && <><Field label="Current password"><input className="input" type="password" /></Field><div className="row"><Field label="New password"><input className="input" type="password" /></Field><Field label="Confirm"><input className="input" type="password" /></Field></div>
          <div className="list-row"><ShieldCheck size={18} color="var(--success)" /><div className="grow"><b>Two-step verification</b><span className="s">Required for administrators</span></div><Badge tone="success">Enabled</Badge></div></>}
        {tab === 'Notifications' && [['a', 'New lawyer registration', 'Email when a lawyer applies'], ['b', 'Reported content', 'Alert on new moderation reports'], ['c', 'Weekly summary', 'Platform digest every Monday'], ['d', 'AI health alerts', 'Notify if citation check drops below 95%']].map(([k, a, b]) => <div className="list-row" key={k}><div className="grow"><b>{a}</b><span className="s">{b}</span></div><Switch on={n[k]} onChange={v => setN({ ...n, [k]: v })} label={a} /></div>)}
        {tab === 'Platform' && [['maint', 'Maintenance mode', 'Show a maintenance page to citizens and lawyers'], ['signups', 'Open citizen sign-ups', 'Allow new citizen registrations'], ['lawyerReg', 'Accept lawyer applications', 'Allow new lawyers to apply for verification']].map(([k, a, b]) => <div className="list-row" key={k}><div className="grow"><b>{a}</b><span className="s">{b}</span></div><Switch on={p[k]} onChange={v => setP({ ...p, [k]: v })} label={a} /></div>)}
        <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}><Btn variant="primary" onClick={() => toast('Settings saved')}>Save changes</Btn></div>
      </div>
    </>
  )
}
