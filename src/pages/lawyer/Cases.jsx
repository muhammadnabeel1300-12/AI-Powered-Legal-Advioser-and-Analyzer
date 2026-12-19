import { useState, useEffect } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { ArrowLeft, FileText, Upload, StickyNote, History, Plus, ShieldCheck, Send } from 'lucide-react'
import { PageHeader, Tabs, useTable, SearchBox, Th, Pager, Status, Badge, Btn, useToast, Avatar, Modal, Field, Drawer, PageSkeleton, Empty } from '../../components/ui'
import { CASES, CASE_STAGES } from '../../data/mock'
import { useCases, caseFromApi } from '../user/Cases'
import { api, ago, statusLabel } from '../../lib/api'

const STAGE_KEY = ['submitted', 'under_review', 'lawyer_assigned', 'in_progress', 'resolved', 'closed']
import { StageBar } from '../admin/Cases'

export function LCases() {
  const [tab, setTab] = useState('All'); const [cat, setCat] = useState('All'); const [st, setSt] = useState('All')
  const nav = useNavigate()
  const { list, loading, apiMode } = useCases()        // API: only cases assigned to this lawyer
  const ALL = apiMode ? list : CASES
  const f = { All: () => true, Active: c => c.stageIdx === 3 || c.stageIdx === 2, Pending: c => c.stageIdx <= 1 || c.lawyer === '—', Completed: c => c.stageIdx >= 4 }
  const base = ALL.filter(f[tab]).filter(c => (cat === 'All' || c.cat === cat) && (st === 'All' || c.status === st))
  const t = useTable(base, { searchKeys: ['id', 'title'], pageSize: 7 })
  return (
    <>
      <PageHeader eyebrow="Practice" title="Case Management" desc="Only cases that clients have consented to share with you are listed." />
      <Tabs id="lc" value={tab} onChange={setTab} tabs={['All', 'Active', 'Pending', 'Completed'].map(k => ({ key: k, label: k, count: ALL.filter(f[k]).length }))} />
      <div className="tbl-wrap">
        <div className="tbl-bar"><SearchBox value={t.q} onChange={t.setQ} placeholder="Search by Case ID" />
          <select className="select" style={{ width: 170 }} value={cat} onChange={e => setCat(e.target.value)} aria-label="Category"><option>All</option><option>Property Disputes</option><option>Family Law</option></select>
          <select className="select" style={{ width: 170 }} value={st} onChange={e => setSt(e.target.value)} aria-label="Status"><option>All</option>{CASE_STAGES.map(s => <option key={s}>{s}</option>)}</select></div>
        {loading ? <PageSkeleton /> : <div className="tbl-scroll"><table><thead><tr><Th t={t} k="id">Case ID</Th><Th t={t} k="title">Title</Th><Th>Category</Th><Th t={t} k="user">Client</Th><Th t={t} k="status">Status</Th><Th t={t} k="date">Opened</Th></tr></thead>
          <tbody>{t.view.map(c => <tr key={c.id} style={{ cursor: 'pointer' }} onClick={() => nav(`/lawyer/cases/${c.id}`)}><td className="num" style={{ fontWeight: 800 }}>{c.id}</td><td style={{ fontWeight: 700 }}>{c.title}</td><td><Badge tone={c.cat === 'Family Law' ? 'gold' : 'info'}>{c.cat}</Badge></td><td><div className="cell-user"><Avatar name={c.user} size={28} />{c.user}</div></td><td><Status s={c.status} /></td><td className="num">{c.date}</td></tr>)}</tbody></table></div>}
        {!loading && apiMode && ALL.length === 0 && <Empty kind="folder" title="No cases yet" text="Cases appear here when a client's consultation request linked to a case is accepted." />}
        <Pager t={t} />
      </div>
    </>
  )
}

