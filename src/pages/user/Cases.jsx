import { useState, useEffect, useCallback, useRef } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, FileText, Plus, Send, Check, Circle, ShieldOff, Search, Download, Lock, FolderOpen, ChevronRight, X } from 'lucide-react'
import { PageHeader, Btn, Status, Avatar, Tabs, Confirm, Modal, Field, useToast, Empty, PageSkeleton } from '../../components/ui'
import { useConsults } from '../../components/consults'
import { api, ago, day, statusLabel } from '../../lib/api'
import { saveDocument } from '../../lib/files'
import { CASE_STAGES, STAGE_KEY } from '../../data/constants'

// API case -> the shape these pages already use
export const caseFromApi = c => {
  const stageIdx = Math.max(0, STAGE_KEY.indexOf(c.status))
  return { id: c.caseNumber, title: c.title, cat: c.legalArea === 'family' ? 'Family Law' : 'Property Disputes', status: CASE_STAGES[stageIdx], stageIdx,
    lawyer: c.lawyerName || '—', lawyerId: c.lawyerId, user: c.ownerName, date: day(c.createdAt), updated: ago(c.updatedAt), facts: c.facts, topic: c.topic,
    history: c.statusHistory || [], checklist: c.checklist || [], conversationId: c.conversationId }
}
// the cases this person may see: own cases (citizen), assigned cases (lawyer), all (admin with cases.view)
export function useCases() {
  const [state, setState] = useState({ list: [], loading: true, error: '' })
  const reload = useCallback(() => api.all('/cases').then(r => setState({ list: r.items.map(caseFromApi), loading: false, error: '' }))
    .catch(e => setState(s => ({ ...s, loading: false, error: e.message }))), [])
  useEffect(() => { reload() }, [reload])
  return { ...state, reload }
}

// Plain-language "what happens next" for each stage, so the list answers one question: where is my case?
const NEXT = ['We are checking your details', 'Waiting for a lawyer to be assigned', 'Your lawyer is reviewing the case', 'Your lawyer is working on it', 'Your case is resolved', 'This case is closed']

