import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, Bot, MessageCircle, BadgeCheck, MapPin, Star, Plus, Paperclip, SendHorizonal, Sparkles, Copy, RefreshCw, ShieldCheck, ScrollText, BookOpenCheck, AlertTriangle, Link2, Check, Circle, FileText, X, ChevronDown, Scale, Briefcase, Home, Users2, Lock, ThumbsUp, ThumbsDown, ListChecks, Loader2, History, Search, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { RobotArt } from '../../components/Art'
import { Btn, Badge, Illustration, useToast, Expand, Modal, Logo, Drawer, Confirm } from '../../components/ui'
import { useNavigate } from 'react-router-dom'
import { checkFile } from './Other'
import { ConsultFlow, ReqBtn } from './Lawyers'
import { useLawyers } from '../../components/directory'
import { useApiMode } from '../../components/session'
import { api } from '../../lib/api'

// top verified tenancy lawyers (from the server in API mode, sample list in demo mode)
const topRecs = list => list.filter(l => l.status === 'Verified' && l.spec === 'Property Disputes').sort((a, b) => b.rating - a.rating).slice(0, 3)

const FOLLOW = [
  { q: 'Is there a written rent agreement, and how long have you been in the property?', opts: ['Yes, written · 3+ years', 'Verbal agreement only', 'Not sure'], fact: 'Agreement & tenure' },
  { q: 'Did the landlord give you a notice in writing, and has rent been paid up to date?', opts: ['Verbal notice only', 'Written notice · rent paid', 'Written notice · rent overdue'], fact: 'Notice & rent status' },
]
const SUMMARY = 'Based on the facts you shared, a landlord generally cannot remove a tenant on a verbal instruction alone. Eviction normally has to follow a legal process, and the tenant may stay in possession while it runs [S1]. Where rent is paid regularly, a short verbal deadline does not by itself end your tenancy [S2]. Keeping rent receipts and any message from the landlord will matter most if the matter reaches a Rent Tribunal.'
const LAWS = [['S1', 'Rent restriction law (ICT) — Eviction of tenant', 'Sample §17', 'Grounds and procedure for eviction'], ['S2', 'Rent restriction law (ICT) — Tenant’s rights', 'Sample §13', 'Payment of rent and possession'], ['S3', 'Rent restriction law (ICT) — Notice to tenant', 'Sample §15', 'Form and period of notice']]
// Agent mode: resources the agent found, with why each one matters for this case
const RES = [
  { tag: 'S1', why: 'Says a tenant can only be evicted on legal grounds and through the Rent Tribunal, not by a verbal order.', explain: 'In simple words: your landlord cannot just tell you to leave. He has to go to the Rent Tribunal and prove a legal reason, such as unpaid rent or personal need [S1]. Until the Tribunal orders it, you can stay in your shop. Keep paying rent and keep the receipts.', points: ['A verbal "leave in a week" has no legal force on its own.', 'Only the Rent Tribunal can order eviction.', 'You will get a chance to reply before any order.'] },
  { tag: 'S2', why: 'Protects a tenant who pays rent on time and keeps possession during the case.', explain: 'This section protects you while you pay rent on time [S2]. If the landlord refuses to take the rent, you can deposit it with the Rent Controller so that you are not treated as a defaulter.', points: ['Pay rent on the due date.', 'Keep receipts or bank proof.', 'If rent is refused, deposit it officially.'] },
  { tag: 'S3', why: 'Sets how a notice must be given, so you can check whether your notice is valid.', explain: 'A notice to a tenant should be in writing and give the time the law requires [S3]. A message or a verbal warning is not the same as a proper notice. Ask the landlord for a written notice if he insists.', points: ['Ask for the notice in writing.', 'Check the date and the period given.', 'Do not sign anything you do not understand.'] },
]
// Attach a document in the AI chat: the agent lists the sections that apply and why
const DOC_SECTIONS = [
  ['Sample §15', 'Notice to tenant', 'Clause 7 of your agreement allows only 7 days’ notice; the law requires a longer written notice, so the clause may not be enforceable.', 91],
  ['Sample §13', 'Payment of rent', 'Clause 3 sets rent due by the 5th; your receipts show payment on time, which protects you from a default claim.', 86],
  ['Sample §17', 'Eviction of tenant', 'The agreement does not give the landlord a right to remove you without the Rent Tribunal; eviction still needs a legal ground.', 82],
]

function Stream({ text, onDone, onSrc, speed = 14, instant }) {
  const [n, setN] = useState(instant ? text.length : 0)
  useEffect(() => {
    if (n >= text.length) { onDone?.(); return }
    const t = setTimeout(() => setN(n + 2), speed)
    return () => clearTimeout(t)
  }, [n])
  const shown = text.slice(0, n)
  return <>{shown.split(/(\[S\d\])/).map((p, i) => /\[S\d\]/.test(p) ? <button key={i} className="src-tag" onClick={() => onSrc?.(p.slice(1, -1))} aria-label={`Open source ${p.slice(1, -1)}`}><Link2 size={10} />{p.slice(1, -1)}</button> : p)}{n < text.length && <span className="caret" />}</>
}

