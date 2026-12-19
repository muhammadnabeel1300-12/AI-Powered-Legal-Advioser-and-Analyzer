import { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react'
import { useToast } from './ui'
import { LAWYERS } from '../data/mock'
import { useApiMode, useSession } from './session'
import { api, ago } from '../lib/api'
import { toCard } from './directory'

/* Consultation requests shared by the AI chat, Find a Lawyer and Messages.
   Status flow: Pending -> Accepted (or Declined / Cancelled).
   Chat and document sharing are only possible once a request is Accepted.
   API mode: conversations + messages collections (the lawyer really accepts from the lawyer portal).
   Demo mode: localStorage, and the lawyer's acceptance is simulated after a few seconds. */
const Ctx = createContext(null)
export const useConsults = () => useContext(Ctx)
const byName = n => LAWYERS.find(l => l.name === n) || LAWYERS[0]

const SEED = [
  { id: 'CON-301', lawyer: byName('Adv. Daniyal Qureshi'), problem: 'My landlord gave me a verbal notice to vacate my shop within a week. I have a written agreement and my rent is paid.', caseId: 'PK-2041', source: 'AI chat', status: 'Accepted', when: '2 days ago',
    shared: ['Case summary', 'AI guidance with sources'],
    thread: [{ w: 'L', t: 'Assalam o Alaikum. I have read your summary and the sections the assistant found.' }, { w: 'U', t: 'Thank you. What should I do first?' }, { w: 'L', t: 'Please share your rent agreement here so I can check the notice clause.' }] },
  { id: 'CON-302', lawyer: byName('Adv. Sana Imtiaz'), problem: 'I want to know how to file for khula and recover my dower.', caseId: 'PK-2036', source: 'Find a Lawyer', status: 'Pending', when: 'Today', shared: ['Case summary'], thread: [] },
]

// Shared between the citizen and lawyer portals on this device (prototype stand-in for the back end)
const KEY = 'ala-consults'
export const DEMO_LAWYER = 'Adv. Sana Imtiaz'   // the lawyer account used in the lawyer portal demo
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return Array.isArray(v) ? v : SEED } catch { return SEED } }

export function ConsultProvider({ children }) {
  return useApiMode() ? <ApiConsults>{children}</ApiConsults> : <LocalConsults>{children}</LocalConsults>
}