export function MyCases() {
  const [open, setOpen] = useState(false); const [tab, setTab] = useState('All'); const [q, setQ] = useState('')
  const [form, setForm] = useState({ title: '', facts: '', area: 'property' }); const [err, setErr] = useState({}); const [busy, setBusy] = useState(false)
  const nav = useNavigate(); const toast = useToast()
  const { list: MINE, loading, error } = useCases()
  const reqId = useRef('')      // one id per opened form: a double click makes one case
  const f = { All: () => true, Active: c => c.stageIdx < 4, Resolved: c => c.stageIdx >= 4 }
  const rows = MINE.filter(f[tab]).filter(c => (c.id + ' ' + c.title).toLowerCase().includes(q.toLowerCase()))
  const create = async () => {
    const e = {}
    if (form.title.trim().length < 5) e.title = 'Give the case a short title (at least 5 characters).'
    if (form.facts.trim().length < 15) e.facts = 'Describe what happened in at least 15 characters.'
    setErr(e); if (Object.keys(e).length) return
    setBusy(true)
    try {
      const c = await api.post('/cases', { title: form.title.trim(), facts: form.facts.trim(), legalArea: form.area, clientRequestId: reqId.current })
      setOpen(false); setForm({ title: '', facts: '', area: 'property' }); toast(`Case ${c.caseNumber} created. You can track it here.`); nav(`/user/cases/${c.caseNumber}`)
    } catch (ex) { setErr({ title: ex.fields?.title, facts: ex.fields?.facts || (!ex.fields?.title ? ex.message : undefined) }) } finally { setBusy(false) }
  }
  const start = () => { reqId.current = `case-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`; setErr({}); setOpen(true) }
  return (
    <>
      <PageHeader eyebrow="My cases" title="My Cases" desc="See where each of your cases stands. Open a case for its full details.">
        <Btn variant="primary" icon={Plus} onClick={start}>New case</Btn>
      </PageHeader>
      <div className="mc-bar">
        <Tabs id="uc" value={tab} onChange={setTab} tabs={['All', 'Active', 'Resolved'].map(k => ({ key: k, label: k, count: MINE.filter(f[k]).length }))} />
        <div className="input-ic mc-search"><Search size={16} /><input className="input" placeholder="Search your cases" value={q} onChange={e => setQ(e.target.value)} aria-label="Search cases" /></div>
      </div>
      {error && <div className="callout danger" role="alert" style={{ marginBottom: 14 }}>{error}</div>}
      {loading ? <PageSkeleton /> : rows.length === 0 ? <div className="card"><Empty kind="folder" title="No cases found" text={q ? `Nothing matches “${q}”.` : 'You have no cases here yet.'} action={q ? <Btn onClick={() => setQ('')}>Clear search</Btn> : <Btn variant="primary" icon={Plus} onClick={start}>New case</Btn>} /></div> :
      <div className="card mc-list">
        {rows.map(c => <Link key={c.id} to={`/user/cases/${c.id}`} className="mc-row">
          <span className={`mc-ic ${c.cat === 'Family Law' ? 'fam' : ''}`}><FolderOpen size={18} /></span>
          <span className="mc-main">
            <b>{c.title}</b>
            <span className="mc-next">{NEXT[c.stageIdx]}</span>
            <small>{c.id} · {c.cat === 'Family Law' ? 'Family' : 'Property'} · {c.lawyer === '—' ? 'No lawyer yet' : c.lawyer}</small>
          </span>
          <Status s={c.status} />
          <ChevronRight size={18} className="mc-go" aria-hidden="true" />
        </Link>)}
      </div>}
      <Modal open={open} onClose={() => setOpen(false)} wide label="Start a new case">
        <h3>Start a new case</h3><p className="muted sub" style={{ marginBottom: 14 }}>Describe the problem. You can connect the case to a lawyer when you send a consultation request.</p>
        <Field label="Case title" error={err.title} required><input className="input" value={form.title} maxLength={160} onChange={e => { setForm({ ...form, title: e.target.value }); setErr({ ...err, title: undefined }) }} placeholder="e.g. Landlord wants me out in 7 days" /></Field>
        <Field label="Legal area" required><select className="select" value={form.area} onChange={e => setForm({ ...form, area: e.target.value })}><option value="property">Property</option><option value="family">Family</option></select></Field>
        <Field label="What happened?" error={err.facts} required hint="Only property and family matters in Pakistan are covered."><textarea className="textarea" value={form.facts} maxLength={5000} onChange={e => { setForm({ ...form, facts: e.target.value }); setErr({ ...err, facts: undefined }) }} placeholder="Tell us in your own words…" /></Field>
        <div className="m-actions"><Btn onClick={() => setOpen(false)}>Cancel</Btn><Btn variant="primary" onClick={create} disabled={busy} aria-busy={busy}>{busy ? 'Creating…' : 'Create case'}</Btn></div>
      </Modal>
    </>
  )
}