// Agent mode shows what it did, step by step (visibility of system status). Planned pipeline, simulated here.
const AGENT_STEPS = [
  ['Classified the problem', 'Property law · Tenancy & eviction'],
  ['Collected the missing facts', 'Agreement & tenure, notice & rent status'],
  ['Retrieved verified sections', '3 sections from the verified knowledge base'],
  ['Wrote a grounded answer', 'Used only the retrieved sections and your facts'],
  ['Checked every citation', 'Each statement is linked to a retrieved section'],
  ['Ranked verified lawyers', 'Tenancy lawyers by experience and rating'],
]
function AgentSteps({ instant }) {
  const [n, setN] = useState(instant ? AGENT_STEPS.length : 0)
  const [open, setOpen] = useState(!instant)
  useEffect(() => { if (n >= AGENT_STEPS.length) return; const t = setTimeout(() => setN(n + 1), 260); return () => clearTimeout(t) }, [n])
  const doneAll = n >= AGENT_STEPS.length
  return (
    <div className="ans-block agent-steps">
      <button className="agent-steps-h" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <ListChecks size={14} /><b>Agent steps</b><span className="muted">{doneAll ? `${AGENT_STEPS.length} of ${AGENT_STEPS.length} done` : `Working… ${n} of ${AGENT_STEPS.length}`}</span><ChevronDown size={14} style={{ marginLeft: 'auto', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
      </button>
      {open && <ol className="agent-steps-list">{AGENT_STEPS.map(([a, b], i) => <li key={a} className={i < n ? 'done' : i === n ? 'now' : ''}>
        <span className="as-dot">{i < n ? <Check size={11} /> : i === n ? <Loader2 size={11} className="spin" /> : i + 1}</span><span><b>{a}</b><small>{b}</small></span></li>)}</ol>}
    </div>
  )
}

function Feedback({ toast, onVote }) {
  const [v, setV] = useState(null)
  const pick = x => { setV(x); onVote?.(x === 'up'); toast(x === 'up' ? 'Thanks. Your feedback helps improve answers.' : 'Thanks. An administrator can review this answer in AI Monitoring.', 'info') }
  return <span className="fb" role="group" aria-label="Was this answer helpful?"><span className="muted" style={{ fontSize: 12 }}>Helpful?</span>
    <button className={`ra ${v === 'up' ? 'on' : ''}`} aria-pressed={v === 'up'} aria-label="Helpful" onClick={() => pick('up')}><ThumbsUp size={15} /></button>
    <button className={`ra ${v === 'down' ? 'on' : ''}`} aria-pressed={v === 'down'} aria-label="Not helpful" onClick={() => pick('down')}><ThumbsDown size={15} /></button></span>
}

function Guidance({ onDone, toast, onSrc, instant, onExplain, onConnect, nav, problem, onVote }) {
  const [step, setStep] = useState(instant ? 1 : 0)
  const RECS = topRecs(useLawyers().list)
  useEffect(() => { if (step >= 1) onDone?.() }, [step])
  const reveal = node => <AnimatePresence>{step >= 1 && <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>{node}</motion.div>}</AnimatePresence>
  return (
    <div className="msg-a">
      <div className="who"><Logo size={22} />AI Legal Assistant<Badge tone="info" icon={Bot}>Agent mode</Badge><Badge tone="success" icon={ShieldCheck}>Citations verified</Badge></div>
      <AgentSteps instant={instant} />
      <div className="ans-block ans-sum"><h5 style={{ color: 'var(--text-2)' }}><Sparkles size={13} />Legal summary</h5><Stream text={SUMMARY} instant={instant} onSrc={onSrc} onDone={() => setStep(1)} /></div>
      {reveal(<div className="ans-block ans-law"><h5><ScrollText size={13} />Resources found for your case ({RES.length})</h5>
        <div className="res-list">{RES.map(r => { const l = LAWS.find(x => x[0] === r.tag); return (
          <div key={r.tag} className="res-card">
            <div className="res-top"><span className="sec-no">{l[2]}</span><b>{l[1]}</b><button className="src-tag" style={{ marginLeft: 'auto' }} onClick={() => onSrc(r.tag)} aria-label={`Open source ${r.tag}`}>{r.tag}</button></div>
            <p className="res-why"><b>Why it matters:</b> {r.why}</p>
            <Btn size="sm" icon={MessageCircle} onClick={() => onExplain(r.tag)}>Explain in chat</Btn>
          </div>) })}</div></div>)}
      {reveal(<div className="ans-block ans-lw"><h5 style={{ color: '#08704C' }}><Scale size={13} />Recommended lawyers for tenancy disputes</h5>
        <p className="muted" style={{ fontSize: 12.5, margin: '-2px 0 10px' }}>Verified lawyers with the most experience and best ratings in this area. Connecting sends a request; nothing is shared until you agree.</p>
        {RECS.length === 0 && <p className="muted" style={{ fontSize: 12.5 }}>No verified lawyers are listed for this area yet. Check Find a Lawyer later.</p>}
        <div className="rec-list">{RECS.map((l, i) => (
          <div key={l.id} className="rec-card">
            <span className="rec-rank" aria-label={`Rank ${i + 1}`}>{i + 1}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><b>{l.name}</b><BadgeCheck size={15} color="var(--success)" aria-label="Verified" /></div>
              <div className="muted rec-meta"><span><Star size={12} fill="var(--gold)" color="var(--gold)" />{l.rating} ({l.reviews})</span><span>{l.exp} yrs</span><span><MapPin size={12} />{l.city}</span><span>{l.fee}</span></div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}><Btn size="sm" onClick={() => nav(`/user/lawyers/${l.id}`, { state: { problem } })} aria-label={`View profile of ${l.name}`}>Profile</Btn><ReqBtn l={l} size="sm" onReq={() => onConnect(l)} /></div>
          </div>))}</div></div>)}
      {reveal(<div className="ans-block ans-warn"><h5 style={{ color: '#A96F17' }}><AlertTriangle size={13} />Important notes</h5>
        <ul style={{ paddingLeft: 18 }}><li>This is legal information, not advice. Outcomes depend on documents and local rules.</li><li>Do not sign anything or hand over keys before speaking to a verified lawyer.</li></ul></div>)}
      {reveal(<><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <Btn size="sm" icon={Copy} onClick={() => { navigator.clipboard?.writeText(SUMMARY.replace(/\[S\d\]/g, '')); toast('Response copied') }}>Copy</Btn><Btn size="sm" icon={RefreshCw} onClick={() => toast('Regenerating with citation check…')}>Regenerate</Btn><Feedback toast={toast} onVote={onVote} /></div>
        <div className="callout gold" style={{ fontSize: 12 }}><ShieldCheck size={15} color="var(--gold)" /><span>This platform provides legal information and does not replace a qualified lawyer.</span></div></>)}
    </div>
  )
}

function Explain({ tag, onSrc, instant }) {
  const r = RES.find(x => x.tag === tag); const l = LAWS.find(x => x[0] === tag)
  const [done, setDone] = useState(!!instant)
  return (
    <div className="msg-a">
      <div className="who"><Logo size={22} />AI Legal Assistant<Badge tone="success" icon={MessageCircle}>Chat mode</Badge></div>
      <div className="ans-block ans-sum"><h5 style={{ color: 'var(--text-2)' }}><BookOpenCheck size={13} />Explaining {l[2]} · {l[3]}</h5><Stream text={r.explain} instant={instant} onSrc={onSrc} onDone={() => setDone(true)} /></div>
      {done && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="ans-block" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}><h5 style={{ color: 'var(--text-2)' }}>What this means for you</h5><ul style={{ paddingLeft: 18 }}>{r.points.map(p => <li key={p}>{p}</li>)}</ul></motion.div>}
    </div>
  )
}