function LocalConsults({ children }) {
  const [list, setList] = useState(load)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* storage unavailable */ } }, [list])
  useEffect(() => { const h = e => { if (e.key === KEY) setList(load()) }; window.addEventListener('storage', h); return () => window.removeEventListener('storage', h) }, [])
  const toast = useToast()
  const timers = useRef([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const update = useCallback((id, patch) => setList(l => l.map(c => c.id === id ? { ...c, ...(typeof patch === 'function' ? patch(c) : patch) } : c)), [])
  const accept = useCallback(id => {
    setList(l => l.map(c => {
      if (c.id !== id || c.status !== 'Pending') return c
      toast(`${c.lawyer.name} accepted your request. You can now chat and share documents.`, 'success')
      return { ...c, status: 'Accepted', thread: [{ w: 'L', t: `Assalam o Alaikum. I have accepted your request and read your summary. You can share any documents here.` }] }
    }))
  }, [toast])
  const request = useCallback(({ lawyer, problem, caseId, source, shared, mode, time }) => {
    const id = 'CON-' + (303 + Math.floor(Math.random() * 600))
    setList(l => [{ id, lawyer, problem, caseId, source, shared, mode, time, status: 'Pending', when: 'Just now', thread: [] }, ...l])
    if (lawyer.name !== DEMO_LAWYER) timers.current.push(setTimeout(() => accept(id), 8000))  // the demo lawyer answers from the lawyer portal
    return id
  }, [accept])
  const cancel = useCallback(id => update(id, { status: 'Cancelled' }), [update])
  const decline = useCallback((id, reason) => update(id, { status: 'Declined', reason }), [update])
  const reply = useCallback((id, t, file) => update(id, c => ({ thread: [...c.thread, { w: 'L', t, ...(file ? { file } : {}) }] })), [update])
  const send = useCallback((id, msg) => update(id, c => ({ thread: [...c.thread, { w: 'U', t: msg.t, ...(msg.file ? { file: msg.file } : {}) }] })), [update])
  const active = lawyerId => list.find(c => c.lawyer.id === lawyerId && (c.status === 'Pending' || c.status === 'Accepted'))
  return <Ctx.Provider value={{ list, request, accept, cancel, decline, reply, send, active, live: false }}>{children}</Ctx.Provider>
}

const SHARE_TO_API = { 'Problem description and case summary': 'case_summary', 'Case summary': 'case_summary', 'AI guidance and the sections it found': 'ai_guidance',
  'AI guidance with sources': 'ai_guidance', 'My contact details': 'contact_details' }
const SHARE_LABEL = { case_summary: 'Case summary', ai_guidance: 'AI guidance with sources', documents: 'Documents', contact_details: 'Contact details' }
const SOURCE = { ai_chat: 'AI chat', find_lawyer: 'Find a Lawyer', profile: 'Lawyer profile' }
const cap = s => s.charAt(0).toUpperCase() + s.slice(1)

function fromApi(c, me) {
  return {
    id: c.id, lawyer: toCard(c.lawyer), client: c.citizenName, mine: c.lawyer?.userId === me?.id, problem: c.problem, caseId: c.caseNumber || null,
    source: SOURCE[c.source] || c.source, status: cap(c.status), when: ago(c.createdAt), createdAt: c.createdAt, reason: c.declineReason,
    shared: c.consent?.revokedAt ? [] : (c.consent?.sharedItems || []).map(k => SHARE_LABEL[k] || k), consentRevoked: !!c.consent?.revokedAt,
    thread: (c.messages || []).map(m => ({ w: m.senderId === c.citizenId ? 'U' : 'L', t: m.body || 'Shared a document privately', file: m.attachments?.[0]?.fileName,
      docId: m.attachments?.[0]?.documentId, at: m.createdAt })),
  }
}

function ApiConsults({ children }) {
  const { user } = useSession(); const toast = useToast()
  const [list, setList] = useState([])
  const refresh = useCallback(async () => {
    try {
      const r = await api.get('/conversations?limit=50')
      const full = await Promise.all(r.items.map(c => c.status === 'accepted' || c.status === 'closed' ? api.get(`/conversations/${c.id}`).catch(() => c) : c))
      setList(full.map(c => fromApi(c, user)))
    } catch { /* keep what we have */ }
  }, [user])
  useEffect(() => { refresh(); const t = setInterval(refresh, 10000); return () => clearInterval(t) }, [refresh])   // chats update without a reload
  const run = useCallback(async (p, ok) => { try { const r = await p; await refresh(); if (ok) toast(ok); return r } catch (e) { toast(e.message, 'error'); throw e } }, [refresh, toast])
  const request = useCallback(({ lawyer, problem, source, shared, mode, time }) => run(api.post('/conversations', {
    lawyerId: lawyer.id, problem, source: source === 'AI chat' ? 'ai_chat' : 'find_lawyer', preferredMode: mode === 'In person' ? 'in_person' : 'online',
    preferredTime: time, sharedItems: [...new Set((shared || []).map(s => SHARE_TO_API[s]).filter(Boolean))] })).then(r => r.id), [run])
  const accept = useCallback(id => run(api.post(`/conversations/${id}/accept`)), [run])
  const decline = useCallback((id, reason) => run(api.post(`/conversations/${id}/decline`, { reason })), [run])
  const cancel = useCallback(id => run(api.post(`/conversations/${id}/cancel`)), [run])
  const revoke = useCallback(id => run(api.post(`/conversations/${id}/consent/revoke`), 'You stopped sharing with this lawyer'), [run])
  // a message may carry a real file (fileObj): it is uploaded to My Documents first and then shared only in this chat
  const post = useCallback(async (id, t, fileObj) => {
    const documentIds = fileObj ? [(await api.upload('/documents', fileObj, { purpose: 'chat' })).id] : []
    return run(api.post(`/conversations/${id}/messages`, { body: fileObj && t === 'Shared a document privately' ? '' : t, documentIds }))
  }, [run])
  const send = useCallback((id, msg) => post(id, msg.t, msg.fileObj), [post])
  const reply = useCallback((id, t, _file, fileObj) => post(id, t, fileObj), [post])
  const active = lawyerId => list.find(c => c.lawyer?.id === lawyerId && (c.status === 'Pending' || c.status === 'Accepted'))
  return <Ctx.Provider value={{ list, request, accept, cancel, decline, reply, send, revoke, active, refresh, live: true }}>{children}</Ctx.Provider>
}
