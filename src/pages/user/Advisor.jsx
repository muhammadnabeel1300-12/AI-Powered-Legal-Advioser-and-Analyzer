import { useState, useRef, useEffect } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, Bot, MessageCircle, BadgeCheck, MapPin, Star, Plus, Paperclip, Copy, ShieldCheck, ScrollText, BookOpenCheck, AlertTriangle, Check, FileText, X, ChevronDown, Scale, Lock, ThumbsUp, ThumbsDown, ListChecks, History, Search, MoreHorizontal, Pencil, Trash2, ExternalLink, Sparkles } from 'lucide-react'
import { RobotArt } from '../../components/Art'
import { Btn, Badge, useToast, Logo, Drawer, Confirm } from '../../components/ui'
import { useNavigate } from 'react-router-dom'
import { ACCEPT, checkFile } from '../../lib/validate'
import { ConsultFlow, ReqBtn } from './Lawyers'
import { useLawyers } from '../../components/directory'
import { api } from '../../lib/api'
import { lawLines, secWord } from '../../lib/law'
import { readScan } from '../../lib/ocr'

export const PLACES = [['punjab', 'Punjab'], ['islamabad', 'Islamabad'], ['sindh', 'Sindh'], ['kp', 'Khyber Pakhtunkhwa'], ['balochistan', 'Balochistan'], ['other', 'Another area']]
export const placeFrom = t => /islamabad/i.test(t) ? 'islamabad' : /punjab|lahore|rawalpindi|faisalabad|multan/i.test(t) ? 'punjab' : /sindh|karachi|hyderabad|sukkur/i.test(t) ? 'sindh' : /\bkpk?\b|khyber|pakhtunkhwa|peshawar|swat/i.test(t) ? 'kp' : /baloch|quetta/i.test(t) ? 'balochistan' : /another|other|gilgit|kashmir/i.test(t) ? 'other' : null
const AREA = { property: 'Property law', family: 'Family law', general: 'General law' }
const APPLIES = { punjab: 'Applies in Punjab', islamabad: 'Applies in Islamabad', sindh: 'Applies in Sindh', kp: 'Applies in Khyber Pakhtunkhwa', balochistan: 'Applies in Balochistan', pakistan: 'Federal law', punjab_version: 'Federal law, Punjab version' }
export const ROMAN = /\b(hai|hain|mera|meri|mere|mujhe|nahi|nahin|kya|kaise|raha|rahi|karna|chahiye|ghar se|shohar|biwi|kiraya|zameen)\b/i
const EXAMPLES = ['My landlord wants me to leave the shop', 'How do I apply for khula?', 'My brothers are not giving me my share in our father’s property']
// verified lawyers of the matched area, best rated first (from the server)
const topRecs = (list, area) => list.filter(l => l.status === 'Verified' && l.areas.includes(area)).sort((a, b) => b.rating - a.rating || b.exp - a.exp).slice(0, 3)

// What the assistant says when it has no section to show. It never guesses.
export const NOTHING = {
  greeting: 'Hello! Tell me what happened in your own words, for example “My landlord wants me to leave the shop” or “My husband does not pay maintenance”. I will find the sections of Pakistani law on that subject.',
  outside: 'I only cover property and family law in Pakistan, so I cannot help with this question. For other matters, please speak to a qualified lawyer.',
  no_match: 'I could not find a section that clearly matches your question, and I do not guess. Please add a little more detail: what happened, who is involved (landlord, husband, brother, buyer) and what you want to do.',
  empty: 'The law library is still being checked by an administrator, so I cannot quote any law yet. Please try again later, or contact a verified lawyer.',
}

function Who({ mode, children }) {
  return <div className="who"><Logo size={22} />AI Legal Assistant{children || (mode === 'chat' ? <Badge tone="success" icon={MessageCircle}>Chat mode</Badge> : <Badge tone="info" icon={Bot}>Agent mode</Badge>)}</div>
}

