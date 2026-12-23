import { useState, useEffect } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { ArrowLeft, FileText, Upload, StickyNote, History, Plus, ShieldCheck } from 'lucide-react'
import { PageHeader, Tabs, useTable, SearchBox, Th, Pager, Status, Badge, Btn, useToast, Avatar, Drawer, Confirm, PageSkeleton, Empty } from '../../components/ui'
import { CASE_STAGES, STAGE_KEY } from '../../data/constants'
import { useConsults } from '../../components/consults'
import { checkFile } from '../../lib/validate'
import { saveDocument } from '../../lib/files'
import { useCases, caseFromApi } from '../user/Cases'
import { api, ago, statusLabel } from '../../lib/api'
import { StageBar } from '../admin/Cases'

export function LCases() {
  const [tab, setTab] = useState('All'); const [cat, setCat] = useState('All'); const [st, setSt] = useState('All')
  const nav = useNavigate()
  const { list: ALL, loading, error } = useCases()        // only cases assigned to this lawyer
  const f = { All: () => true, Active: c => c.stageIdx === 3 || c.stageIdx === 2, Pending: c => c.stageIdx <= 1 || c.lawyer === '—', Completed: c => c.stageIdx >= 4 }
  const base = ALL.filter(f[tab]).filter(c => (cat === 'All' || c.cat === cat) && (st === 'All' || c.status === st))
  const t = useTable(base, { searchKeys: ['id', 'title'], pageSize: 7 })
  return (
    <>
      <PageHeader eyebrow="Practice" title="Case Management" desc="Only cases that clients have consented to share with you are listed." />
      {error && <div className="callout danger" role="alert" style={{ marginBottom: 14 }}>{error}</div>}
      <Tabs id="lc" value={tab} onChange={setTab} tabs={['All', 'Active', 'Pending', 'Completed'].map(k => ({ key: k, label: k, count: ALL.filter(f[k]).length }))} />
      <div className="tbl-wrap">
        <div className="tbl-bar"><SearchBox value={t.q} onChange={t.setQ} placeholder="Search by Case ID" />
          <select className="select" style={{ width: 170 }} value={cat} onChange={e => setCat(e.target.value)} aria-label="Category"><option>All</option><option>Property Disputes</option><option>Family Law</option></select>
          <select className="select" style={{ width: 170 }} value={st} onChange={e => setSt(e.target.value)} aria-label="Status"><option>All</option>{CASE_STAGES.map(s => <option key={s}>{s}</option>)}</select></div>
        {loading ? <PageSkeleton /> : <div className="tbl-scroll"><table><thead><tr><Th t={t} k="id">Case ID</Th><Th t={t} k="title">Title</Th><Th>Category</Th><Th t={t} k="user">Client</Th><Th t={t} k="status">Status</Th><Th t={t} k="date">Opened</Th></tr></thead>
          <tbody>{t.view.map(c => <tr key={c.id} style={{ cursor: 'pointer' }} onClick={() => nav(`/lawyer/cases/${c.id}`)}><td className="num" style={{ fontWeight: 800 }}>{c.id}</td><td style={{ fontWeight: 700 }}>{c.title}</td><td><Badge tone={c.cat === 'Family Law' ? 'gold' : 'info'}>{c.cat}</Badge></td><td><div className="cell-user"><Avatar name={c.user} size={28} />{c.user}</div></td><td><Status s={c.status} /></td><td className="num">{c.date}</td></tr>)}</tbody></table></div>}
        {!loading && ALL.length === 0 && <Empty kind="folder" title="No cases yet" text="Cases appear here when a client's consultation request linked to a case is accepted." />}
        <Pager t={t} />
      </div>
    </>
  )
}

