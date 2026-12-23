import { useState, useEffect } from 'react'
import { useConsults } from '../../components/consults'
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { BadgeCheck, MapPin, Star, Languages, Scale, Lock, Share2, Video, Building2, Check, MessageSquare } from 'lucide-react'
import { Btn, Avatar, Badge, Modal, Field, useToast, Empty, Pattern, Switch } from '../../components/ui'
import { PageSkeleton } from '../../components/ui'
import { useLawyers, useLawyer } from '../../components/directory'
import { useCases } from './Cases'

const coverBg = i => ['linear-gradient(120deg,#075F41,var(--c1))', 'linear-gradient(120deg,#075F41,#2F6F4F)', 'linear-gradient(120deg,#0F3D24,#2A6F55)'][i % 3]

// Shows "Request", or the state of an existing request so the citizen cannot send duplicates
export function ReqBtn({ l, onReq, block, big, size, label }) {
  const { active } = useConsults(); const nav = useNavigate(); const c = active(l.id)
  const cls = block ? 'block' : undefined
  if (c?.status === 'Accepted') return <Btn className={cls} size={big ? 'lg' : size} variant="primary" icon={MessageSquare} onClick={() => nav('/user/messages?c=' + c.id)}>Open chat</Btn>
  if (!c && l.accepting === false) return <Btn className={cls} size={big ? 'lg' : size} disabled title="This lawyer has paused new requests">Not taking requests</Btn>
  if (c?.status === 'Pending') return <Btn className={cls} size={big ? 'lg' : size} disabled title="Waiting for the lawyer to accept">Request pending</Btn>
  return <Btn className={cls} size={big ? 'lg' : size} variant={big ? 'gold' : 'primary'} onClick={onReq}>{label || (big ? 'Request consultation' : size ? 'Connect' : 'Request')}</Btn>
}

export const AREA_LABEL = { 'Family Law': 'Family Lawyer', 'Property Disputes': 'Property & Civil Law' }
const CITY_PILLS = ['All', 'Islamabad', 'Lahore', 'Karachi']

// Find Verified Lawyer (reference picture): city pills and one card per verified lawyer
export function Marketplace() {
  const [city, setCity] = useState('All')
  const [req, setReq] = useState(null)
  const { list, loading, error } = useLawyers()
  const rows = list.filter(l => l.status === 'Verified').filter(l => city === 'All' || l.city === city).sort((a, b) => b.rating - a.rating)
  return (
    <>
      <div className="fl-head">
        <div><h1>Find Verified Lawyer</h1><p>Every lawyer here was approved by an administrator.</p></div>
        <div className="fl-pills" role="group" aria-label="Filter by city">
          {CITY_PILLS.map(c => <button key={c} type="button" className={`pill-btn ${city === c ? 'on' : ''}`} aria-pressed={city === c} onClick={() => setCity(c)}>{c}</button>)}
        </div>
      </div>
      {error ? <div className="callout danger" role="alert">{error}</div> : loading ? <PageSkeleton /> : rows.length === 0 ? <div className="card"><Empty kind="people" title={city === 'All' ? 'No verified lawyers yet' : `No verified lawyer in ${city} yet`} text={city === 'All' ? 'Lawyers appear here after an administrator approves them.' : 'Choose another city.'} action={city !== 'All' && <Btn onClick={() => setCity('All')}>Show all cities</Btn>} /></div> :
        <div className="fl-grid">
          <AnimatePresence>{rows.map((l, i) => (
            <motion.article key={l.id} layout className="lw-card fl-card" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: i * .04 }}>
              <div className="fl-top">
                <span className="fl-av"><Avatar name={l.name} size={64} /></span>
                <div>
                  <h2><Link to={`/user/lawyers/${l.id}`}>{l.name}</Link><Check size={18} strokeWidth={3} className="ok" aria-label="Verified" /></h2>
                  <div className="fl-area">{AREA_LABEL[l.spec] || l.spec}</div>
                  <div className="fl-rate"><Star size={13} fill="#5E6E67" color="#5E6E67" aria-hidden="true" /> {l.reviews ? l.rating : 'New'} ({l.reviews} reviews)</div>
                </div>
              </div>
              <div className="fl-facts">
                <div><Scale size={15} className="i1" aria-hidden="true" />Experience: <b>{l.exp} Years</b></div>
                <div><MapPin size={15} className="i2" aria-hidden="true" />Location: <b>{l.city}, Pakistan</b></div>
              </div>
              <div className="fl-fee">Consultation Fee: <b>Rs. {l.consult.toLocaleString('en-PK')}</b></div>
              <ReqBtn l={l} onReq={() => setReq(l)} block label="Book Consultation" />
            </motion.article>))}</AnimatePresence></div>}
      <ConsultFlow lawyer={req} onClose={() => setReq(null)} />
    </>
  )
}