function ChatReply({ text, onSrc, action }) {
  return (
    <div className="msg-a">
      <div className="who"><Logo size={22} />AI Legal Assistant<Badge tone="success" icon={MessageCircle}>Chat mode</Badge></div>
      <div className="ans-block ans-sum"><Stream text={text} onSrc={onSrc} />{action && <div style={{ marginTop: 10 }}>{action}</div>}</div>
    </div>
  )
}

function DocReview({ name, onSrc }) {
  return (
    <div className="msg-a">
      <div className="who"><Logo size={22} />AI Legal Assistant<Badge tone="info" icon={FileText}>Document review</Badge></div>
      <div className="ans-block ans-sum"><h5 style={{ color: 'var(--text-2)' }}><FileText size={13} />{name}</h5>I read your document and matched it with verified law. These sections apply to your case, and this is why:</div>
      <div className="ans-block ans-law" style={{ padding: 0, overflow: 'hidden' }}>
        <table className="doc-sec" style={{ minWidth: 0 }}><thead><tr><th>Section</th><th>Topic</th><th>Why it applies</th><th>Match</th></tr></thead>
          <tbody>{DOC_SECTIONS.map(([sec, t, why, m], i) => <tr key={sec}><td><button className="src-tag" onClick={() => onSrc(['S3', 'S2', 'S1'][i])}>{sec}</button></td><td><b>{t}</b></td><td>{why}</td><td className="num">{m}%</td></tr>)}</tbody></table></div>
      <div className="callout gold" style={{ fontSize: 12 }}><Lock size={15} color="var(--gold)" /><span>This file stays private. To get a lawyer’s opinion, connect with a lawyer and share it in your private chat after they accept.</span></div>
    </div>
  )
}

// Previous conversations: saved on this device (localStorage) until the back end stores them per account.
const CKEY = 'ala-ai-convs'
const DAY = 86400000
const seedConvs = () => { const now = Date.now(); return [
  { id: 'c-seed-1', title: 'Landlord notice to vacate', at: now - 2 * 3600e3, mode: 'agent', area: 'Property · Tenancy & eviction', first: 'My landlord told me to leave my shop in a week', facts: FOLLOW.map(f => f.fact), fu: 1, phase: 'guidance',
    msgs: [{ r: 'u', t: 'My landlord told me to leave my shop in a week' }, { r: 'a', k: 'q', i: 0 }, { r: 'u', t: 'Yes, written · 3+ years' }, { r: 'a', k: 'q', i: 1 }, { r: 'u', t: 'Verbal notice only' }, { r: 'a', k: 'g' }] },
  { id: 'c-seed-2', title: 'Document check: Rent_Agreement_2024.pdf', at: now - DAY - 3 * 3600e3, mode: 'agent', area: 'Property · Tenancy & eviction', first: '', facts: [], fu: 0, phase: 'idle',
    msgs: [{ r: 'u', t: 'Please check this document.', file: 'Rent_Agreement_2024.pdf' }, { r: 'a', k: 'd', name: 'Rent_Agreement_2024.pdf' }] },
  { id: 'c-seed-3', title: 'Bail question (outside scope)', at: now - 4 * DAY, mode: 'chat', area: 'Property · Tenancy & eviction', first: '', facts: [], fu: 0, phase: 'idle',
    msgs: [{ r: 'u', t: 'Can I get bail for my brother?' }, { r: 'a', k: 'c', t: 'This question is about criminal law, which this platform does not cover. I can only help with Pakistani property and family law, so I will not answer it. Please speak to a qualified criminal lawyer about this matter.' }] },
] }
const loadConvs = () => { try { const v = JSON.parse(localStorage.getItem(CKEY) || 'null'); return Array.isArray(v) ? v : seedConvs() } catch { return seedConvs() } }
const titleOf = msgs => { const u = msgs.find(m => m.r === 'u'); if (!u) return 'New conversation'; const t = u.file && /check this document/i.test(u.t) ? `Document check: ${u.file}` : u.t; return t.length > 44 ? t.slice(0, 42).trimEnd() + '…' : t }
const sameDay = (a, b) => a.toDateString() === b.toDateString()
const groupOf = at => { const d = new Date(at), n = new Date(); if (sameDay(d, n)) return 'Today'; if (sameDay(d, new Date(n - DAY))) return 'Yesterday'; return n - d < 7 * DAY ? 'Previous 7 days' : 'Older' }
const timeOf = at => groupOf(at) === 'Today' ? new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' })