export function LCaseDetail() {
  const { id } = useParams()
  const { apiMode } = useCases()
  const [live, setLive] = useState(null); const [loadErr, setLoadErr] = useState('')
  useEffect(() => { if (apiMode) api.get(`/cases/${id}`).then(r => { const x = caseFromApi(r); setLive(x); setStage(x.stageIdx); setLog(x.history.slice().reverse().map(h => [`${statusLabel(h.status)}${h.note ? ' · ' + h.note : ''}`, ago(h.at)])) }).catch(e => setLoadErr(e.message)) }, [apiMode, id])
  const c = live || CASES.find(x => x.id === id) || CASES[0]
  const [stage, setStage] = useState(Math.max(c.stageIdx, 2))
  const [notes, setNotes] = useState([['Client confirms verbal notice only; rent paid through October.', 'Today, 9:40 AM']])
  const [note, setNote] = useState('')
  const [hist, setHist] = useState(false)
  const [docs, setDocs] = useState(['Rent_Agreement_2024.pdf', 'Eviction_Notice_Photo.jpg'])
  const [log, setLog] = useState([['Consultation accepted', 'Yesterday'], ['Case shared by client (summary, guidance, 2 documents)', 'Yesterday']])
  const toast = useToast()
  const update = async s => {
    const i = CASE_STAGES.indexOf(s)
    if (live) {   // saved on the server; the server allows only the next steps and notifies the client
      try { await api.post(`/cases/${live.id}/status`, { status: STAGE_KEY[i] }) } catch (e) { toast(e.message, 'error'); return }
    }
    setStage(i); setLog(l => [[`Status updated to ${s}`, 'Just now'], ...l]); toast(`Status updated: ${s} — visible on client timeline`)
  }
  if (apiMode && !live) return loadErr ? <div className="card"><Empty kind="folder" title="Case not found" text={loadErr} action={<Link to="/lawyer/cases" className="btn primary">All cases</Link>} /></div> : <PageSkeleton />
  return (
    <>
      <Link to="/lawyer/cases" className="muted" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontWeight: 700, fontSize: 13, marginBottom: 14 }}><ArrowLeft size={14} />All cases</Link>
      <div className="ph" style={{ marginBottom: 16 }}><div className="grow"><div className="eyebrow">{c.id} · {c.cat}</div><h1>{c.title}</h1></div><Btn icon={History} onClick={() => setHist(true)}>View history</Btn></div>
      <div className="card" style={{ marginBottom: 18 }}><StageBar idx={stage} /></div>
      <div className="grid g-8-4">
        <div style={{ display: 'grid', gap: 18 }}>
          <div className="card"><div className="callout gold" style={{ marginBottom: 14 }}><ShieldCheck size={16} color="var(--gold)" /><span>Read-only access to items the client consented to share. Access ends if the client stops sharing.</span></div>
            <h3>Case description</h3><p className="sub" style={{ lineHeight: 1.75, margin: '6px 0 14px' }}>{live ? (c.facts || 'The client has not added a description.') : <>The client has rented the property for four years and pays rent monthly. The landlord verbally asked the client to vacate within seven days. No written notice has been received. The client wants to understand a lawful notice period and options.</>}</p>
            <dl className="kv"><dt>Client</dt><dd>{c.user}</dd><dt>Category</dt><dd>{c.cat}</dd><dt>Hearing date</dt><dd>Not yet set</dd><dt>Important dates</dt><dd>Rent due 5th · Reply deadline Fri</dd></dl></div>
          <div className="card"><div className="card-head"><h3>Documents</h3><label className="btn ghost sm"><Upload size={14} />Upload<input type="file" hidden onChange={e => e.target.files[0] && (setDocs(d => [...d, e.target.files[0].name]), toast('Document uploaded'))} /></label></div>{docs.map(d => <div className="list-row" key={d}><span className="ico"><FileText size={16} /></span><div className="grow"><b>{d}</b></div><Btn size="sm" onClick={() => toast('Opening (demo)')}>Open</Btn></div>)}</div>
          <div className="card"><h3 style={{ marginBottom: 10 }}>Case notes</h3>
            <div className="comp-box" style={{ marginBottom: 12 }}><textarea rows={2} placeholder="Add a private note…" value={note} onChange={e => setNote(e.target.value)} style={{ flex: 1, border: 'none', outline: 'none', background: 'none', resize: 'none', padding: 6 }} aria-label="Add note" /><Btn variant="primary" icon={Plus} onClick={() => { if (!note.trim()) return; setNotes([[note, 'Just now'], ...notes]); setNote(''); toast('Note added') }}>Add</Btn></div>
            {notes.map(([n, d], i) => <div key={i} className="list-row"><StickyNote size={16} color="var(--gold)" /><div className="grow"><b style={{ fontWeight: 600 }}>{n}</b><span className="s">{d}</span></div></div>)}</div>
        </div>
        <div style={{ display: 'grid', gap: 18, alignSelf: 'start' }}>
          <div className="card"><h3 style={{ marginBottom: 10 }}>Update status</h3><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{CASE_STAGES.slice(2).map(s => <button key={s} className={`chip ${CASE_STAGES[stage] === s ? 'on' : ''}`} onClick={() => update(s)}>{s}</button>)}</div><p className="muted" style={{ fontSize: 12, marginTop: 10 }}>Updates appear on the client’s case timeline.</p></div>
          <div className="card"><h3 style={{ marginBottom: 12 }}>Activity timeline</h3><div className="tl-list">{log.map(([a, d], i) => <div key={a + i} className={`tl-item done ${i === 0 ? 'now' : ''}`}><div className="pt" /><b style={{ fontSize: 13 }}>{a}</b><span>{d}</span></div>)}</div></div>
        </div>
      </div>
      <Drawer open={hist} onClose={() => setHist(false)} title="Case history"><div className="tl-list">{[...log, ['Case created by client', c.date]].map(([a, d], i) => <div key={i} className="tl-item done"><div className="pt" /><b>{a}</b><span>{d}</span></div>)}</div></Drawer>
    </>
  )
}