export function LCaseDetail() {
  const { id } = useParams()
  const [c, setCase] = useState(null); const [err, setErr] = useState('')
  const [notes, setNotes] = useState([]); const [note, setNote] = useState('')
  const [hist, setHist] = useState(false); const [ask, setAsk] = useState(null); const [busy, setBusy] = useState(false)
  const toast = useToast(); const { list, reply } = useConsults()
  const load = () => api.get(`/cases/${id}`).then(r => setCase(caseFromApi(r))).catch(e => setErr(e.message))
  useEffect(() => { setCase(null); setErr(''); load(); api.get(`/cases/${id}/notes`).then(r => setNotes(r.items)).catch(() => {}) }, [id])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!c) return err ? <div className="card"><Empty kind="folder" title="Case not found" text={err} action={<Link to="/lawyer/cases" className="btn primary">All cases</Link>} /></div> : <PageSkeleton />
  const stage = c.stageIdx
  const chat = list.find(x => x.mine && x.caseId === c.id && x.status === 'Accepted')
  const docs = (chat?.thread || []).filter(m => m.file)
  const log = c.history.slice().reverse().map(h => [`${statusLabel(h.status)}${h.note ? ` · ${h.note}` : ''}`, ago(h.at)])
  const NEXT = { 1: [2, 5], 2: [3, 5], 3: [4, 5], 4: [3, 5] }[stage] || []      // the moves the server allows
  const update = async i => {          // the client is notified and sees it on the case timeline
    try { await api.post(`/cases/${c.id}/status`, { status: STAGE_KEY[i] }); await load(); toast(`Status updated: ${CASE_STAGES[i]}. The client was notified.`) } catch (e) { toast(e.message, 'error') }
  }
  const upload = async f => {
    if (!f) return; const er = checkFile(f); if (er) return toast(er, 'error')
    setBusy(true)
    try { await reply(chat.id, 'Shared a document privately', f.name, f); toast(`${f.name} shared privately with ${c.user}`) } catch { /* shown */ } finally { setBusy(false) }
  }
  const addNote = async () => { if (!note.trim()) return; try { const n = await api.post(`/cases/${c.id}/notes`, { body: note.trim() }); setNotes(x => [n, ...x]); setNote(''); toast('Note saved') } catch (e) { toast(e.message, 'error') } }
  return (
    <>
      <Link to="/lawyer/cases" className="muted" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontWeight: 700, fontSize: 13, marginBottom: 14 }}><ArrowLeft size={14} />All cases</Link>
      <div className="ph" style={{ marginBottom: 16 }}><div className="grow"><div className="eyebrow">{c.id} · {c.cat}</div><h1>{c.title}</h1></div><Btn icon={History} onClick={() => setHist(true)}>View history</Btn></div>
      <div className="card" style={{ marginBottom: 18 }}><StageBar idx={stage} /></div>
      <div className="grid g-8-4">
        <div style={{ display: 'grid', gap: 18 }}>
          <div className="card"><div className="callout gold" style={{ marginBottom: 14 }}><ShieldCheck size={16} color="var(--gold)" /><span>Read-only access to items the client consented to share. Access ends if the client stops sharing.</span></div>
            <h3>Case description</h3><p className="sub" style={{ lineHeight: 1.75, margin: '6px 0 14px' }}>{c.facts || 'The client has not added a description.'}</p>
            <dl className="kv"><dt>Client</dt><dd>{c.user}</dd><dt>Category</dt><dd>{c.cat}</dd>{c.topic && <><dt>Topic</dt><dd>{c.topic}</dd></>}<dt>Opened</dt><dd>{c.date}</dd></dl></div>
          <div className="card"><div className="card-head"><h3>Documents</h3>{chat && <label className="btn ghost sm" aria-busy={busy}><Upload size={14} />{busy ? 'Uploading…' : 'Share a file'}<input type="file" hidden disabled={busy} accept=".pdf,.jpg,.jpeg,.png" onChange={e => { upload(e.target.files[0]); e.target.value = '' }} /></label>}</div>
            {docs.length === 0 && <p className="muted" style={{ fontSize: 13 }}>No documents have been shared in the private chat yet.</p>}
            {docs.map((d, i) => <div className="list-row" key={i}><span className="ico"><FileText size={16} /></span><div className="grow"><b>{d.file}</b><span className="s">{d.w === 'L' ? 'Shared by you' : `Shared by ${c.user}`}</span></div><Btn size="sm" onClick={async () => { try { await saveDocument(d.docId, d.file) } catch (e) { toast(e.message, 'error') } }}>Download</Btn></div>)}</div>
          <div className="card"><h3 style={{ marginBottom: 10 }}>Case notes</h3>
            <div className="comp-box" style={{ marginBottom: 12 }}><textarea rows={2} placeholder="Add a private note…" value={note} maxLength={2000} onChange={e => setNote(e.target.value)} style={{ flex: 1, border: 'none', outline: 'none', background: 'none', resize: 'none', padding: 6 }} aria-label="Add note" /><Btn variant="primary" icon={Plus} disabled={!note.trim()} onClick={addNote}>Add</Btn></div>
            {notes.length === 0 && <p className="muted" style={{ fontSize: 13 }}>Only you can see your notes.</p>}
            {notes.map(n => <div key={n.id} className="list-row"><StickyNote size={16} color="var(--gold)" /><div className="grow"><b style={{ fontWeight: 600, whiteSpace: 'pre-wrap' }}>{n.body}</b><span className="s">{ago(n.createdAt)}</span></div></div>)}</div>
        </div>
        <div style={{ display: 'grid', gap: 18, alignSelf: 'start' }}>
          <div className="card"><h3 style={{ marginBottom: 10 }}>Update status</h3><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{CASE_STAGES.map((s, i) => i < 2 ? null : <button key={s} className={`chip ${stage === i ? 'on' : ''}`} aria-pressed={stage === i} disabled={!NEXT.includes(i)} onClick={() => i === 5 ? setAsk(i) : update(i)}>{s}</button>)}</div><p className="muted" style={{ fontSize: 12, marginTop: 10 }}>Updates appear on the client’s case timeline.</p></div>
          <div className="card"><h3 style={{ marginBottom: 12 }}>Activity timeline</h3><div className="tl-list">{log.map(([a, d], i) => <div key={a + i} className={`tl-item done ${i === 0 ? 'now' : ''}`}><div className="pt" /><b style={{ fontSize: 13 }}>{a}</b><span>{d}</span></div>)}</div></div>
        </div>
      </div>
      <Drawer open={hist} onClose={() => setHist(false)} title="Case history"><div className="tl-list">{log.map(([a, d], i) => <div key={i} className="tl-item done"><div className="pt" /><b>{a}</b><span>{d}</span></div>)}</div></Drawer>
      <Confirm open={!!ask} onClose={() => setAsk(null)} danger title="Close this case?" confirmLabel="Close case" body="A closed case cannot be opened again. The client is notified." onConfirm={() => update(ask)} />
    </>
  )
}
