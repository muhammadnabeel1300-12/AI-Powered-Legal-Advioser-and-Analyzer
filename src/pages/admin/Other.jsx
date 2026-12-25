import { useState, useEffect } from 'react'
import { ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar } from 'recharts'
import { Sparkles, CheckCircle2, Timer, FileSearch, Plus, Download, Check, Trash2, Archive, ShieldCheck, Lock, Star, ExternalLink, Printer, BookOpen } from 'lucide-react'
import { PageHeader, Counter, ChartTip, Btn, Status, Badge, Modal, Field, useToast, Tabs, Switch, Empty, useTable, SearchBox, Th, Pager, RowAction, Confirm, Avatar, Seg, PageSkeleton } from '../../components/ui'
import { useOverview } from '../../components/overview'
import { useSession } from '../../components/session'
import { PasswordForm, TwoFactor, EmailForm, NotificationPrefs, lastSignIn } from '../../components/account'
import { api, ago } from '../../lib/api'
import { saveCsv } from '../../lib/files'
import { nameError } from '../../lib/validate'
import { UploadText, LawHistory, UploadIcon } from './KbText'
import { AREA_NAME } from '../../lib/law'
import { LawText } from '../../components/LawText'
import { useAdmin, auditRow, NO_PERM, LimitedNote } from '../../components/admins'

const ax = { tickLine: false, axisLine: false, tick: { fontSize: 11, fill: 'var(--text-2)' } }

