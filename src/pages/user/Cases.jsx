import { useState, useEffect, useCallback } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, FileText, Plus, Send, Check, Circle, ShieldOff, Search, Download, Lock, FolderOpen, ChevronRight } from 'lucide-react'
import { PageHeader, Btn, Status, Avatar, Tabs, Badge, Confirm, Modal, Field, useToast, Empty, PageSkeleton } from '../../components/ui'
import { useConsults } from '../../components/consults'
import { useApiMode } from '../../components/session'
import { api, ago, day, statusLabel } from '../../lib/api'
import { CASES, CASE_STAGES, LAWYERS } from '../../data/mock'

const MY = CASES.slice(0, 6)
const STAGE_KEY = ['submitted', 'under_review', 'lawyer_assigned', 'in_progress', 'resolved', 'closed']
// API case -> the shape these pages already use
export const caseFromApi = c => {
  const stageIdx = Math.max(0, STAGE_KEY.indexOf(c.status))
  return { id: c.caseNumber, title: c.title, cat: c.legalArea === 'family' ? 'Family Law' : 'Property Disputes', status: CASE_STAGES[stageIdx], stageIdx,
    lawyer: c.lawyerName || '—', lawyerId: c.lawyerId, user: c.ownerName, date: day(c.createdAt), updated: ago(c.updatedAt), facts: c.facts, topic: c.topic,
    history: c.statusHistory || [], checklist: c.checklist, conversationId: c.conversationId, live: true }
}
// citizen's own cases: MongoDB with the API, sample cases in demo mode
export function useCases() {
  const apiMode = useApiMode()
  const [state, setState] = useState({ list: apiMode ? [] : MY, loading: apiMode, error: '' })
  const reload = useCallback(() => apiMode && api.get('/cases?limit=100').then(r => setState({ list: r.items.map(caseFromApi), loading: false, error: '' }))
    .catch(e => setState(s => ({ ...s, loading: false, error: e.message }))), [apiMode])
  useEffect(() => { reload() }, [reload])
  return { ...state, reload, apiMode }
}
const DESC = {
  'Property Disputes': 'I rent the premises under a written agreement and pay rent every month. The other side has asked me to leave at short notice without any written notice. I want to know the lawful process and what I should keep as proof.',
  'Family Law': 'This is a family matter about rights under the nikah nama and maintenance for the children. I want to understand the procedure in the Family Court and what documents I need.',
}

// Plain-language "what happens next" for each stage, so the list answers one question: where is my case?
const NEXT = ['We are checking your details', 'Waiting for a lawyer to be assigned', 'Your lawyer is reviewing the case', 'Your lawyer is working on it', 'Your case is resolved', 'This case is closed']