// One request flow used from Find a Lawyer, the lawyer profile and the AI chat recommendation.
// Step 1: describe the problem. Step 2: choose what to share (consent). Documents are NOT sent here:
// they can be shared privately in the chat after the lawyer accepts.
export function ConsultFlow({ lawyer, onClose, problem: pre = '', source = 'Find a Lawyer' }) {
  const [step, setStep] = useState(1); const [mode, setMode] = useState('Online'); const [time, setTime] = useState('Morning')
  const [problem, setProblem] = useState(''); const [err, setErr] = useState('')
  const fromAI = source === 'AI chat'
  const [share, setShare] = useState({ summary: true, guidance: true, contact: false })
  const [caseId, setCaseId] = useState('')
  const toast = useToast(); const { request } = useConsults(); const nav = useNavigate()
  useEffect(() => { if (lawyer) { setProblem(pre); setErr(''); setShare({ summary: true, guidance: fromAI, contact: false }) } }, [lawyer])
  const close = () => { onClose(); setTimeout(() => setStep(1), 300) }
  const items = [['summary', 'Problem description and case summary', 'What you wrote and the facts you confirmed'], ...(fromAI ? [['guidance', 'AI guidance and the sections it found', 'The resources from your AI conversation']] : []), ['contact', 'My contact details', 'Phone and email']]
  const next = () => { if (problem.trim().length < 15) { setErr('Describe your problem in at least 15 characters so the lawyer understands it.'); return } setStep(2) }
  const [busy, setBusy] = useState(false)
  const send = async () => {
    setBusy(true)
    try { await request({ lawyer, problem: problem.trim(), caseId: caseId || null, source, mode, time, shared: items.filter(([k]) => share[k]).map(([, a]) => a) }) }
    catch { setBusy(false); return }       // the error was already shown
    setBusy(false)
    toast(`Request sent to ${lawyer.name}. You will be notified when it is accepted.`, 'success', { action: { label: 'View', run: () => nav('/user/messages') } }); close()
  }
  return (
    <Modal open={!!lawyer} onClose={close} wide label="Request a consultation">
      {lawyer && <>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 14 }}><Avatar name={lawyer.name} size={44} /><div><div className="eyebrow">Step {step} of 2 · {fromAI ? 'Recommended by the AI assistant' : 'From Find a Lawyer'}</div><h3 style={{ margin: 0 }}>{step === 1 ? `Connect with ${lawyer.name}` : 'Choose what to share'}</h3></div></div>
        {step === 1 ? <>
          <Field label="Describe your problem" required error={err} hint={fromAI ? 'Filled in from your AI conversation. You can edit it.' : 'Tell the lawyer what happened and what help you need.'}><textarea className="textarea" rows={4} value={problem} maxLength={1500} onChange={e => { setProblem(e.target.value); setErr('') }} placeholder="For example: my landlord told me to leave my shop within a week…" /></Field>
          <CasePick value={caseId} onChange={setCaseId} />
          <Field label="Preferred mode"><div style={{ display: 'flex', gap: 8 }} role="group" aria-label="Preferred mode">{[['Online', Video], ['In person', Building2]].map(([m, I]) => <button key={m} type="button" aria-pressed={mode === m} className={`role ${mode === m ? 'on' : ''}`} style={{ flexDirection: 'row', justifyContent: 'center', flex: 1, padding: 12 }} onClick={() => setMode(m)}><I size={16} />{m}</button>)}</div></Field>
          <Field label="Preferred time"><select className="select" value={time} onChange={e => setTime(e.target.value)}><option>Morning</option><option>Afternoon</option><option>Evening</option></select></Field>
          <div className="callout gold" style={{ fontSize: 12.5 }}><Lock size={15} color="var(--gold)" /><span>Documents are not sent with the request. After the lawyer accepts, you can share them privately in your chat.</span></div>
          <div className="m-actions"><Btn onClick={close}>Cancel</Btn><Btn variant="primary" onClick={next}>Continue</Btn></div></> : <>
          <div className="callout gold" style={{ marginBottom: 14 }}><Lock size={16} color="var(--gold)" /><span>Nothing is shared until you agree. The lawyer sees only what you switch on, and you can stop sharing at any time.</span></div>
          {items.map(([k, a, b]) => <div key={k} className="list-row"><div className="grow"><b>{a}</b><span className="s">{b}</span></div><Switch on={share[k]} onChange={v => setShare({ ...share, [k]: v })} label={a} /></div>)}
          <div className="m-actions"><Btn onClick={() => setStep(1)}>Back</Btn><Btn variant="gold" icon={Share2} onClick={send} disabled={busy} aria-busy={busy}>{busy ? 'Sending…' : 'Agree & send request'}</Btn></div></>}
      </>}
    </Modal>
  )
}

// optional: the lawyer is assigned to this case when they accept
function CasePick({ value, onChange }) {
  const { list } = useCases(); const open = list.filter(c => !c.lawyerId && c.stageIdx < 2)
  if (!open.length) return null
  return <Field label="Connect a case (optional)" hint="The lawyer is assigned to it when they accept."><select className="select" value={value} onChange={e => onChange(e.target.value)}><option value="">No case</option>{open.map(c => <option key={c.id} value={c.id}>{c.id} · {c.title}</option>)}</select></Field>
}