function HistList({ convs, activeId, onOpen, onRename, onDelete }) {
  const [q, setQ] = useState(''); const [menu, setMenu] = useState(null); const [edit, setEdit] = useState(null)
  useEffect(() => { if (!menu) return; const h = e => !e.target.closest('.hist-menu, .hist-more') && setMenu(null); document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h) }, [menu])
  const list = [...convs].sort((a, b) => b.at - a.at).filter(c => c.title.toLowerCase().includes(q.toLowerCase()))
  const groups = ['Today', 'Yesterday', 'Previous 7 days', 'Older'].map(g => [g, list.filter(c => groupOf(c.at) === g)]).filter(([, l]) => l.length)
  const save = () => { const t = edit.t.trim(); if (t) onRename(edit.id, t.slice(0, 60)); setEdit(null) }
  return (
    <div className="hist-list">
      <div className="input-ic hist-search"><Search size={14} /><input className="input" placeholder="Search conversations" value={q} onChange={e => setQ(e.target.value)} aria-label="Search previous conversations" /></div>
      {convs.length === 0 && <p className="muted hist-empty">No saved conversations yet. Your chats appear here automatically.</p>}
      {convs.length > 0 && list.length === 0 && <p className="muted hist-empty">No conversation matches “{q}”.</p>}
      {groups.map(([g, l]) => <div key={g} role="group" aria-label={g}>
        <div className="hist-group">{g}</div>
        {l.map(c => <div key={c.id} className={`hist-row ${c.id === activeId ? 'on' : ''}`}>
          {edit?.id === c.id ? <input className="input hist-edit" autoFocus value={edit.t} maxLength={60} aria-label="Conversation name" onChange={e => setEdit({ ...edit, t: e.target.value })} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEdit(null) }} /> :
            <button className="hist-open" onClick={() => onOpen(c)} aria-current={c.id === activeId ? 'true' : undefined}>
              <span className="hist-title">{c.title}</span>
              <small>{timeOf(c.at)} · {c.mode === 'chat' ? 'Chat mode' : 'Agent mode'} · {c.msgs.filter(m => m.r === 'u').length} message{c.msgs.filter(m => m.r === 'u').length === 1 ? '' : 's'}</small>
            </button>}
          {edit?.id !== c.id && <button className="ra hist-more" aria-label={`Options for ${c.title}`} aria-haspopup="true" aria-expanded={menu === c.id} onClick={() => setMenu(menu === c.id ? null : c.id)}><MoreHorizontal size={16} /></button>}
          {menu === c.id && <div className="hist-menu" role="menu">
            <button role="menuitem" onClick={() => { setMenu(null); setEdit({ id: c.id, t: c.title }) }}><Pencil size={14} />Rename</button>
            <button role="menuitem" className="danger" onClick={() => { setMenu(null); onDelete(c) }}><Trash2 size={14} />Delete</button>
          </div>}
        </div>)}
      </div>)}
    </div>
  )
}

// readable text of one chat message, stored in MongoDB next to the display data the page needs to redraw it
const textOf = m => m.r === 'u' ? (m.t + (m.file ? ` [attached: ${m.file}]` : ''))
  : m.k === 'q' ? FOLLOW[m.i]?.q : m.k === 'g' ? SUMMARY : m.k === 'x' ? (RES.find(r => r.tag === m.tag)?.explain || 'Explanation')
  : m.k === 'd' ? `Sections that apply to ${m.name}: ` + DOC_SECTIONS.map(d => `${d[0]} ${d[1]} (${d[3]}%)`).join('; ') : (m.t || '')
const toServer = m => {
  const { instant, docId, ...display } = m
  return { role: m.r === 'u' ? 'user' : 'assistant', content: textOf(m).slice(0, 20000), display, attachments: docId ? [docId] : [],
    citations: m.k === 'g' ? LAWS.map(([, act, section]) => ({ act, section })) : [],
    steps: m.k === 'g' ? AGENT_STEPS.map(([name, summary]) => ({ name, summary, status: 'ok' })) : [] }
}
const fromServer = s => ({ id: s.id, title: s.title, renamed: true, at: new Date(s.updatedAt).getTime(), mode: s.mode, ...(s.uiState || {}),
  phase: s.uiState?.phase === 'typing' ? 'idle' : (s.uiState?.phase || 'idle'),
  msgs: s.messages.map(m => m.display || (m.role === 'user' ? { r: 'u', t: m.content } : { r: 'a', k: 'c', t: m.content })) })