// What the server did for this answer, with the real times
function AgentSteps({ steps }) {
  const [open, setOpen] = useState(false)
  if (!steps?.length) return null
  return (
    <div className="ans-block agent-steps">
      <button className="agent-steps-h" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <ListChecks size={14} /><b>Agent steps</b><span className="muted">{steps.length} steps · {steps.reduce((n, x) => n + (x.durationMs || 0), 0)} ms</span><ChevronDown size={14} style={{ marginLeft: 'auto', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
      </button>
      {open && <ol className="agent-steps-list">{steps.map(x => <li key={x.name} className="done"><span className="as-dot"><Check size={11} /></span><span><b>{x.name}</b><small>{x.summary}</small></span></li>)}</ol>}
    </div>
  )
}

function Feedback({ toast, onVote }) {
  const [v, setV] = useState(null)
  const pick = x => { setV(x); onVote?.(x === 'up'); toast('Thanks. Your feedback is saved.', 'info') }
  return <span className="fb" role="group" aria-label="Was this answer helpful?"><span className="muted" style={{ fontSize: 12 }}>Helpful?</span>
    <button className={`ra ${v === 'up' ? 'on' : ''}`} aria-pressed={v === 'up'} aria-label="Helpful" onClick={() => pick('up')}><ThumbsUp size={15} /></button>
    <button className={`ra ${v === 'down' ? 'on' : ''}`} aria-pressed={v === 'down'} aria-label="Not helpful" onClick={() => pick('down')}><ThumbsDown size={15} /></button></span>
}

// One section of a verified law, in its own words
function SectionCard({ x, onSrc, doc }) {
  return (
    <div className="res-card">
      <div className="res-top"><span className="sec-no">{secWord(x.act)} {x.sectionNo}</span><b>{x.heading || x.act}</b></div>
      <div className="muted" style={{ fontSize: 12.5, margin: '2px 0 8px' }}>{x.act} · {APPLIES[x.appliesIn]}{x.page ? ` · page ${x.page}` : ''}{x.textDate ? ` · text of ${x.textDate}` : ''}{x.strength === 'related' ? ' · Related' : ''}</div>
      <blockquote className="law-quote">{x.quote}</blockquote>
      {x.matched?.length > 0 && <p className="res-why"><b>Found by:</b> {x.matched.join(', ')} {doc ? '(words in your document)' : '(your words)'}</p>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Btn size="sm" icon={BookOpenCheck} onClick={() => onSrc(x)} aria-label={`Read section ${x.sectionNo} of ${x.act}`}>Read full section</Btn>
        <a className="btn sm" href={x.officialUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open the official text of ${x.act}`}><ExternalLink size={14} />Official text</a>
      </div>
    </div>
  )
}

function Lawyers({ area, onConnect, nav, problem }) {
  const RECS = topRecs(useLawyers().list, area)
  return (
    <div className="ans-block ans-lw"><h5 style={{ color: '#08704C' }}><Scale size={13} />Verified lawyers for {AREA[area]?.toLowerCase() || 'this area'}</h5>
      {RECS.length === 0 ? <p className="muted" style={{ fontSize: 12.5 }}>No verified lawyers are listed for this area yet. Check Find a Lawyer later.</p>
        : <p className="muted" style={{ fontSize: 12.5, margin: '-2px 0 10px' }}>Sorted by rating, then experience. Connecting sends a request; nothing is shared until you agree.</p>}
      <div className="rec-list">{RECS.map((l, i) => (
        <div key={l.id} className="rec-card">
          <span className="rec-rank" aria-label={`Rank ${i + 1}`}>{i + 1}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><b>{l.name}</b><BadgeCheck size={15} color="var(--success)" aria-label="Verified" /></div>
            <div className="muted rec-meta"><span><Star size={12} fill="var(--gold)" color="var(--gold)" />{l.reviews ? `${l.rating} (${l.reviews})` : 'No ratings yet'}</span><span>{l.exp} yrs</span><span><MapPin size={12} />{l.city}</span><span>{l.fee}</span></div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}><Btn size="sm" onClick={() => nav(`/user/lawyers/${l.id}`, { state: { problem } })} aria-label={`View profile of ${l.name}`}>Profile</Btn><ReqBtn l={l} size="sm" onReq={() => onConnect(l)} /></div>
        </div>))}</div></div>
  )
}

// An answer: the sections found (quoted), then lawyers in Agent mode. m.file: the answer is about a document.
export function Answer({ m, onSrc, onConnect, nav, toast, onVote, problem, pro }) {
  const doc = m.k === 'd'
  const copy = () => { navigator.clipboard?.writeText(m.secs.map(x => `${x.act}, section ${x.sectionNo} (${x.heading || ''})\n${x.quote}\n${x.officialUrl}`).join('\n\n')); toast('Sections copied') }
  return (
    <div className="msg-a">
      <Who mode={m.mode}>{doc && <Badge tone="info" icon={FileText}>Document check</Badge>}</Who>
      {m.urgent && <div className="callout danger" role="alert" style={{ marginBottom: 10 }}><AlertTriangle size={16} /><span>If you are in danger now, call the police on <b>15</b> first.</span></div>}
      <div className="ans-block ans-sum">{doc ? <>I read the text of <b>{m.name}</b>{m.ocr ? ` from the picture${m.ocr.pages > m.ocr.read ? ` (first ${m.ocr.read} of ${m.ocr.pages} pages)` : ''}, so some words may be misread,` : ''} and searched for sections on the same subject. </> : null}
        {m.secs.length === 1 ? 'This section' : `These ${m.secs.length} sections`} of verified {AREA[m.area]?.toLowerCase() || 'law'} {m.secs.length === 1 ? 'is' : 'are'} the closest match. The text is quoted word for word. {pro ? 'How it applies depends on the facts of the matter. Check the official text for later amendments.' : 'How it applies to you depends on your facts, so check with a lawyer before you act.'}</div>
      {m.words?.length > 0 && <InSimpleWords m={m} onSrc={onSrc} />}
      {m.place === 'other' && <div className="callout gold" style={{ fontSize: 12.5, marginBottom: 10 }}><AlertTriangle size={15} color="var(--gold)" /><span>I do not have the regional laws of your area. Only laws made for all of Pakistan are shown, some in the version used in Punjab.</span></div>}
      <div className="ans-block ans-law"><h5><ScrollText size={13} />Sections found ({m.secs.length})</h5>
        <div className="res-list">{m.secs.map(x => <SectionCard key={x.sourceId + x.sectionNo} x={x} onSrc={onSrc} doc={doc} />)}</div></div>
      {m.mode !== 'chat' && !doc && <>{m.area === 'general' ? <div className="callout gold" style={{ fontSize: 12.5, marginBottom: 10 }}><Scale size={15} color="var(--gold)" /><span>The lawyers on this website work in property and family law. For this subject, ask a lawyer who handles such cases.</span></div> : <Lawyers area={m.area} onConnect={onConnect} nav={nav} problem={problem} />}<AgentSteps steps={m.steps} /></>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}><Btn size="sm" icon={Copy} onClick={copy}>Copy sections</Btn><Feedback toast={toast} onVote={onVote} /></div>
      {doc && <div className="callout gold" style={{ fontSize: 12 }}><Lock size={15} color="var(--gold)" /><span>This file stays private. To get a lawyer’s opinion, share it in your private chat after the lawyer accepts.</span></div>}
    </div>
  )
}

export function Note({ m, children }) {
  return <div className="msg-a"><Who mode={m.mode} />{m.urgent && <div className="callout danger" role="alert" style={{ marginBottom: 10 }}><AlertTriangle size={16} /><span>If you are in danger now, call the police on <b>15</b> first.</span></div>}<div className="ans-block ans-sum">{m.t}{children}</div></div>
}

// Simple words written by a language model from the quoted sections. The server drops every sentence it cannot check.
function InSimpleWords({ m, onSrc }) {
  return <div className="ans-block simple"><h5><Sparkles size={13} />In simple words</h5>
    <p>{m.words.map((s, i) => <span key={i}>{s.text} {s.sources.map(n => m.secs[n - 1] && <button key={n} className="src-tag" onClick={() => onSrc(m.secs[n - 1])} aria-label={`Open section ${m.secs[n - 1].sectionNo}`}>§ {m.secs[n - 1].sectionNo}</button>)} </span>)}</p>
    <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>Written by AI from the sections below. It can be wrong; the quoted law counts.</p></div>
}

// The whole section, from the verified library
export function SectionText({ x }) {
  const [d, setD] = useState(null); const [err, setErr] = useState('')
  useEffect(() => { let on = true; api.get(`/laws/${x.sourceId}/sections`).then(r => on && setD(r)).catch(e => on && setErr(e.message)); return () => { on = false } }, [x.sourceId])
  const s = d?.sections.find(y => y.sectionNo === x.sectionNo)
  return <>
    <Badge tone="success" icon={ShieldCheck}>Verified by an administrator</Badge>
    <h3 style={{ fontSize: 20, margin: '14px 0 4px' }}>{secWord(x.act)} {x.sectionNo}. {x.heading}</h3>
    <div className="muted" style={{ marginBottom: 14 }}>{x.act} · {APPLIES[x.appliesIn]}{x.page ? ` · page ${x.page}` : ''}</div>
    {x.note && <div className="callout gold" style={{ fontSize: 13, marginBottom: 12 }}><AlertTriangle size={15} color="var(--gold)" /><span>{x.note}</span></div>}
    {err ? <div className="callout danger" role="alert">{err}</div> : !d ? <p className="muted" role="status">Loading the section…</p>
      : <div className="law-text">{lawLines(s?.text || x.quote).map((l, i) => <p key={i} style={{ marginLeft: l.in * 18 }}>{l.t}</p>)}</div>}
    <a className="btn primary" href={x.officialUrl} target="_blank" rel="noopener noreferrer" style={{ marginTop: 16 }}><ExternalLink size={15} />Open official text</a>
  </>
}

// Previous conversations: stored per account in MongoDB (ai_sessions + ai_messages)
const DAY = 86400000
const titleOf = msgs => { const u = msgs.find(m => m.r === 'u'); if (!u) return 'New conversation'; const t = u.file && /check this document/i.test(u.t) ? `Document check: ${u.file}` : u.t; return t.length > 44 ? t.slice(0, 42).trimEnd() + '…' : t }
export const sameDay = (a, b) => a.toDateString() === b.toDateString()
const asked = c => c.asked ?? c.msgs.filter(m => m.r === 'u').length
const groupOf = at => { const d = new Date(at), n = new Date(); if (sameDay(d, n)) return 'Today'; if (sameDay(d, new Date(n - DAY))) return 'Yesterday'; return n - d < 7 * DAY ? 'Previous 7 days' : 'Older' }
const timeOf = at => groupOf(at) === 'Today' ? new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' })

export function HistList({ convs, activeId, onOpen, onRename, onDelete }) {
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
              <small>{timeOf(c.at)}{c.mode && ` · ${c.mode === 'chat' ? 'Chat mode' : 'Agent mode'}`} · {asked(c)} message{asked(c) === 1 ? '' : 's'}</small>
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
const textOf = m => m.secs ? (m.k === 'd' ? `Sections on the subject of ${m.name}: ` : 'Sections found: ') + m.secs.map(x => `${x.act}, section ${x.sectionNo} (${x.heading || ''})`).join('; ')
  : (m.t || '') + (m.file ? ` [attached: ${m.file}]` : '')
export const toServer = m => {
  const { instant, docId, ...display } = m
  return { role: m.r === 'u' ? 'user' : 'assistant', content: textOf(m).slice(0, 20000), display, attachments: docId ? [docId] : [],
    citations: (m.secs || []).map(x => ({ act: x.act, section: x.sectionNo, quote: x.quote.slice(0, 600) })), steps: m.steps || [] }
}
// answers saved by the old sample version had no real source: they are shown as plain text, marked as samples
export const redraw = m => m.role === 'user' ? (m.display || { r: 'u', t: m.content }) : m.display?.secs || ['n', 'p'].includes(m.display?.k) ? m.display : { r: 'a', k: 'n', t: `Old sample answer, not from a verified law: ${m.content}` }
const fromServer = s => ({ id: s.id, title: s.title, renamed: true, at: new Date(s.updatedAt).getTime(), mode: s.mode, ...(s.uiState || {}), phase: s.uiState?.phase === 'place' ? 'place' : 'idle', msgs: s.messages.map(redraw) })

export default function Advisor() {
  const fileRef = useRef(null)          // the real File for the attachment (uploaded when the message is sent)
  const server = useRef({})             // local conversation id -> { sid, ids: [server message ids] }
  const syncing = useRef(false)
  const [kick, setKick] = useState(0)
  const [msgs, setMsgs] = useState([])
  const [phase, setPhase] = useState('idle') // idle | typing | place (waiting for the province)
  const [mode, setMode] = useState('agent')  // agent: finds resources and lawyers · chat: explains them
  const [text, setText] = useState('')
  const [file, setFile] = useState(null)
  const [convs, setConvs] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [histOpen, setHistOpen] = useState(false)
  const [delConv, setDelConv] = useState(null)
  const skipSave = useRef(false)
  const [area, setArea] = useState(null)     // property | family, from the last answer
  const [place, setPlace] = useState(null)   // punjab | islamabad | other
  const [first, setFirst] = useState('')
  const [src, setSrc] = useState(null)
  const [work, setWork] = useState('')       // what is being done while the person waits
  const [connect, setConnect] = useState(null)
  const end = useRef(null); const toast = useToast(); const nav = useNavigate()
  useEffect(() => { const box = end.current?.closest('.chat-scroll'); if (!box) return
    const last = msgs[msgs.length - 1], mine = box.querySelectorAll('.msg-u')   // a long answer opens at its question, not at its end
    const top = last?.secs && mine.length ? box.scrollTop + mine[mine.length - 1].getBoundingClientRect().top - box.getBoundingClientRect().top - 12 : box.scrollHeight
    box.scrollTo({ top, behavior: 'smooth' }) }, [msgs, phase])
  // only this account's conversations
  useEffect(() => {
    api.get('/ai/sessions?limit=30').then(r => Promise.all(r.items.map(x => api.get(`/ai/sessions/${x.id}`)))).then(full => {
      full.forEach(x => { server.current[x.id] = { sid: x.id, ids: x.messages.map(m => m.id) } })
      setConvs(full.map(fromServer))
    }).catch(e => toast(e.message, 'error'))
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  // push new messages of the open conversation, then its title / mode / state
  useEffect(() => {
    if (!activeId || syncing.current) return
    const c = convs.find(x => x.id === activeId); if (!c || phase === 'typing') return
    const rec = server.current[c.id]
    if (rec && rec.ids.length >= c.msgs.length && rec.title === c.title && rec.state === JSON.stringify([c.mode, c.area, c.first, c.place, c.phase])) return
    syncing.current = true
    ;(async () => {
      let r = server.current[c.id]
      if (!r) { const created = await api.post('/ai/sessions', { mode: c.mode || 'agent' }); r = server.current[c.id] = { sid: created.id, ids: [] } }
      for (const m of c.msgs.slice(r.ids.length)) {
        const saved = await api.post(`/ai/sessions/${r.sid}/messages`, toServer(m)); r.ids.push(saved.id)
      }
      await api.patch(`/ai/sessions/${r.sid}`, { title: c.title.slice(0, 120), mode: c.mode || 'agent', legalArea: c.area || undefined, uiState: { area: c.area, first: c.first, place: c.place, phase: c.phase } })
      r.title = c.title; r.state = JSON.stringify([c.mode, c.area, c.first, c.place, c.phase])
    })().catch(e => toast(`Could not save this conversation: ${e.message}`, 'error')).finally(() => { syncing.current = false; setKick(k => k + 1) })
  }, [convs, activeId, phase, kick])
  const vote = (i, helpful) => { const id = server.current[activeId]?.ids[i]; if (id) api.post(`/ai/messages/${id}/feedback`, { helpful }).catch(() => {}) }
  // save the current conversation whenever it changes (not while the assistant is still typing)
  useEffect(() => {
    if (skipSave.current) { skipSave.current = false; return }
    if (!msgs.length || phase === 'typing') return
    const id = activeId || 'c-' + Date.now()
    if (!activeId) setActiveId(id)
    const msgsClean = msgs.map(({ instant, ...m }) => m)
    setConvs(cs => { const ex = cs.find(c => c.id === id); return [{ id, title: ex?.renamed ? ex.title : titleOf(msgs), renamed: ex?.renamed, at: Date.now(), mode, area, first, place, phase, msgs: msgsClean }, ...cs.filter(c => c.id !== id)] })
  }, [msgs, phase])
  const openConv = c => {
    setHistOpen(false)
    if (c.id === activeId) return
    if (phase === 'typing') return toast('Please wait for the current answer to finish', 'info')
    skipSave.current = true
    setMsgs(c.msgs.map(m => ({ ...m, instant: true }))); setPhase(c.phase === 'place' ? 'place' : 'idle'); setFirst(c.first || ''); setMode(c.mode || 'agent'); setArea(c.area || null); setPlace(c.place || null); setActiveId(c.id)
  }
  const renameConv = (id, title) => setConvs(cs => cs.map(c => c.id === id ? { ...c, title, renamed: true } : c))
  const removeConv = async c => {
    if (server.current[c.id]) { try { await api.del(`/ai/sessions/${server.current[c.id].sid}`) } catch (e) { toast(e.message, 'error'); return } delete server.current[c.id] }
    setConvs(cs => cs.filter(x => x.id !== c.id))
    if (c.id === activeId) { skipSave.current = true; setMsgs([]); setPhase('idle'); setArea(null); setPlace(null); setFirst(''); setMode('agent'); setActiveId(null) }
    toast('Conversation deleted', 'info')
  }
  const problem = first.trim()
  const say = msg => setMsgs(m => [...m, { r: 'a', mode, ...msg }])
  const switchMode = (m) => { if (m === mode) return; setMode(m); toast(m === 'agent' ? 'Agent mode: I find the sections and suggest verified lawyers' : 'Chat mode: I show only the sections, without lawyers', 'info') }
  const fail = e => { setPhase('idle'); say({ k: 'n', t: `I could not search the laws just now. ${e.message}` }) }
  // the server searches the verified laws; the province matters, so it is asked once when it is not clear
  const search = async (q, where) => {
    setPhase('typing'); setWork('Searching the verified laws…')
    try {
      const res = await api.post('/ai/ask', { question: q.slice(0, 2000), place: where || null })
      const here = res.place || where
      if (res.place) setPlace(res.place)
      if (res.status === 'found' && !here && res.area !== 'general') { say({ k: 'p', t: 'Where is the property, or where do you live? Some laws are different in each province.' }); setPhase('place'); return }
      if (res.status === 'found') {
        let words
        if (res.canExplain) {   // the quoted sections are the answer even when this extra step fails
          setWork('Writing it in simple words…')
          words = await api.post('/ai/explain', { question: q.slice(0, 2000), sections: res.sections.map(x => ({ sourceId: x.sourceId, sectionNo: x.sectionNo })), language: ROMAN.test(q) ? 'ur' : 'en' }).then(x => x.sentences, () => [])
        }
        setArea(res.area === 'general' ? null : res.area); say({ k: 'l', ...(words?.length ? { words } : {}), secs: res.sections, steps: res.steps, area: res.area, place: here, urgent: res.urgent }) }
      else say({ k: 'n', t: NOTHING[res.status], urgent: res.urgent })
      setPhase('idle')
    } catch (e) { fail(e) }
  }
  const send = async (t) => {
    if (phase === 'typing') return
    if (file) {   // the file goes to My Documents (private); the server reads its text and finds the sections
      const f = file, blob = fileRef.current
      setPhase('typing'); setWork('Saving and reading your document…')
      let docId
      try { docId = (await api.upload('/documents', blob, { purpose: 'ai_analysis' })).id } catch (e) { setPhase('idle'); toast(e.message, 'error'); return }
      fileRef.current = null; setFile(null); setText('')
      setMsgs(m => [...m, { r: 'u', t: t.trim() || 'Please check this document.', file: f, docId }])
      try {
        let res = await api.post('/ai/match-document', { documentId: docId, place: place || null }), ocr = null
        if (res.status === 'no_text') {   // a photo or a scan: read it here in the browser
          setWork('Reading the text in the picture. This can take a minute…')
          const r = await readScan(blob, n => setWork(`Reading the text in the picture… ${n}%`)).catch(() => null)
          if (r && r.confidence >= 55 && (r.text.match(/[A-Za-z]{3,}/g) || []).length >= 25) { ocr = { read: r.read, pages: r.pages }; res = await api.post('/ai/match-document', { documentId: docId, place: place || null, ocrText: r.text }) }
        }
        if (res.status === 'found') { setArea(res.area); say({ k: 'd', name: f, ...(ocr ? { ocr } : {}), secs: res.sections, area: res.area, place: place }) }
        else say({ k: 'n', t: res.status === 'no_text' ? `I saved ${f} in My Documents, but I could not read clear English text in it. Handwriting, Urdu script and blurred photos cannot be read. Type the main points here, or attach a clearer copy.` : res.status === 'empty' ? NOTHING.empty : `I read ${f}, but I did not find a section that clearly matches it. Tell me what the document is about.` })
        setPhase('idle')
      } catch (e) { fail(e) }
      return
    }
    const q = t.trim(); if (!q) return
    setMsgs(m => [...m, { r: 'u', t: q }]); setText('')
    const chosen = phase === 'place' && q.length < 60 && placeFrom(q)
    if (chosen) { setPlace(chosen); return search(first, chosen) }
    setFirst(q); search(q, place)
  }
  const newChat = () => {
    setHistOpen(false)
    if (!msgs.length) return toast('You are already in a new conversation', 'info')
    if (phase === 'typing') return toast('Please wait for the current answer to finish', 'info')
    skipSave.current = true
    setMsgs([]); setPhase('idle'); setArea(null); setPlace(null); setFirst(''); setMode('agent'); setActiveId(null)
    toast('New conversation started. The previous one is saved in your history.', 'info')
  }
  const empty = msgs.length === 0
  const found = [...new Map(msgs.flatMap(m => m.secs || []).map(x => [x.sourceId + x.sectionNo, x])).values()]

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
          <span className="muted mode-hint">{mode === 'agent' ? 'Finds the sections on your problem and suggests verified lawyers.' : 'Shows only the sections of law, without lawyers.'}</span>
        </div>
        <div className="chat-scroll" role="log" aria-live="polite" aria-label="Conversation with the AI assistant">
          {empty ? (
            <motion.div className="ai-welcome" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              <div className="ai-hello"><RobotArt size={160} /><div className="ai-bubble"><h1>Ask me about property or family law in Pakistan</h1></div></div>
              <div className="ai-chips">
                {EXAMPLES.map(x => <button key={x} className="ai-chip" onClick={() => send(x)}>{x}</button>)}
                <button className="ai-chip" onClick={() => nav('/user/lawyers')}>Find a lawyer near me</button>
              </div>
              <p className="ai-note">Property and family law only · Answers quote official Acts word for word · Attach a PDF or a clear photo with 📎 to find sections on the same subject</p>
            </motion.div>
          ) : msgs.map((m, i) => m.r === 'u' ? (
            <motion.div key={i} className="msg-u" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>{m.file && <div style={{ fontSize: 12, opacity: .85, marginBottom: 4, display: 'flex', gap: 6, alignItems: 'center' }}><FileText size={13} />{m.file}</div>}{m.t}</motion.div>
          ) : <motion.div key={i} initial={{ opacity: 0, y: m.instant ? 0 : 8 }} animate={{ opacity: 1, y: 0 }}>
            {m.secs ? <Answer m={m} onSrc={setSrc} onConnect={setConnect} nav={nav} toast={toast} onVote={v => vote(i, v)} problem={problem} />
              : <Note m={m}>{m.k === 'p' && phase === 'place' && i === msgs.length - 1 && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>{PLACES.map(([k, l]) => <button key={k} className="chip" onClick={() => send(l)}>{l}</button>)}</div>}</Note>}
          </motion.div>)}
          {phase === 'typing' && <div className="msg-a"><div className="who"><Logo size={22} />AI Legal Assistant</div><div className="ans-block ans-sum" style={{ display: 'inline-block' }}><span className="typing"><i /><i /><i /></span><span className="muted" style={{ fontSize: 12, marginLeft: 8 }}>{work}</span></div></div>}
          <div ref={end} />
        </div>
        <div className="composer">
          {file && <div className="badge info" style={{ marginBottom: 8 }}><FileText size={12} />{file}<button onClick={() => setFile(null)} aria-label="Remove attachment"><X size={12} /></button></div>}
          <div className="comp-box">
            <label className="icon-btn" style={{ cursor: 'pointer' }} title="Attach a document to find sections on the same subject" tabIndex={0} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), e.currentTarget.querySelector('input').click())}><Paperclip size={18} /><span className="sr-only">Attach a document</span><input type="file" hidden accept={ACCEPT} onChange={e => { const fl = e.target.files[0]; e.target.value = ''; if (!fl) return; const er = checkFile(fl); er ? toast(er, 'error') : (fileRef.current = fl, setFile(fl.name)) }} /></label>
            <textarea rows={1} maxLength={2000} value={text} placeholder={file ? 'Add a note about this document (optional)…' : phase === 'place' ? 'Type your province or city…' : 'Describe your problem…'} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text) } }} aria-label="Message" />
            <button type="button" className="send-round" onClick={() => send(text)} disabled={(!text.trim() && !file) || phase === 'typing'} aria-label="Send"><ArrowRight size={20} /></button>
          </div>
          <div className="lock" style={{ marginTop: 8, justifyContent: 'space-between' }}><span style={{ display: 'flex', gap: 6, alignItems: 'center' }}><ShieldCheck size={13} />Informational only. Does not replace advice from a qualified lawyer.</span><span className="muted" style={{ fontSize: 11.5 }}>Enter to send · Shift + Enter for a new line</span></div>
        </div>
      </section>
      <aside className="chat-side" style={{ borderLeft: '1px solid var(--line)', padding: 16, overflowY: 'auto', background: 'var(--surface-2)' }}>
        <div className="eyebrow" style={{ color: 'var(--text-2)', marginBottom: 8 }}>Area of law</div>
        <div className="card tight" style={{ marginBottom: 14, fontWeight: 700 }}>{AREA[area] || <span className="muted" style={{ fontSize: 12.5, fontWeight: 400 }}>Shown after your first question.</span>}</div>
        <div className="eyebrow" style={{ color: 'var(--text-2)', marginBottom: 8 }}>Where</div>
        <div className="card tight" style={{ marginBottom: 14 }}><select className="select" aria-label="Province or area" value={place || ''} onChange={e => setPlace(e.target.value || null)}><option value="">Not chosen</option>{PLACES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <p className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>Used for your next question.</p></div>
        <div className="eyebrow" style={{ color: 'var(--text-2)', marginBottom: 8 }}>Sections in this chat</div>
        <div className="card tight">{found.length === 0 ? <span className="muted" style={{ fontSize: 12.5 }}>Sections I quote will be listed here.</span>
          : found.map(x => <button key={x.sourceId + x.sectionNo} className="side-res" onClick={() => setSrc(x)} title={x.act}><span className="sec-no">§ {x.sectionNo}</span><span>{x.heading || x.act}</span></button>)}</div>
      </aside>
      <Drawer open={!!src} onClose={() => setSrc(null)} title="Section of the law">{src && <SectionText key={src.sourceId + src.sectionNo} x={src} />}</Drawer>
      <Drawer open={histOpen} onClose={() => setHistOpen(false)} title="Previous conversations">
        <Btn variant="primary" className="block" icon={Plus} onClick={newChat} style={{ marginBottom: 14 }}>New conversation</Btn>
        <HistList convs={convs} activeId={activeId} onOpen={openConv} onRename={renameConv} onDelete={setDelConv} />
      </Drawer>
      <Confirm open={!!delConv} onClose={() => setDelConv(null)} danger title="Delete this conversation?" body={`“${delConv?.title}” and its answers will be removed from your account. This cannot be undone.`} confirmLabel="Delete" onConfirm={() => removeConv(delConv)} />
      <ConsultFlow lawyer={connect} onClose={() => setConnect(null)} problem={problem} source="AI chat" />
    </div>
  )
}
