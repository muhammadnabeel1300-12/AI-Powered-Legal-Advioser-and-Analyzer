import { useState, useEffect } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { Eye, ArrowLeft, FileText, ShieldCheck } from 'lucide-react'
import { PageHeader, Status, useTable, SearchBox, Th, Pager, RowAction, Avatar, Badge, Empty, PageSkeleton } from '../../components/ui'
import { useCases, caseFromApi } from '../user/Cases'
import { api } from '../../lib/api'
import { CASES, CASE_STAGES, AUDIT } from '../../data/mock'

export function StageBar({ idx }) {
  return (
    <div className="stepper">
      {CASE_STAGES.map((s, i) => (<span key={s} style={{ display: 'contents' }}>
        <div className={`step ${i < idx ? 'done' : i === idx ? 'now' : ''}`}><span className="n">{i < idx ? '✓' : i + 1}</span>{s}</div>
        {i < CASE_STAGES.length - 1 && <div className="step-line"><i style={{ transform: `scaleX(${i < idx ? 1 : 0})`, transition: `transform .5s ${i * .12}s` }} /></div>}</span>))}
    </div>
  )
}

export function AdminCases() {
  const [cat, setCat] = useState('All'); const [st, setSt] = useState('All')
  const nav = useNavigate()
  const { list, loading, apiMode } = useCases()   // API mode: every case in MongoDB (needs cases.view); demo: sample cases
  const rows = (apiMode ? list : CASES).filter(c => (cat === 'All' || c.cat === cat) && (st === 'All' || c.status === st))
  const t = useTable(rows, { searchKeys: ['id', 'title', 'user'], pageSize: 7 })
  return (
    <>
      <PageHeader eyebrow="Operations" title="Legal Cases" desc="Monitor every case across the platform. Admins see metadata for moderation, not private case contents." />
      <div className="tbl-wrap">
        <div className="tbl-bar"><SearchBox value={t.q} onChange={t.setQ} placeholder="Search by case ID or title" />
          <select className="select" style={{ width: 170 }} value={cat} onChange={e => setCat(e.target.value)} aria-label="Category"><option>All</option><option>Property Disputes</option><option>Family Law</option></select>
          <select className="select" style={{ width: 170 }} value={st} onChange={e => setSt(e.target.value)} aria-label="Status"><option>All</option>{CASE_STAGES.map(s => <option key={s}>{s}</option>)}</select></div>
        <div className="tbl-scroll"><table>
          <thead><tr><Th t={t} k="id">Case ID</Th><Th t={t} k="title">Title</Th><Th>Category</Th><Th t={t} k="user">Citizen</Th><Th>Assigned lawyer</Th><Th t={t} k="status">Status</Th><Th t={t} k="date">Submitted</Th><Th>Updated</Th><Th /></tr></thead>
          <tbody>{!loading && t.view.length === 0 && <tr><td colSpan={9}><Empty kind="folder" title="No cases yet" text="Cases appear here when citizens submit them." /></td></tr>}{t.view.map(c => <tr key={c.id} style={{ cursor: 'pointer' }} onClick={() => nav(`/admin/cases/${c.id}`)}>
            <td className="num" style={{ fontWeight: 800 }}>{c.id}</td><td style={{ fontWeight: 700 }}>{c.title}</td><td><Badge tone={c.cat === 'Family Law' ? 'gold' : 'info'}>{c.cat}</Badge></td><td>{c.user}</td><td className="muted">{c.lawyer}</td><td><Status s={c.status} /></td><td className="num">{c.date}</td><td className="muted">{c.updated}</td>
            <td><RowAction icon={Eye} label="Details" /></td></tr>)}</tbody></table></div>
        <Pager t={t} />
      </div>
    </>
  )
}

export function AdminCaseDetail() {
  const { id } = useParams()
  const { apiMode } = useCases()
  const [live, setLive] = useState(null); const [err, setErr] = useState('')
  useEffect(() => { if (apiMode) api.get(`/cases/${id}`).then(r => setLive(caseFromApi(r))).catch(e => setErr(e.message)) }, [apiMode, id])
  if (apiMode && !live) return err ? <div className="card"><Empty kind="folder" title="Case not found" text={err} action={<Link to="/admin/cases" className="btn primary">All cases</Link>} /></div> : <PageSkeleton />
  const c = apiMode ? live : (CASES.find(x => x.id === id) || CASES[0])
  return (
    <>
      <Link to="/admin/cases" className="muted" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontWeight: 700, fontSize: 13, marginBottom: 14 }}><ArrowLeft size={14} />All cases</Link>
      <div className="ph" style={{ marginBottom: 18 }}><div className="grow"><div className="eyebrow">{c.id} · {c.cat}</div><h1>{c.title}</h1></div><Status s={c.status} /></div>
      <div className="card" style={{ marginBottom: 18 }}><StageBar idx={c.stageIdx} /></div>
      <div className="grid g-8-4">
        <div style={{ display: 'grid', gap: 18 }}>
          <div className="card"><h3>Case overview</h3><div className="card-sub">Summary shared for moderation purposes</div>
            <p className="sub" style={{ lineHeight: 1.7 }}>The citizen reports a dispute concerning “{c.title.toLowerCase()}”. Facts were collected through AI follow-up questions and a short case summary was generated. Detailed documents are visible only to the owner and consented lawyers.</p>
            <div className="divider" /><dl className="kv"><dt>Citizen</dt><dd>{c.user}</dd><dt>Assigned lawyer</dt><dd>{c.lawyer}</dd><dt>Submitted</dt><dd>{c.date}</dd>{!apiMode && <><dt>Documents</dt><dd>3 files (contents hidden)</dd></>}</dl></div>
          {!apiMode && <div className="card"><h3 style={{ marginBottom: 12 }}>Documents</h3>{['Rent agreement.pdf', 'Notice photo.jpg', 'Receipts.pdf'].map(d => <div className="list-row" key={d}><span className="ico"><FileText size={16} /></span><div className="grow"><b>{d}</b><span className="s">Metadata only</span></div><Badge icon={ShieldCheck} tone="gold">Private</Badge></div>)}</div>}
        </div>
        <div style={{ display: 'grid', gap: 18, alignSelf: 'start' }}>
          <div className="card"><h3 style={{ marginBottom: 12 }}>Activity timeline</h3><div className="tl-list">{apiMode ? c.history.map((h, i) => <div key={i} className={`tl-item done ${i === c.history.length - 1 ? 'now' : ''}`}><div className="pt" /><b>{CASE_STAGES[Math.max(0, ['submitted', 'under_review', 'lawyer_assigned', 'in_progress', 'resolved', 'closed'].indexOf(h.status))] || h.status}</b><span>{new Date(h.at).toLocaleDateString('en-GB')}</span></div>)
            : CASE_STAGES.slice(0, c.stageIdx + 1).map((s, i) => <div key={s} className={`tl-item done ${i === c.stageIdx ? 'now' : ''}`}><div className="pt" /><b>{s}</b><span>{c.date}</span></div>)}</div></div>
          {!apiMode && <div className="card"><h3 style={{ marginBottom: 10 }}>Audit trail</h3>{AUDIT.slice(0, 3).map((a, i) => <div className="list-row" key={i}><div className="grow"><b style={{ fontSize: 12.5 }}>{a[1]}</b><span className="s">{a[0]} · {a[3]}</span></div></div>)}</div>}
        </div>
      </div>
    </>
  )
}