export function PublicProfile() {
  const { id } = useParams()
  const { lawyer: l, loading, error } = useLawyer(id)
  const [req, setReq] = useState(null)
  const st = useLocation().state || {}
  if (loading) return <PageSkeleton />
  if (!l) return <div className="card"><Empty kind="people" title="Lawyer not found" text={error || 'This profile is not available.'} action={<Link to="/user/lawyers" className="btn primary">Find a Lawyer</Link>} /></div>
  const reviews = (l.reviewList || []).map((r, i) => [`Client ${i + 1}`, r.rating, r.comment || 'No comment'])
  return (
    <>
            <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 20 }}>
        <div className="cover" style={{ background: coverBg(2), borderRadius: 0 }}><Pattern opacity={.16} id="pcov" /></div>
        <div style={{ padding: '0 30px 28px', display: 'flex', gap: 22, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ border: '5px solid var(--surface)', borderRadius: 4, marginTop: -52, position: 'relative', zIndex: 2 }}><Avatar name={l.name} size={112} /></div>
          <div style={{ flex: 1, minWidth: 240, paddingTop: 16 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><h1 className="serif" style={{ fontSize: 34, fontWeight: 600 }}>{l.name}</h1><Badge tone="success" icon={BadgeCheck}>Verified lawyer</Badge></div>
            <div className="muted" style={{ fontWeight: 600 }}>{l.spec} · {l.city}</div>
            <div style={{ display: 'flex', gap: 16, marginTop: 8, fontSize: 13, fontWeight: 700 }}><span style={{ display: 'flex', gap: 5, alignItems: 'center' }}><Star size={15} fill="var(--gold)" color="var(--gold)" />{l.reviews ? l.rating : 'New'} ({l.reviews} reviews)</span><span>{l.exp} years</span><span>{l.fee}</span></div>
          </div>
          <ReqBtn l={l} onReq={() => setReq(l)} big />
        </div>
      </div>
      <div className="grid g-8-4">
        <div style={{ display: 'grid', gap: 18 }}>
          <div className="card"><h2 className="sec">About</h2><p className="sub" style={{ lineHeight: 1.8, fontSize: 15 }}>{l.bio || 'This lawyer has not written an introduction yet.'}</p></div>
          <div className="card"><h2 className="sec" style={{ marginBottom: 10 }}>Reviews</h2>{reviews.length === 0 && <p className="muted" style={{ fontSize: 13 }}>No reviews yet.</p>}{reviews.map(([n, r, t]) => <div className="list-row" key={n}><Avatar name={n} size={34} /><div className="grow"><b>{n}</b><span className="s">{t}</span></div><span style={{ display: 'flex', gap: 2 }}>{Array.from({ length: r }, (_, i) => <Star key={i} size={13} fill="var(--gold)" color="var(--gold)" />)}</span></div>)}</div>
        </div>
        <div style={{ display: 'grid', gap: 18, alignSelf: 'start' }}>
          <div className="card"><h3 style={{ marginBottom: 12 }}>Practice areas</h3><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{l.areas.map(a => a === 'family' ? 'Family law' : 'Property law').map(x => <span className="chip" key={x}>{x}</span>)}</div></div>
          <div className="card"><h3 style={{ marginBottom: 12 }}>Bar Council</h3><dl className="kv" style={{ gridTemplateColumns: '90px 1fr' }}><dt>Lawyer ID</dt><dd className="num">{l.id}</dd><dt>Council</dt><dd>{l.bar}</dd><dt>Status</dt><dd><Badge tone="success" icon={BadgeCheck}>Verified</Badge></dd></dl></div>
          <div className="card"><h3 style={{ marginBottom: 12 }}>Languages & location</h3><div className="list-row"><Languages size={16} color="var(--gold)" /><b>{l.langs || 'Not given'}</b></div><div className="list-row"><MapPin size={16} color="var(--gold)" /><b>{l.office || l.city}</b></div>{l.availability?.days?.length > 0 && <p className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>Available {l.availability.days.join(', ')}, {l.availability.from} to {l.availability.to}</p>}</div>
          <div className="card" style={{ background: 'var(--ivory)' }}><h3 style={{ marginBottom: 6 }}>Contact</h3><div className="callout gold" style={{ padding: 0, background: 'none', border: 'none' }}><Lock size={16} color="var(--gold)" /><span style={{ fontSize: 12.5 }}>Phone and email are shared only after the lawyer accepts your consultation.</span></div></div>
        </div>
      </div>
      <ConsultFlow lawyer={req} onClose={() => setReq(null)} problem={st.problem || ''} source={st.problem ? 'AI chat' : 'Find a Lawyer'} />
    </>
  )
}