// counts from ai_sessions / ai_messages / legal_analyses. Response time is not recorded yet.
export function AIMonitoring() {
  const ov = useOverview()
  if (ov.loading) return <PageSkeleton />
  const a = ov.data?.ai || {}; const topics = ov.data?.topics || []; const monthly = ov.data?.monthly || []
  const rated = (a.helpful || 0) + (a.notHelpful || 0)
  const m = [{ l: 'AI chats started', v: a.sessions || 0, i: Sparkles }, { l: 'Questions asked', v: a.queries || 0, i: CheckCircle2 }, { l: 'Answers given', v: a.answers || 0, i: Timer },
    { l: 'Rated helpful', v: rated ? Math.round(a.helpful / rated * 100) : 0, i: CheckCircle2, sfx: '%' }, { l: 'Document analyses', v: a.analyses || 0, i: FileSearch }]
  const top = Math.max(1, ...topics.map(t => t.n))
  return (
    <>
      <PageHeader eyebrow="Intelligence" title="AI System Monitoring" desc="Usage of the AI Assistant, recorded in the database." />
      {ov.error && <div className="callout danger" role="alert" style={{ marginBottom: 16 }}>{ov.error}</div>}
      <div className="callout info" style={{ marginBottom: 16, fontSize: 13 }}><Sparkles size={16} /><span>The assistant finds sections of verified laws and quotes them word for word. It does not write its own legal text.</span></div>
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

const KB_LABEL = { awaiting_review: 'Awaiting Review', verified: 'Verified', retired: 'Retired' }
const KB_NEW = { title: '', type: 'Act', year: '', legalArea: 'property', appliesIn: 'pakistan', officialUrl: '' }
const KB_PLACES = [['pakistan', 'All of Pakistan'], ['punjab', 'Punjab'], ['islamabad', 'Islamabad'], ['sindh', 'Sindh'], ['kp', 'Khyber Pakhtunkhwa'], ['balochistan', 'Balochistan']]
export function KnowledgeBase() {
  const [rows, setRows] = useState(null)
  const [add, setAdd] = useState(null); const [err, setErr] = useState({}); const [busy, setBusy] = useState(false)
  const [retire, setRetire] = useState(null); const [read, setRead] = useState(null); const [text, setText] = useState(null)
  const [area, setArea] = useState('All')
  const toast = useToast(); const { can } = useAdmin()
  const load = () => api.all('/admin/kb/sources').then(r => setRows(r.items.map(s => ({ ...s, area: AREA_NAME[s.legalArea], label: KB_LABEL[s.status] })))).catch(e => { setRows(x => x || []); toast(e.message, 'error') })
  useEffect(() => { load() }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const t = useTable((rows || []).filter(r => area === 'All' || r.area === area), { searchKeys: ['title', 'type'], pageSize: 7 })
  const setStatus = async (s, status, msg) => { try { await api.post(`/admin/kb/sources/${s.id}/status`, { status }); toast(msg); load() } catch (e) { toast(e.message, 'error') } }
  const up = k => e => { setAdd({ ...add, [k]: e.target.value }); setErr({ ...err, [k]: undefined }) }
  const save = async ev => {
    ev.preventDefault()
    const e = {}
    if (add.title.trim().length < 5) e.title = 'Enter the full title of the law.'
    if (!/^\d{4}$/.test(add.year)) e.year = 'Enter the year, for example 1961.'
    if (!/^https:\/\/\S+\.\S+/.test(add.officialUrl.trim())) e.officialUrl = 'Enter the official link. It starts with https://'
    setErr(e); if (Object.keys(e).length) return
    setBusy(true)
    try { await api.post('/admin/kb/sources', { ...add, title: add.title.trim(), year: Number(add.year), officialUrl: add.officialUrl.trim() }); setAdd(null); toast('Source added. Check it against the official text, then mark it verified.'); load() }
    catch (ex) { setErr(Object.keys(ex.fields || {}).length ? ex.fields : { title: ex.message }) } finally { setBusy(false) }
  }
  return (
    <>
      <PageHeader eyebrow="Intelligence" title="Legal Knowledge Base" desc="The register of legal sources. Citizens see the verified ones in View Laws.">
        <Btn variant="gold" icon={Plus} onClick={() => { setErr({}); setAdd(KB_NEW) }} {...(can('kb', 'add') ? {} : { disabled: true, title: NO_PERM })}>Add source</Btn>
      </PageHeader>
      <div className="callout gold" style={{ marginBottom: 18 }}><Lock size={17} color="var(--gold)" /><span><b>Property</b> and <b>family</b> laws answer everyday questions. <b>General</b> laws, such as the Constitution or the Penal Code, are used only when a question is about them. The AI Assistant quotes <b>verified</b> laws only. Read the text and compare it with the official file before you mark a law verified.</span></div>
      <LimitedNote mod="kb" />
      <div className="tbl-wrap">
        <div className="tbl-bar"><SearchBox value={t.q} onChange={t.setQ} placeholder="Search sources" /><Seg options={['All', 'Family', 'Property', 'General']} value={area} onChange={setArea} /></div>
        {!rows ? <PageSkeleton /> : <div className="tbl-scroll"><table>
          <thead><tr><Th t={t} k="title">Source</Th><Th>Type</Th><Th t={t} k="year">Year</Th><Th>Area</Th><Th t={t} k="sectionCount">Indexed sections</Th><Th t={t} k="label">Status</Th><Th>Actions</Th></tr></thead>
          <tbody>{t.view.length === 0 && <tr><td colSpan={7}><Empty kind="doc" title="No legal sources yet" text={rows.length ? 'No sources match this filter.' : 'Add the first Act with its official link.'} /></td></tr>}{t.view.map(s => <tr key={s.id}><td style={{ fontWeight: 700 }}>{s.title}</td><td>{s.type}</td><td className="num">{s.year}</td><td><Badge tone={s.area === 'Family' ? 'gold' : s.area === 'General' ? 'muted' : 'info'}>{s.area}</Badge></td><td className="num">{s.sectionCount || '—'}</td><td><Status s={s.label} /></td>
            <td><div className="row-actions">{s.sectionCount > 0 && <RowAction icon={BookOpen} label="Read the text" onClick={() => setRead(s)} />}<a className="ra" href={s.officialUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open the official text of ${s.title}`} title="Open official text"><ExternalLink size={16} /></a>
              <RowAction icon={UploadIcon} label={s.sectionCount > 0 ? 'Replace the text' : 'Add the text'} onClick={() => setText(s)} disabled={!can('kb', 'add')} reason={NO_PERM} />
              {s.status !== 'verified' && <RowAction icon={Check} label="Mark verified" tone="ok" onClick={() => setStatus(s, 'verified', `${s.title} is verified and visible to citizens`)} disabled={!can('kb', 'verify')} reason={NO_PERM} />}
              {s.status !== 'retired' && <RowAction icon={Archive} label="Retire" tone="danger" onClick={() => setRetire(s)} disabled={!can('kb', 'retire')} reason={NO_PERM} />}</div></td></tr>)}</tbody></table></div>}
        <Pager t={t} />
      </div>
      <Modal open={!!add} onClose={() => setAdd(null)} wide label="Add legal source">
        {add && <form onSubmit={save} noValidate>
          <h3>Add legal source</h3><p className="muted sub" style={{ marginBottom: 16 }}>Use the title and link from the official publication. Another check is needed before citizens see it.</p>
          <Field label="Title" error={err.title} required><input className="input" value={add.title} onChange={up('title')} maxLength={200} placeholder="e.g. Muslim Family Laws Ordinance" /></Field>
          <div className="row"><Field label="Type" error={err.type}><select className="select" value={add.type} onChange={up('type')}>{['Act', 'Ordinance', 'Order', 'Code', 'Constitution', 'Rules', 'Judgment'].map(x => <option key={x}>{x}</option>)}</select></Field><Field label="Year" error={err.year} required><input className="input" inputMode="numeric" value={add.year} onChange={up('year')} /></Field><Field label="Legal area"><select className="select" value={add.legalArea} onChange={up('legalArea')}><option value="property">Property</option><option value="family">Family</option><option value="general">General</option></select></Field><Field label="Applies in"><select className="select" value={add.appliesIn} onChange={up('appliesIn')}>{KB_PLACES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field></div>
          <Field label="Official link" error={err.officialUrl} required><input className="input" type="url" value={add.officialUrl} onChange={up('officialUrl')} placeholder="https://" /></Field>
          <div className="m-actions"><Btn type="button" onClick={() => setAdd(null)}>Cancel</Btn><Btn variant="primary" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : 'Add source'}</Btn></div>
        </form>}
      </Modal>
      <Modal open={!!read} onClose={() => setRead(null)} wide label={read ? `Text of ${read.title}` : undefined}>
        {read && <><h3>{read.title}</h3><p className="muted sub" style={{ marginBottom: 12 }}>{KB_LABEL[read.status]} · Compare a few sections with the official file.</p>
          <LawHistory law={read} />
          <LawText path={`/admin/kb/sources/${read.id}/sections`} />
          <div className="m-actions"><a className="btn" href={read.officialUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} />Official text</a>
            {read.status !== 'verified' && <Btn variant="primary" icon={Check} disabled={!can('kb', 'verify')} title={can('kb', 'verify') ? undefined : NO_PERM} onClick={() => { setStatus(read, 'verified', `${read.title} is verified and visible to citizens`); setRead(null) }}>Mark verified</Btn>}</div></>}
      </Modal>
      <Modal open={!!text} onClose={() => setText(null)} wide label={text ? `Text of ${text.title}` : undefined}>{text && <UploadText law={text} onClose={() => setText(null)} onSaved={() => { setText(null); load() }} />}</Modal>
      <Confirm open={!!retire} onClose={() => setRetire(null)} danger title="Retire this source?" confirmLabel="Retire" body={retire && `Citizens will no longer see ${retire.title}. You can verify it again later.`} onConfirm={() => setStatus(retire, 'retired', `${retire.title} retired`)} />
    </>
  )
}

// report type -> the monthly series it reads (GET /admin/overview)
const REPORTS = { 'User growth': null, 'Citizen registrations': 'Users', 'Lawyer registrations': 'Lawyers', 'Legal cases': 'cases', 'Consultation requests': 'requests', 'AI usage': 'consultations', 'Annual summary': 'all' }
const COLS = [['Users', 'New citizens'], ['Lawyers', 'New lawyers'], ['cases', 'Cases'], ['requests', 'Consultation requests'], ['consultations', 'AI chats'], ['analyses', 'Document analyses']]
export function Reports() {
  const [type, setType] = useState('User growth')
  const [range, setRange] = useState('Monthly')
  const toast = useToast(); const { can } = useAdmin(); const gate = can('reports', 'export') ? {} : { disabled: true, title: NO_PERM }
  const ov = useOverview()
  if (ov.loading) return <PageSkeleton />
  const monthly = ov.data?.monthly || []; const key = REPORTS[type]
  const chart = type === 'User growth' ? (ov.data?.growth?.[range] || []) : key === 'all' ? COLS.map(([k, name]) => ({ name, users: monthly.reduce((s, m) => s + (m[k] || 0), 0) })) : monthly.map(x => ({ name: x.name, users: x[key] || 0 }))
  const file = `${type.toLowerCase().replace(/ /g, '-')}-${new Date().toISOString().slice(0, 10)}`
  const csv = () => {
    if (key === 'all') saveCsv(`${file}.csv`, ['Month', ...COLS.map(c => c[1])], monthly.map(m => [m.name, ...COLS.map(([k]) => m[k] || 0)]))
    else saveCsv(`${file}.csv`, ['Period', type], chart.map(x => [x.name, x.users]))
    toast(`${file}.csv saved to your downloads`)
  }
  return (
    <>
      <PageHeader eyebrow="Intelligence" title="Reports & Exports" desc="Numbers from the live database, ready to export.">
        <Btn icon={Download} onClick={csv} {...gate}>CSV</Btn><Btn variant="primary" icon={Printer} onClick={() => window.print()} {...gate}>Print or save as PDF</Btn>
      </PageHeader>
      {ov.error && <div className="callout danger" role="alert" style={{ marginBottom: 16 }}>{ov.error}</div>}
      <div className="grid g-2-1">
        <div className="card">
          <div className="card-head"><div><h3>{type}</h3><div className="card-sub">{type === 'User growth' ? `New accounts · ${range.toLowerCase()} view` : key === 'all' ? 'Totals for the last 12 months' : 'Per month, last 12 months'}</div></div>{type === 'User growth' && <Seg options={['Weekly', 'Monthly', 'Yearly']} value={range} onChange={setRange} />}</div>
          <ResponsiveContainer width="100%" height={300}><BarChart data={chart} margin={{ left: -14 }}><CartesianGrid stroke="var(--line-2)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} allowDecimals={false} /><Tooltip content={<ChartTip />} cursor={{ fill: 'var(--line-2)' }} /><Bar key={type + range} dataKey="users" name={type} fill="var(--c1)" radius={[1, 1, 0, 0]} animationDuration={800} /></BarChart></ResponsiveContainer>
        </div>
        <div className="card"><h3 style={{ marginBottom: 12 }}>Report type</h3>
          {Object.keys(REPORTS).map(k => <button key={k} onClick={() => setType(k)} aria-pressed={type === k} className={`hist-item ${type === k ? 'on' : ''}`} style={{ marginBottom: 4, display: 'flex', justifyContent: 'space-between' }}>{k}{type === k && <Check size={15} color="var(--gold)" />}</button>)}
        </div>
      </div>
    </>
  )
}

// Lawyer reviews written by clients. Removing one needs a reason and is written to the audit log.
export function Moderation() {
  const [tab, setTab] = useState('Visible'); const [rows, setRows] = useState(null)
  const [hide, setHide] = useState(null); const [reason, setReason] = useState('')
  const toast = useToast(); const { can } = useAdmin()
  const load = () => { setRows(null); return api.all(`/admin/reviews?hidden=${tab === 'Removed'}`).then(r => setRows(r.items)).catch(e => { setRows([]); toast(e.message, 'error') }) }
  useEffect(() => { load() }, [tab])   // eslint-disable-line react-hooks/exhaustive-deps
  const remove = async () => { try { await api.post(`/reviews/${hide.id}/hide`, { reason: reason.trim() }); toast('Review removed and recorded in the audit log'); setHide(null); load() } catch (e) { toast(e.message, 'error') } }
  return (
    <>
      <PageHeader eyebrow="Operations" title="Reports & Moderation" desc="Read the reviews clients wrote about lawyers and remove those that break the rules." />
      <LimitedNote mod="moderation" />
      <Tabs id="mod" value={tab} onChange={setTab} tabs={['Visible', 'Removed']} />
      {!rows ? <PageSkeleton /> : rows.length === 0 ? <div className="card"><Empty kind="shield" title={tab === 'Removed' ? 'No removed reviews' : 'No reviews to check'} text="Reviews appear here when clients write them." /></div> :
        <div style={{ display: 'grid', gap: 12 }}>{rows.map(r => <div className="card hover" key={r.id} style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <Badge tone="info" icon={Star}>{r.rating} of 5</Badge><div style={{ flex: 1, minWidth: 220 }}><b>{r.comment || 'No comment'}</b><div className="muted" style={{ fontSize: 12.5 }}>About {r.lawyer || 'a lawyer'} · {ago(r.createdAt)}{r.hiddenReason ? ` · Removed: ${r.hiddenReason}` : ''}</div></div>
          {!r.isHidden && <Btn variant="danger" icon={Trash2} onClick={() => { setReason(''); setHide(r) }} {...(can('moderation', 'remove') ? {} : { disabled: true, title: NO_PERM })}>Remove</Btn>}</div>)}</div>}
      <Modal open={!!hide} onClose={() => setHide(null)} label="Remove review">
        <h3>Remove this review?</h3><p className="muted sub" style={{ marginBottom: 14 }}>It will no longer be shown or counted in the lawyer’s rating.</p>
        <Field label="Reason" required><textarea className="textarea" value={reason} maxLength={300} onChange={e => setReason(e.target.value)} placeholder="e.g. Contains a phone number" /></Field>
        <div className="m-actions"><Btn onClick={() => setHide(null)}>Cancel</Btn><Btn variant="danger" disabled={reason.trim().length < 3} onClick={remove}>Remove review</Btn></div>
      </Modal>
    </>
  )
}

export function AuditLog() {
  const [admin, setAdmin] = useState('All')
  const [all, setAll] = useState(null); const toast = useToast()
  useEffect(() => { api.all('/admin/audit-logs').then(r => setAll(r.items.map(auditRow))).catch(e => { setAll([]); toast(e.message, 'error') }) }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const names = [...new Set((all || []).map(a => a.actor))]
  const rows = (all || []).filter(r => admin === 'All' || r.actor === admin)
  const t = useTable(rows, { searchKeys: ['action', 'target'], pageSize: 8 })
  if (!all) return <PageSkeleton />
  return (
    <>
      <PageHeader eyebrow="System" title="Audit Log" desc="Every recorded action, who took it and when." />
      <div className="tbl-wrap"><div className="tbl-bar"><SearchBox value={t.q} onChange={t.setQ} placeholder="Filter by action or target" /><select className="select" style={{ width: 170 }} value={admin} onChange={e => setAdmin(e.target.value)} aria-label="Person"><option>All</option>{names.map(n => <option key={n}>{n}</option>)}</select></div>
        <div className="tbl-scroll"><table><thead><tr><Th>Person</Th><Th t={t} k="action">Action</Th><Th>Target</Th><Th t={t} k="time">Timestamp</Th></tr></thead>
          <tbody>{t.view.map(r => <tr key={r.id}><td><div className="cell-user"><Avatar name={r.actor} size={30} /><div><b>{r.actor}</b><span>{r.role}</span></div></div></td><td><Badge tone={/reject|suspend|deactivat|delet|retire|remove|hide/i.test(r.action) ? 'danger' : 'success'}>{r.action}</Badge></td><td>{r.target}</td><td className="num muted">{r.time}</td></tr>)}</tbody></table></div><Pager t={t} /></div>
    </>
  )
}

const SWITCHES = [['maintenance', 'Maintenance mode', 'Pause the service for citizens and lawyers'], ['citizenSignup', 'Open citizen sign-ups', 'Allow new citizen registrations'], ['lawyerSignup', 'Accept lawyer applications', 'Allow new lawyers to apply for verification']]
function PlatformSwitches() {
  const [p, setP] = useState(null); const [err, setErr] = useState(''); const [ask, setAsk] = useState(false); const toast = useToast()
  useEffect(() => { api.get('/admin/settings').then(setP).catch(e => setErr(e.message)) }, [])
  const set = async (k, label, v) => { try { setP(await api.put('/admin/settings', { [k]: v })); toast(`${label} ${v ? 'turned on' : 'turned off'}`) } catch (e) { toast(e.message, 'error') } }
  if (err) return <div className="callout danger" role="alert">{err}</div>
  if (!p) return <PageSkeleton />
  return <>
    {SWITCHES.map(([k, a, b]) => <div className="list-row" key={k}><div className="grow"><b>{a}</b><span className="s">{b}</span></div><Switch on={p[k]} onChange={v => k === 'maintenance' && v ? setAsk(true) : set(k, a, v)} label={a} /></div>)}
    <Confirm open={ask} onClose={() => setAsk(false)} danger title="Turn on maintenance mode?" confirmLabel="Turn on" body="Citizens and lawyers cannot use the service until you turn it off again." onConfirm={() => set('maintenance', 'Maintenance mode', true)} />
  </>
}

function AdminProfile() {
  const { user, reload } = useSession(); const { me } = useAdmin(); const toast = useToast()
  const [name, setName] = useState(user.fullName); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const save = async e => {
    e.preventDefault()
    const er = nameError(name); setErr(er); if (er) return
    setBusy(true)
    try { await api.patch('/users/me', { fullName: name.trim() }); await reload(); toast('Profile saved') } catch (ex) { setErr(ex.fields?.fullName || ex.message) } finally { setBusy(false) }
  }
  return <form onSubmit={save} noValidate>
    <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 20 }}><Avatar name={me.name} size={64} /><div><b>{me.name}</b><div className="muted">{me.role}</div></div></div>
    <div className="row"><Field label="Full name" error={err} required><input className="input" value={name} onChange={e => { setName(e.target.value); setErr('') }} autoComplete="name" /></Field><Field label="Email" hint="Used to sign in. Change it in the Security tab."><input className="input" value={me.email} readOnly /></Field></div>
    <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}><Btn variant="primary" type="submit" disabled={busy || name.trim() === user.fullName}>{busy ? 'Saving…' : 'Save changes'}</Btn></div>
  </form>
}

export function AdminSettings() {
  const [tab, setTab] = useState(new URLSearchParams(window.location.search).get('tab') === 'Security' ? 'Security' : 'Profile')
  const { can } = useAdmin(); const { user } = useSession()
  return (
    <>
      <PageHeader eyebrow="System" title="Settings" desc="Manage your admin profile, security and platform behaviour." />
      <Tabs id="as" value={tab} onChange={setTab} tabs={can('settings', 'edit') ? ['Profile', 'Security', 'Notifications', 'Platform'] : ['Profile', 'Security', 'Notifications']} />
      <div className="card" style={{ maxWidth: 720 }}>
        {tab === 'Profile' && <AdminProfile />}
        {tab === 'Security' && <><h3 style={{ marginBottom: 12 }}>Login email</h3><EmailForm /><div className="divider" /><h3 style={{ marginBottom: 12 }}>Password</h3><PasswordForm /><div className="divider" /><TwoFactor /><div className="divider" /><div className="list-row"><ShieldCheck size={18} color="var(--success)" /><div className="grow"><b>Last sign-in</b><span className="s">{lastSignIn(user)}</span></div></div></>}
        {tab === 'Notifications' && <NotificationPrefs portal="admin" />}
        {tab === 'Platform' && <PlatformSwitches />}
      </div>
    </>
  )
}