export function MyCases() {
  const [open, setOpen] = useState(false); const [tab, setTab] = useState('All'); const [q, setQ] = useState('')
  const [form, setForm] = useState({ title: '', facts: '', area: 'property' }); const [err, setErr] = useState({}); const [busy, setBusy] = useState(false)
  const nav = useNavigate(); const toast = useToast()
  const { list: MINE, loading, error, apiMode } = useCases()
  const f = { All: () => true, Active: c => c.stageIdx < 4, Resolved: c => c.stageIdx >= 4 }
  const rows = MINE.filter(f[tab]).filter(c => (c.id + ' ' + c.title).toLowerCase().includes(q.toLowerCase()))
  const create = async () => {
    const e = {}
    if (form.title.trim().length < 5) e.title = 'Give the case a short title (at least 5 characters).'
    if (form.facts.trim().length < 15) e.facts = 'Describe what happened in at least 15 characters.'
    setErr(e); if (Object.keys(e).length) return
    if (apiMode) {
      setBusy(true)
      try {
        const c = await api.post('/cases', { title: form.title.trim(), facts: form.facts.trim(), legalArea: form.area })
        setOpen(false); setForm({ title: '', facts: '', area: 'property' }); toast(`Case ${c.caseNumber} created. You can track it here.`); nav(`/user/cases/${c.caseNumber}`)
      } catch (ex) { setErr({ title: ex.fields?.title, facts: ex.fields?.facts || (!ex.fields?.title ? ex.message : undefined) }) } finally { setBusy(false) }
      return
    }
    setOpen(false); setForm({ title: '', facts: '', area: 'property' }); toast('Case created. The AI assistant will ask only what is missing.'); nav('/user/advisor')
  }
  return (
    <>
      <PageHeader eyebrow="My cases" title="My Cases" desc="See where each of your cases stands. Open a case for its full details.">
        <Btn variant="primary" icon={Plus} onClick={() => setOpen(true)}>New case</Btn>
      </PageHeader>
      <div className="mc-bar">
        <Tabs id="uc" value={tab} onChange={setTab} tabs={['All', 'Active', 'Resolved'].map(k => ({ key: k, label: k, count: MINE.filter(f[k]).length }))} />
        <div className="input-ic mc-search"><Search size={16} /><input className="input" placeholder="Search your cases" value={q} onChange={e => setQ(e.target.value)} aria-label="Search cases" /></div>
      </div>
      {error && <div className="callout danger" role="alert" style={{ marginBottom: 14 }}>{error}</div>}
      {loading ? <PageSkeleton /> : rows.length === 0 ? <div className="card"><Empty kind="folder" title="No cases found" text={q ? `Nothing matches “${q}”.` : 'You have no cases here yet.'} action={q ? <Btn onClick={() => setQ('')}>Clear search</Btn> : <Btn variant="primary" icon={Plus} onClick={() => setOpen(true)}>New case</Btn>} /></div> :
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
        <h3>Start a new case</h3><p className="muted sub" style={{ marginBottom: 14 }}>Describe the problem. The assistant detects the legal area and asks only what is missing.</p>
        <Field label="Case title" error={err.title} required><input className="input" value={form.title} onChange={e => { setForm({ ...form, title: e.target.value }); setErr({ ...err, title: undefined }) }} placeholder="e.g. Landlord wants me out in 7 days" /></Field>
        {apiMode && <Field label="Legal area" required><select className="select" value={form.area} onChange={e => setForm({ ...form, area: e.target.value })}><option value="property">Property</option><option value="family">Family</option></select></Field>}
        <Field label="What happened?" error={err.facts} required hint="Only property and family matters in Pakistan are covered."><textarea className="textarea" value={form.facts} onChange={e => { setForm({ ...form, facts: e.target.value }); setErr({ ...err, facts: undefined }) }} placeholder="Tell us in your own words…" /></Field>
        <div className="m-actions"><Btn onClick={() => setOpen(false)}>Cancel</Btn><Btn variant="primary" onClick={create} disabled={busy} aria-busy={busy}>{busy ? 'Creating…' : 'Create & continue'}</Btn></div>
      </Modal>
    </>
  )
}

export function MyCaseDetail() {
  const apiMode = useApiMode()
  const { id } = useParams()
  const [live, setLive] = useState(null); const [loadErr, setLoadErr] = useState('')
  useEffect(() => { if (apiMode) api.get(`/cases/${id}`).then(r => setLive(caseFromApi(r))).catch(e => setLoadErr(e.message)) }, [apiMode, id])
  const [sharing, setSharing] = useState(true); const [stop, setStop] = useState(false)
  const toast = useToast()
  const { list, revoke } = useConsults()
  if (apiMode && !live) return loadErr ? <div className="card"><Empty kind="folder" title="Case not found" text={loadErr} action={<Link to="/user/cases" className="btn primary">All my cases</Link>} /></div> : <PageSkeleton />
  const c = live || CASES.find(x => x.id === id) || CASES[0]
  const lawyer = c.lawyer !== '—' ? c.lawyer : (live ? 'your lawyer' : 'Adv. Daniyal Qureshi')
  const consult = list.find(x => x.caseId === c.id && x.status === 'Accepted')
  const events = live ? live.history.map(h => [statusLabel(h.status) + (h.note ? ` · ${h.note}` : ''), ago(h.at), 0])
    : [['Case created', c.date, 0], ['Facts clarified with AI', c.date, 1], ['AI guidance with resources and lawyer recommendations', c.date, 1], ['Consultation requested from AI chat', c.date, 2], ['Lawyer accepted the request', c.date, 2], ['Rent agreement shared privately in chat', c.date, 3], ['Notice drafted, awaiting your approval', c.updated + ' ago', 3]]
  const shown = events.filter(e => e[2] <= c.stageIdx)
  const hasLawyer = c.stageIdx >= 2
  const chatDocs = consult ? consult.thread.filter(m => m.file).map(m => ({ name: m.file, where: 'Shared privately in chat', by: m.w === 'U' ? 'You' : lawyer, docId: m.docId })) : []
  const docs = live ? chatDocs : [{ name: c.cat === 'Family Law' ? 'Nikah_Nama_Scan.pdf' : 'Rent_Agreement_2024.pdf', where: 'Checked in AI chat · 3 applicable sections', by: 'You' }, ...(hasLawyer && !chatDocs.length ? [{ name: 'Rent_Receipts_Q3.pdf', where: 'Shared privately in chat', by: 'You' }] : []), ...chatDocs]
  const thread = consult ? consult.thread.slice(-4) : hasLawyer && !live ? [{ w: 'L', t: 'I have read your summary and the sections the assistant found.' }, { w: 'U', t: 'Thank you. What should I do first?' }] : []
  const checklist = live ? (live.checklist || []).map(x => [x.item, x.isAvailable ? 1 : 0]) : [['Rent agreement', 1], ['Rent receipts', 1], ['Written notice', 1], ['Messages with landlord', 0], ['Utility bills', 0]]
  const pct = checklist.length ? Math.round(checklist.filter(x => x[1]).length / checklist.length * 100) : 0
  const download = async d => {
    if (live && d.docId) { try { const blob = await api.blob(`/documents/${d.docId}/download`); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = d.name; a.click() } catch (e) { toast(e.message, 'error') } return } const blob = new Blob([`${d.name}\n\nSample file from the prototype. Real files will be served from secure storage when the back end is built.`], { type: 'text/plain' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = d.name.replace(/\.[a-z]+$/i, '') + '_sample.txt'; a.click(); URL.revokeObjectURL(a.href); toast(`Downloaded a sample copy of ${d.name}`) }
  return (
    <>
      <Link to="/user/cases" className="muted" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontWeight: 600, fontSize: 13, marginBottom: 14 }}><ArrowLeft size={14} />All my cases</Link>
      <div className="ph" style={{ marginBottom: 16 }}><div className="grow"><div className="eyebrow">{c.id} · {c.cat}</div><h1>{c.title}</h1><p className="muted" style={{ fontSize: 13 }}>Submitted {c.date} · last updated {c.updated}</p></div><Status s={c.status} /></div>
      <div className="card" style={{ marginBottom: 18 }}><StageBar idx={c.stageIdx} /></div>
      <div className="grid g-8-4">
        <div style={{ display: 'grid', gap: 18 }}>
          <div className="card"><h3 style={{ marginBottom: 8 }}>Case description</h3><p className="sub" style={{ lineHeight: 1.75, marginBottom: 12 }}>{live ? (c.facts || 'No description yet.') : DESC[c.cat]}</p>
            <dl className="kv"><dt>Legal area</dt><dd>{c.cat === 'Family Law' ? 'Family · Maintenance & dower' : 'Property · Tenancy & eviction'}</dd><dt>Facts confirmed</dt><dd>{live ? (c.topic || 'Described above') : c.cat === 'Family Law' ? 'Nikah nama available, separation date' : 'Written agreement, verbal notice, rent paid'}</dd><dt>AI guidance</dt><dd><Link to="/user/advisor" style={{ color: 'var(--navy)', fontWeight: 600 }}>3 verified sections cited</Link></dd></dl></div>
          <div className="card"><h3 style={{ marginBottom: 14 }}>Case timeline &amp; status updates</h3>
            <div className="tl-list"><motion.div className="tl-prog" initial={{ height: 0 }} animate={{ height: `calc(${(shown.length - 1) / events.length * 100}% )` }} transition={{ duration: 1.2 }} />
              {shown.map(([a, d], i) => <motion.div key={a} className={`tl-item done ${i === shown.length - 1 ? 'now' : ''}`} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .1 * i }}><div className="pt">{i < shown.length - 1 && <Check size={10} />}</div><b>{a}</b><span>{d}</span></motion.div>)}</div></div>
          <div className="card"><div className="card-head"><h3>Documents</h3><span className="muted" style={{ fontSize: 12 }}>Attach new files in the AI chat or the private lawyer chat</span></div>
            {docs.length === 0 && <p className="muted" style={{ fontSize: 13 }}>No documents on this case yet.</p>}
            {docs.map((d, i) => <div className="doc-row" key={d.name + i}><span className="ico"><FileText size={16} /></span><div className="grow"><b>{d.name}</b><span>{d.where} · by {d.by}</span></div>{d.where.startsWith('Shared') && <Lock size={13} color="var(--text-2)" aria-label="Private" />}<Btn size="sm" icon={Download} onClick={() => download(d)} aria-label={`Download ${d.name}`}>Download</Btn></div>)}</div>
          {hasLawyer && <div className="card"><div className="card-head"><h3>Communication with your lawyer</h3><Link to={`/user/messages?c=${consult?.id || 'CON-301'}`} className="btn primary sm"><Send size={14} />Open chat</Link></div>
            <p className="muted" style={{ fontSize: 12.5, marginBottom: 10 }}>Latest messages from your private chat with {lawyer}. Documents shared there are visible only to this lawyer.</p>
            <div className="comm">{thread.map((m, i) => <div key={i} className={`bubble ${m.w === 'U' ? 'me' : ''}`}>{m.file && <span className="bubble-file"><FileText size={13} />{m.file}</span>}{m.t}</div>)}</div></div>}
        </div>
        <div style={{ display: 'grid', gap: 18, alignSelf: 'start' }}>
          {!hasLawyer && <div className="card"><h3 style={{ marginBottom: 8 }}>No lawyer yet</h3><p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>Your case is {c.status.toLowerCase()}. Ask the AI assistant to recommend a verified lawyer, or choose one yourself.</p><Link to="/user/advisor" className="btn primary block">Get recommendations</Link><Link to="/user/lawyers" className="btn block" style={{ marginTop: 8 }}>Find a lawyer</Link></div>}
          {hasLawyer && <div className="card"><h3 style={{ marginBottom: 12 }}>Assigned lawyer</h3><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Avatar name={lawyer} size={52} /><div><b>{lawyer}</b><div className="muted" style={{ fontSize: 12.5 }}>{c.cat} · Verified</div></div></div>
            <Link to={`/user/lawyers/${live ? (consult?.lawyer?.id || c.lawyerId) : LAWYERS.find(l => l.name === lawyer)?.id || 'LAW-202'}`} className="btn block sm" style={{ marginTop: 12 }}>View profile</Link>
            <div className="divider" />{sharing ? <><div className="callout gold" style={{ fontSize: 12.5 }}><Check size={15} color="var(--success)" />Sharing: case summary, AI guidance</div><Btn variant="danger" className="block" icon={ShieldOff} style={{ marginTop: 10 }} onClick={() => setStop(true)}>Stop sharing</Btn></> : <div className="callout warn" style={{ fontSize: 12.5 }}>Sharing is off. The lawyer can no longer see this case.<Btn size="sm" onClick={() => { setSharing(true); toast('Sharing turned back on') }}>Share again</Btn></div>}</div>}
          <div className="card"><h3 style={{ marginBottom: 6 }}>Evidence checklist</h3><div className="bar-track" style={{ margin: '8px 0 10px' }}><motion.div className="bar-fill" initial={{ width: 0 }} animate={{ width: `${live ? pct : 60}%` }} /></div>{checklist.length === 0 && <p className="muted" style={{ fontSize: 13 }}>No checklist items yet.</p>}{checklist.map(([n, ok]) => <div key={n} style={{ display: 'flex', gap: 8, padding: '4px 0', fontWeight: 600, fontSize: 13 }}>{ok ? <Check size={15} color="var(--success)" /> : <Circle size={15} color="var(--text-2)" />}{n}</div>)}</div>
        </div>
      </div>
      <Confirm open={stop} onClose={() => setStop(false)} danger title="Stop sharing this case?" body={`${lawyer} will immediately lose access. Past messages remain in your history.`} confirmLabel="Stop sharing" onConfirm={async () => { if (live && consult) { try { await revoke(consult.id) } catch { return } } setSharing(false); toast('Sharing stopped') }} />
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