export default function Advisor() {
  const apiMode = useApiMode()
  const fileRef = useRef(null)          // the real File for the attachment (uploaded in API mode)
  const server = useRef({})             // local conversation id -> { sid, ids: [server message ids] }
  const syncing = useRef(false)
  const [kick, setKick] = useState(0)
  const [msgs, setMsgs] = useState([])
  const [phase, setPhase] = useState('idle') // idle | typing | asking | guidance
  const [mode, setMode] = useState('agent')  // agent: finds resources and lawyers · chat: explains them
  const [fu, setFu] = useState(0)
  const [text, setText] = useState('')
  const [file, setFile] = useState(null)
  const [convs, setConvs] = useState(() => apiMode ? [] : loadConvs())
  const [activeId, setActiveId] = useState(null)
  const [histOpen, setHistOpen] = useState(false)
  const [delConv, setDelConv] = useState(null)
  const skipSave = useRef(false)
  const [area, setArea] = useState('Property · Tenancy & eviction')
  const [facts, setFacts] = useState([])
  const [first, setFirst] = useState('')
  const [changeOpen, setChangeOpen] = useState(false)
  const [src, setSrc] = useState(null)
  const [connect, setConnect] = useState(null)
  const end = useRef(null); const toast = useToast(); const nav = useNavigate()
  useEffect(() => { const box = end.current?.closest('.chat-scroll'); if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' }) }, [msgs, phase, fu])
  const hasGuidance = msgs.some(m => m.k === 'g')
  useEffect(() => { if (!apiMode) try { localStorage.setItem(CKEY, JSON.stringify(convs)) } catch { /* storage unavailable */ } }, [convs])
  // API mode: previous conversations come from MongoDB (ai_sessions + ai_messages), only this account's
  useEffect(() => {
    if (!apiMode) return
    api.get('/ai/sessions?limit=30').then(r => Promise.all(r.items.map(x => api.get(`/ai/sessions/${x.id}`)))).then(full => {
      full.forEach(x => { server.current[x.id] = { sid: x.id, ids: x.messages.map(m => m.id) } })
      setConvs(full.map(fromServer))
    }).catch(e => toast(e.message, 'error'))
  }, [apiMode])
  // API mode: push new messages of the open conversation, then its title / mode / state
  useEffect(() => {
    if (!apiMode || !activeId || syncing.current) return
    const c = convs.find(x => x.id === activeId); if (!c || phase === 'typing') return
    const rec = server.current[c.id]
    if (rec && rec.ids.length >= c.msgs.length && rec.title === c.title && rec.state === JSON.stringify([c.mode, c.area, c.first, c.facts, c.fu, c.phase])) return
    syncing.current = true
    ;(async () => {
      let r = server.current[c.id]
      if (!r) { const created = await api.post('/ai/sessions', { mode: c.mode || 'agent' }); r = server.current[c.id] = { sid: created.id, ids: [] } }
      for (const m of c.msgs.slice(r.ids.length)) {
        const saved = await api.post(`/ai/sessions/${r.sid}/messages`, toServer(m)); r.ids.push(saved.id)
        if (m.k === 'd') { const u = [...c.msgs].reverse().find(x => x.r === 'u' && x.file === m.name && x.docId); if (u) await api.post('/ai/analyses', { documentId: u.docId, sessionId: r.sid, extractionMethod: 'text_layer',
          applicableSections: DOC_SECTIONS.map(([section, heading, reason, matchScore]) => ({ act: 'Rent restriction law (ICT)', section, heading, reason, matchScore })) }).catch(() => {}) }
      }
      await api.patch(`/ai/sessions/${r.sid}`, { title: c.title.slice(0, 120), mode: c.mode || 'agent', uiState: { area: c.area, first: c.first, facts: c.facts, fu: c.fu, phase: c.phase } })
      r.title = c.title; r.state = JSON.stringify([c.mode, c.area, c.first, c.facts, c.fu, c.phase])
    })().catch(e => toast(`Could not save this conversation: ${e.message}`, 'error')).finally(() => { syncing.current = false; setKick(k => k + 1) })
  }, [convs, activeId, phase, kick])
  const vote = (i, helpful) => { const id = server.current[activeId]?.ids[i]; if (apiMode && id) api.post(`/ai/messages/${id}/feedback`, { helpful }).catch(() => {}) }
  // save the current conversation whenever it changes (not while the assistant is still typing)
  useEffect(() => {
    if (skipSave.current) { skipSave.current = false; return }
    if (!msgs.length || phase === 'typing') return
    const id = activeId || 'c-' + Date.now()
    if (!activeId) setActiveId(id)
    const msgsClean = msgs.map(({ instant, ...m }) => m)
    setConvs(cs => { const ex = cs.find(c => c.id === id); return [{ id, title: ex?.renamed ? ex.title : titleOf(msgs), renamed: ex?.renamed, at: Date.now(), mode, area, first, facts, fu, phase, msgs: msgsClean }, ...cs.filter(c => c.id !== id)] })
  }, [msgs, phase])
  const openConv = c => {
    setHistOpen(false)
    if (c.id === activeId) return
    if (phase === 'typing') return toast('Please wait for the current answer to finish', 'info')
    skipSave.current = true
    setMsgs(c.msgs.map(m => ({ ...m, instant: true }))); setPhase(c.phase === 'typing' ? 'idle' : c.phase); setFu(c.fu || 0); setFacts(c.facts || []); setFirst(c.first || ''); setMode(c.mode || 'agent'); setArea(c.area || 'Property · Tenancy & eviction'); setActiveId(c.id)
  }
  const renameConv = (id, title) => setConvs(cs => cs.map(c => c.id === id ? { ...c, title, renamed: true } : c))
  const removeConv = async c => {
    if (apiMode && server.current[c.id]) { try { await api.del(`/ai/sessions/${server.current[c.id].sid}`) } catch (e) { toast(e.message, 'error'); return } delete server.current[c.id] }
    setConvs(cs => cs.filter(x => x.id !== c.id))
    if (c.id === activeId) { skipSave.current = true; setMsgs([]); setPhase('idle'); setFu(0); setFacts([]); setFirst(''); setMode('agent'); setActiveId(null) }
    toast('Conversation deleted', 'info')
  }
  const problem = first ? `${first.trim().replace(/[.!?]?$/, '.')}${facts.length ? ' Facts confirmed: ' + FOLLOW.map((f, i) => facts.includes(f.fact) ? f.fact : null).filter(Boolean).join(', ') + '.' : ''}` : ''

  const reply = (msg, after, ms = 1100) => { const prev = phase; setPhase('typing'); setTimeout(() => { setMsgs(m => [...m, msg]); setPhase(after ?? (prev === 'typing' ? 'idle' : prev)) }, ms) }
  const ask = (i) => { setPhase('typing'); setTimeout(() => { setMsgs(m => [...m, { r: 'a', k: 'q', i }]); setPhase('asking') }, 1100) }
  const switchMode = (m) => { if (m === mode) return; setMode(m); toast(m === 'agent' ? 'Agent mode: I will find resources and lawyers for your problem' : 'Chat mode: ask me to explain any resource in plain words', 'info') }
  const explain = (tag) => { setMode('chat'); setMsgs(m => [...m, { r: 'u', t: `Explain ${LAWS.find(x => x[0] === tag)[2]} in simple words` }]); reply({ r: 'a', k: 'x', tag }, phase === 'asking' ? 'asking' : (hasGuidance ? 'guidance' : 'idle')) }
  const send = async (t) => {
    if (phase === 'typing') return
    if (file) {  // document attached in the AI chat -> applicable sections and why
      let docId
      if (apiMode && fileRef.current) {   // the file goes to My Documents (private); only its id is linked to the chat
        try { docId = (await api.upload('/documents', fileRef.current, { purpose: 'ai_analysis' })).id } catch (e) { toast(e.message, 'error'); return }
        fileRef.current = null
      }
      setMsgs(m => [...m, { r: 'u', t: t.trim() || 'Please check this document.', file, ...(docId ? { docId } : {}) }]); setText(''); const f = file; setFile(null)
      reply({ r: 'a', k: 'd', name: f }, phase === 'typing' ? 'idle' : phase, 1600); return
    }
    if (!t.trim()) return
    setMsgs(m => [...m, { r: 'u', t }]); setText('')
    if (mode === 'chat' && phase !== 'asking') {
      if (!hasGuidance) reply({ r: 'a', k: 'c', t: 'In Chat mode I explain the resources the agent finds. First describe your problem in Agent mode; I will then find the relevant sections and lawyers, and you can ask me about any of them here.', act: 'agent' })
      else reply({ r: 'a', k: 'c', t: 'Here is the short answer in plain words: you do not have to leave because of a verbal instruction [S1]. Keep paying rent on time and keep proof [S2], and ask the landlord to give any notice in writing [S3]. If he goes to the Rent Tribunal, a lawyer can reply for you.' })
      return
    }
    if (phase === 'idle' || phase === 'guidance') { setFirst(t); setFacts([]); setFu(0); ask(0) }
    else if (phase === 'asking') {
      setFacts(f => [...f, FOLLOW[fu].fact])
      if (fu + 1 < FOLLOW.length) { setFu(fu + 1); ask(fu + 1) } else { setPhase('typing'); setTimeout(() => { setMsgs(m => [...m, { r: 'a', k: 'g' }]); setPhase('guidance') }, 1300) }
    }
  }
  const newChat = () => {
    setHistOpen(false)
    if (!msgs.length) return toast('You are already in a new conversation', 'info')
    if (phase === 'typing') return toast('Please wait for the current answer to finish', 'info')
    skipSave.current = true
    setMsgs([]); setPhase('idle'); setFu(0); setFacts([]); setFirst(''); setMode('agent'); setActiveId(null)
    toast('New conversation started. The previous one is saved in your history.', 'info')
  }
  const empty = msgs.length === 0
  const missing = FOLLOW.filter(f => !facts.includes(f.fact)).map(f => f.fact)

  return (
    <div className={`chat-shell ${empty ? 'is-empty' : ''}`}>
      <aside className="chat-hist">
        <Btn variant="primary" className="block" icon={Plus} onClick={newChat} style={{ marginBottom: 14 }}>New conversation</Btn>
        <HistList convs={convs} activeId={activeId} onOpen={openConv} onRename={renameConv} onDelete={setDelConv} />
      </aside>
      <section className="chat-main">
        <div className="mode-bar">
          <button className="btn ghost sm hist-btn" onClick={() => setHistOpen(true)} aria-label="History: open previous conversations"><History size={15} />History</button>
          <div className="mode-seg" role="radiogroup" aria-label="Assistant mode">
            <button role="radio" aria-checked={mode === 'agent'} className={mode === 'agent' ? 'on' : ''} onClick={() => switchMode('agent')}><Bot size={16} />Agent mode</button>
            <button role="radio" aria-checked={mode === 'chat'} className={mode === 'chat' ? 'on' : ''} onClick={() => switchMode('chat')}><MessageCircle size={16} />Chat mode</button>
          </div>
          <span className="muted mode-hint">{mode === 'agent' ? 'Finds the laws that apply and recommends verified lawyers.' : 'Explains the resources in plain words. Ask anything about them.'}</span>
        </div>
        <div className="chat-scroll" role="log" aria-live="polite" aria-label="Conversation with the AI assistant">
          {empty ? (
            <motion.div className="ai-welcome" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              <div className="ai-hello"><RobotArt size={160} /><div className="ai-bubble"><h1>Ask me anything about Pakistani Law!</h1></div></div>
              <div className="ai-chips">
                <button className="ai-chip" onClick={() => send('How to file a case?')}>How to file a case?</button>
                <button className="ai-chip" onClick={() => send('What are my rights?')}>What are my rights?</button>
                <button className="ai-chip" onClick={() => nav('/user/lawyers')}>Find a lawyer near me</button>
              </div>
              <p className="ai-note">Property and family law only · Every answer cites verified Pakistani law · Attach a document with 📎 to see which sections apply</p>
            </motion.div>
          ) : msgs.map((m, i) => m.r === 'u' ? (
            <motion.div key={i} className="msg-u" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>{m.file && <div style={{ fontSize: 12, opacity: .85, marginBottom: 4, display: 'flex', gap: 6, alignItems: 'center' }}><FileText size={13} />{m.file}</div>}{m.t}</motion.div>
          ) : m.k === 'q' ? (
            <motion.div key={i} className="msg-a" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <div className="who"><Logo size={22} />AI Legal Assistant · Question {m.i + 1} of {FOLLOW.length}</div>
              <div className="ans-block ans-sum">{FOLLOW[m.i].q}
                {phase === 'asking' && fu === m.i && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>{FOLLOW[m.i].opts.map(o => <button key={o} className="chip" onClick={() => send(o)}>{o}</button>)}</div>}</div>
            </motion.div>
          ) : m.k === 'g' ? <Guidance key={i} instant={m.instant} toast={toast} nav={nav} onSrc={setSrc} onExplain={explain} onConnect={setConnect} problem={problem} onVote={v => vote(i, v)} />
            : m.k === 'x' ? <Explain key={i} tag={m.tag} onSrc={setSrc} instant={m.instant} />
            : m.k === 'd' ? <DocReview key={i} name={m.name} onSrc={setSrc} />
            : <ChatReply key={i} text={m.t} onSrc={setSrc} action={m.act === 'agent' ? <Btn size="sm" icon={Bot} onClick={() => switchMode('agent')}>Switch to Agent mode</Btn> : null} />)}
          {phase === 'typing' && <div className="msg-a"><div className="who"><Logo size={22} />AI Legal Assistant</div><div className="ans-block ans-sum" style={{ display: 'inline-block' }}><span className="typing"><i /><i /><i /></span><span className="muted" style={{ fontSize: 12, marginLeft: 8 }}>{facts.length >= FOLLOW.length - 1 && fu >= FOLLOW.length - 1 && mode === 'agent' && !hasGuidance ? 'Finding verified sources and lawyers…' : 'Thinking…'}</span></div></div>}
          <div ref={end} />
        </div>
        <div className="composer">
          {file && <div className="badge info" style={{ marginBottom: 8 }}><FileText size={12} />{file}<button onClick={() => setFile(null)} aria-label="Remove attachment"><X size={12} /></button></div>}
          <div className="comp-box">
            <label className="icon-btn" style={{ cursor: 'pointer' }} title="Attach a document to check which sections apply" tabIndex={0} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), e.currentTarget.querySelector('input').click())}><Paperclip size={18} /><span className="sr-only">Attach a document</span><input type="file" hidden accept=".pdf,.jpg,.jpeg,.png" onChange={e => { const fl = e.target.files[0]; e.target.value = ''; if (!fl) return; const er = checkFile(fl); er ? toast(er, 'error') : (fileRef.current = fl, setFile(fl.name)) }} /></label>
            <textarea rows={1} maxLength={2000} value={text} placeholder={file ? 'Add a note about this document (optional)…' : phase === 'asking' ? 'Type your answer…' : mode === 'chat' ? 'Ask me to explain a resource…' : 'Type your question...'} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text) } }} aria-label="Message" />
            <button type="button" className="send-round" onClick={() => send(text)} disabled={(!text.trim() && !file) || phase === 'typing'} aria-label="Send"><ArrowRight size={20} /></button>
          </div>
          <div className="lock" style={{ marginTop: 8, justifyContent: 'space-between' }}><span style={{ display: 'flex', gap: 6, alignItems: 'center' }}><ShieldCheck size={13} />Informational only. Does not replace advice from a qualified lawyer.</span><span className="muted" style={{ fontSize: 11.5 }}>Enter to send · Shift + Enter for a new line</span></div>
        </div>
      </section>
      <aside className="chat-side" style={{ borderLeft: '1px solid var(--line)', padding: 16, overflowY: 'auto', background: 'var(--surface-2)' }}>
        <div className="eyebrow" style={{ color: 'var(--text-2)', marginBottom: 8 }}>Detected case</div>
        <div className="card tight" style={{ marginBottom: 14 }}><div style={{ fontWeight: 800 }}>{empty ? 'Waiting for your description' : area}</div>
          {!empty && <button className="muted" style={{ fontSize: 12, fontWeight: 700, color: 'var(--royal)', marginTop: 4 }} onClick={() => setChangeOpen(true)}>Change area</button>}</div>
        <div className="eyebrow" style={{ color: 'var(--text-2)', marginBottom: 8 }}>Facts so far</div>
        <div className="card tight" style={{ marginBottom: 14 }}>
          {empty ? <span className="muted" style={{ fontSize: 12.5 }}>Facts you confirm will appear here.</span> : <>
            {facts.map(f => <motion.div key={f} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '5px 0', fontSize: 13, fontWeight: 600 }}><Check size={14} color="var(--success)" />{f}</motion.div>)}
            {missing.map(f => <div key={f} className="muted" style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '5px 0', fontSize: 13 }}><Circle size={14} />{f} <Badge tone="warning">missing</Badge></div>)}</>}
        </div>
        {hasGuidance && <><div className="eyebrow" style={{ color: 'var(--text-2)', marginBottom: 8 }}>Resources</div>
          <div className="card tight" style={{ marginBottom: 14 }}>{RES.map(r => { const l = LAWS.find(x => x[0] === r.tag); return <button key={r.tag} className="side-res" onClick={() => explain(r.tag)} title="Explain in chat"><span className="sec-no">{l[2]}</span><span>{l[3]}</span></button> })}</div>
          <div className="eyebrow" style={{ color: 'var(--text-2)', marginBottom: 8 }}>Evidence checklist</div>
          <div className="card tight">{[['Rent agreement', true], ['Rent receipts', true], ['Written notice', false], ['Messages with landlord', false]].map(([n, ok]) => <div key={n} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '5px 0', fontSize: 13 }}>{ok ? <Check size={14} color="var(--success)" /> : <Circle size={14} color="var(--text-2)" />}<span style={{ fontWeight: 600 }}>{n}</span></div>)}
            <div className="bar-track" style={{ margin: '8px 0 4px' }}><motion.div className="bar-fill" initial={{ width: 0 }} animate={{ width: '50%' }} /></div><span className="muted" style={{ fontSize: 11.5 }}>2 of 4 ready</span></div></>}
      </aside>
      <Drawer open={!!src} onClose={() => setSrc(null)} title="Source proof">
        {src && (() => { const l = LAWS.find(x => x[0] === src) || LAWS[0]; return <>
          <Badge tone="success" icon={ShieldCheck}>Verified source · retrieved for this answer</Badge>
          <h3 className="serif" style={{ fontSize: 24, fontWeight: 600, margin: '14px 0 4px' }}>{l[1]}</h3>
          <div className="muted" style={{ marginBottom: 18 }}>{l[2]} · {l[3]}</div>
          <div className="ans-block ans-sec"><h5 style={{ color: '#08704C' }}><BookOpenCheck size={13} />Quoted text</h5><div style={{ fontFamily: 'var(--f-display)', fontSize: 16, fontStyle: 'italic', lineHeight: 1.7 }}>“Illustrative excerpt for the prototype. In the real system this shows the exact retrieved passage that supports the highlighted statement.”</div></div>
          <dl className="kv" style={{ marginTop: 8 }}><dt>Status</dt><dd>Verified by admin</dd><dt>Source ID</dt><dd>SRC-05</dd><dt>Indexed</dt><dd>15 Nov 2026</dd></dl>
          <div className="callout gold" style={{ marginTop: 14 }}><ShieldCheck size={16} color="var(--gold)" /><span>Every statement must cite a source that was actually retrieved. Otherwise the answer is regenerated or withheld.</span></div></> })()}
      </Drawer>
      <Modal open={changeOpen} onClose={() => setChangeOpen(false)} label="Change legal area">
        <h3>Change legal area</h3><p className="muted sub" style={{ marginBottom: 12 }}>Pick the closest match. This platform currently covers property and family law.</p>
        {['Property · Tenancy & eviction', 'Property · Inheritance', 'Family · Khula & dower', 'Family · Custody & maintenance'].map(a => <button key={a} className={`hist-item ${area === a ? 'on' : ''}`} onClick={() => { setArea(a); setChangeOpen(false); toast('Area updated') }}>{a}</button>)}
      </Modal>
      <Drawer open={histOpen} onClose={() => setHistOpen(false)} title="Previous conversations">
        <Btn variant="primary" className="block" icon={Plus} onClick={newChat} style={{ marginBottom: 14 }}>New conversation</Btn>
        <HistList convs={convs} activeId={activeId} onOpen={openConv} onRename={renameConv} onDelete={setDelConv} />
      </Drawer>
      <Confirm open={!!delConv} onClose={() => setDelConv(null)} danger title="Delete this conversation?" body={`“${delConv?.title}” and its answers will be removed from this device. This cannot be undone.`} confirmLabel="Delete" onConfirm={() => removeConv(delConv)} />
      <ConsultFlow lawyer={connect} onClose={() => setConnect(null)} problem={problem} source="AI chat" />
    </div>
  )
}