export function MyCaseDetail() {
  const { id } = useParams()
  const [c, setCase] = useState(null); const [loadErr, setLoadErr] = useState('')
  const [stop, setStop] = useState(false); const [item, setItem] = useState('')
  const toast = useToast()
  const { list, revoke, grant } = useConsults()
  useEffect(() => { setCase(null); setLoadErr(''); api.get(`/cases/${id}`).then(r => setCase(caseFromApi(r))).catch(e => setLoadErr(e.message)) }, [id])
  if (!c) return loadErr ? <div className="card"><Empty kind="folder" title="Case not found" text={loadErr} action={<Link to="/user/cases" className="btn primary">All my cases</Link>} /></div> : <PageSkeleton />
  const hasLawyer = !!c.lawyerId
  const lawyer = c.lawyer !== '—' ? c.lawyer : 'your lawyer'
  const consult = list.find(x => x.id === c.conversationId) || list.find(x => x.caseId === c.id && x.status === 'Accepted')
  const shown = c.history.map(h => [statusLabel(h.status) + (h.note ? ` · ${h.note}` : ''), ago(h.at)])
  const docs = (consult?.thread || []).filter(m => m.file).map(m => ({ name: m.file, by: m.w === 'U' ? 'You' : lawyer, docId: m.docId }))
  const thread = (consult?.thread || []).slice(-4)
  const checklist = c.checklist, pct = checklist.length ? Math.round(checklist.filter(x => x.isAvailable).length / checklist.length * 100) : 0
  const saveList = async items => { try { const r = await api.put(`/cases/${c.id}/checklist`, { items }); setCase(x => ({ ...x, checklist: r.checklist })); return true } catch (e) { toast(e.message, 'error') } }
  const addItem = async e => { e.preventDefault(); if (item.trim().length > 1 && await saveList([...checklist, { item: item.trim(), isAvailable: false }])) setItem('') }
  const download = async d => { try { await saveDocument(d.docId, d.name) } catch (e) { toast(e.message, 'error') } }
  return (
    <>
      <Link to="/user/cases" className="muted" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontWeight: 600, fontSize: 13, marginBottom: 14 }}><ArrowLeft size={14} />All my cases</Link>
      <div className="ph" style={{ marginBottom: 16 }}><div className="grow"><div className="eyebrow">{c.id} · {c.cat}</div><h1>{c.title}</h1><p className="muted" style={{ fontSize: 13 }}>Submitted {c.date} · last updated {c.updated}</p></div><Status s={c.status} /></div>
      <div className="card" style={{ marginBottom: 18 }}><StageBar idx={c.stageIdx} /></div>
      <div className="grid g-8-4">
        <div style={{ display: 'grid', gap: 18 }}>
          <div className="card"><h3 style={{ marginBottom: 8 }}>Case description</h3><p className="sub" style={{ lineHeight: 1.75, marginBottom: 12 }}>{c.facts || 'No description yet.'}</p>
            <dl className="kv"><dt>Legal area</dt><dd>{c.cat}</dd>{c.topic && <><dt>Topic</dt><dd>{c.topic}</dd></>}<dt>Case number</dt><dd>{c.id}</dd></dl></div>
          <div className="card"><h3 style={{ marginBottom: 14 }}>Case timeline &amp; status updates</h3>
            <div className="tl-list"><motion.div className="tl-prog" initial={{ height: 0 }} animate={{ height: 'calc(100% - 30px)' }} transition={{ duration: 1.2 }} />
              {shown.map(([a, d], i) => <motion.div key={i} className={`tl-item done ${i === shown.length - 1 ? 'now' : ''}`} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .1 * i }}><div className="pt">{i < shown.length - 1 && <Check size={10} />}</div><b>{a}</b><span>{d}</span></motion.div>)}</div></div>
          <div className="card"><div className="card-head"><h3>Documents</h3><span className="muted" style={{ fontSize: 12 }}>Share files in the private chat with your lawyer</span></div>
            {docs.length === 0 && <p className="muted" style={{ fontSize: 13 }}>No documents on this case yet.</p>}
            {docs.map((d, i) => <div className="doc-row" key={d.name + i}><span className="ico"><FileText size={16} /></span><div className="grow"><b>{d.name}</b><span>Shared privately in chat · by {d.by}</span></div><Lock size={13} color="var(--text-2)" aria-label="Private" /><Btn size="sm" icon={Download} onClick={() => download(d)} aria-label={`Download ${d.name}`}>Download</Btn></div>)}</div>
          {consult && <div className="card"><div className="card-head"><h3>Communication with your lawyer</h3><Link to={`/user/messages?c=${consult.id}`} className="btn primary sm"><Send size={14} />Open chat</Link></div>
            <p className="muted" style={{ fontSize: 12.5, marginBottom: 10 }}>Latest messages from your private chat with {lawyer}. Documents shared there are visible only to this lawyer.</p>
            <div className="comm">{thread.map((m, i) => <div key={i} className={`bubble ${m.w === 'U' ? 'me' : ''}`}>{m.file && <span className="bubble-file"><FileText size={13} />{m.file}</span>}{m.t}</div>)}</div></div>}
        </div>
        <div style={{ display: 'grid', gap: 18, alignSelf: 'start' }}>
          {!hasLawyer && <div className="card"><h3 style={{ marginBottom: 8 }}>No lawyer yet</h3><p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>Your case is {c.status.toLowerCase()}. Choose a verified lawyer and connect this case when you send the request.</p><Link to="/user/lawyers" className="btn primary block">Find a lawyer</Link></div>}
          {hasLawyer && <div className="card"><h3 style={{ marginBottom: 12 }}>Assigned lawyer</h3><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Avatar name={lawyer} size={52} /><div><b>{lawyer}</b><div className="muted" style={{ fontSize: 12.5 }}>{c.cat} · Verified</div></div></div>
            <Link to={`/user/lawyers/${c.lawyerId}`} className="btn block sm" style={{ marginTop: 12 }}>View profile</Link>
            <div className="divider" />{consult && (!consult.consentRevoked ? <><div className="callout gold" style={{ fontSize: 12.5 }}><Check size={15} color="var(--success)" />Sharing: {consult.shared.join(', ') || 'this case and the chat'}</div><Btn variant="danger" className="block" icon={ShieldOff} style={{ marginTop: 10 }} onClick={() => setStop(true)}>Stop sharing</Btn></> : <div className="callout warn" style={{ fontSize: 12.5 }}>Sharing is off. The lawyer can no longer see this case.<Btn size="sm" onClick={() => grant(consult.id).catch(() => {})}>Share again</Btn></div>)}</div>}
          <div className="card"><h3 style={{ marginBottom: 6 }}>Evidence checklist</h3><div className="bar-track" style={{ margin: '8px 0 10px' }}><motion.div className="bar-fill" initial={{ width: 0 }} animate={{ width: `${pct}%` }} /></div>{checklist.length === 0 && <p className="muted" style={{ fontSize: 13 }}>List the papers you need, then tick the ones you have.</p>}
            {checklist.map((x, i) => <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}><button type="button" role="checkbox" aria-checked={x.isAvailable} style={{ display: 'flex', gap: 8, padding: '6px 0', fontWeight: 600, fontSize: 13, flex: 1, textAlign: 'left', alignItems: 'center' }} onClick={() => saveList(checklist.map((y, j) => j === i ? { ...y, isAvailable: !y.isAvailable } : y))}>{x.isAvailable ? <Check size={15} color="var(--success)" /> : <Circle size={15} color="var(--text-2)" />}{x.item}</button><button type="button" className="ra" aria-label={`Remove ${x.item}`} onClick={() => saveList(checklist.filter((_, j) => j !== i))}><X size={14} /></button></div>)}
            <form onSubmit={addItem} style={{ display: 'flex', gap: 8, marginTop: 10 }}><input className="input" value={item} maxLength={160} onChange={e => setItem(e.target.value)} placeholder="e.g. Rent receipts" aria-label="Add a document to the checklist" /><Btn size="sm" type="submit" disabled={item.trim().length < 2}>Add</Btn></form></div>
        </div>
      </div>
      <Confirm open={stop} onClose={() => setStop(false)} danger title="Stop sharing this case?" body={`${lawyer} will immediately lose access. Past messages remain in your history.`} confirmLabel="Stop sharing" onConfirm={() => revoke(consult.id).catch(() => {})} />
    </>
  )
}

// case progress stepper (step number + label, so status is not shown by colour alone)
export function StageBar({ idx }) {
  return (
    <ol className="stepper" aria-label={`Case stage ${idx + 1} of ${CASE_STAGES.length}: ${CASE_STAGES[idx]}`}>
      {CASE_STAGES.map((s, i) => (<li key={s} style={{ display: 'contents' }}>
        <div className={`step ${i < idx ? 'done' : i === idx ? 'now' : ''}`} aria-current={i === idx ? 'step' : undefined}><span className="n">{i < idx ? '✓' : i + 1}</span>{s}</div>
        {i < CASE_STAGES.length - 1 && <div className="step-line"><i style={{ transform: `scaleX(${i < idx ? 1 : 0})`, transition: `transform .5s ${i * .12}s` }} /></div>}</li>))}
    </ol>
  )
}
