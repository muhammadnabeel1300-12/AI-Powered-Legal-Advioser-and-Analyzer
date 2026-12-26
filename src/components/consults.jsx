import { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react'
import { useToast } from './ui'
import { useSession } from './session'
import { useNotifs } from './notifs'
import { api, ago } from '../lib/api'
import { toCard } from './directory'

/* Consultation requests shared by the AI chat, Find a Lawyer and Messages.
   Status flow: Pending -> Accepted (or Declined / Cancelled).
   Chat and document sharing are only possible once a request is Accepted.
   Stored in the conversations + messages collections; the lawyer accepts from the lawyer portal. */
const Ctx = createContext(null)
export const useConsults = () => useContext(Ctx)
// unread messages and, for a lawyer, requests that wait for an answer
export function WaitingCount({ className = 'sb-badge' }) {
  const n = useContext(Ctx)?.waiting
  return n ? <span className={className}>{n > 99 ? '99+' : n}<span className="sr-only"> new</span></span> : null
}
const SHARE_TO_API = { 'Problem description and case summary': 'case_summary', 'Case summary': 'case_summary', 'AI guidance and the sections it found': 'ai_guidance',
  'AI guidance with sources': 'ai_guidance', 'My contact details': 'contact_details' }
const SHARE_LABEL = { case_summary: 'Case summary', ai_guidance: 'AI guidance with sources', documents: 'Documents', contact_details: 'Contact details' }
const SOURCE = { ai_chat: 'AI chat', find_lawyer: 'Find a Lawyer', profile: 'Lawyer profile' }
const cap = s => s.charAt(0).toUpperCase() + s.slice(1)

function fromApi(c, me) {
  return {
    id: c.id, lawyer: toCard(c.lawyer), client: c.citizenName, clientId: c.citizenId, mine: c.lawyer?.userId === me?.id, problem: c.problem, caseId: c.caseNumber || null,
    source: SOURCE[c.source] || c.source, status: cap(c.status), when: ago(c.createdAt), createdAt: c.createdAt, reason: c.declineReason,
    shared: c.consent?.revokedAt ? [] : (c.consent?.sharedItems || []).map(k => SHARE_LABEL[k] || k), consentRevoked: !!c.consent?.revokedAt, reviewed: !!c.reviewed,
    unread: c.unread || 0, lastAt: c.lastMessageAt || c.createdAt, citizen: c.citizen || {}, mode: c.preferredMode, time: c.preferredTime,
    thread: (c.messages || []).map(m => ({ w: m.senderId === c.citizenId ? 'U' : 'L', t: m.body || 'Shared a document privately', file: m.attachments?.[0]?.fileName,
      docId: m.attachments?.[0]?.documentId, id: m.id, at: m.createdAt, own: m.senderId === me?.id, seen: !!c.seenAt && m.createdAt <= c.seenAt })),
  }
}

export function ConsultProvider({ children }) {
  const { user } = useSession(); const toast = useToast()
  const [list, setList] = useState([]); const [loading, setLoading] = useState(true)
  const [live, setLive] = useState(false); const turn = useRef({ asked: 0, shown: 0 }); const notifs = useNotifs()?.refresh
  const seen = useRef(new Map())       // full chats by id; read again only when the conversation changed
  const refresh = useCallback(async () => {
    const n = ++turn.current.asked
    try {
      const r = await api.all('/conversations')
      const full = await Promise.all(r.items.map(async c => {
        if (c.status !== 'accepted' && c.status !== 'closed') return c
        const old = seen.current.get(c.id)
        if (old?.updatedAt === c.updatedAt) return { ...c, messages: old.messages }
        const x = await api.get(`/conversations/${c.id}`).catch(() => null)
        if (x) seen.current.set(c.id, { updatedAt: c.updatedAt, messages: x.messages })
        return x || c
      }))
      if (n < turn.current.shown) return      // a newer answer is already on the page
      turn.current.shown = n; setList(full.map(c => fromApi(c, user)))
    } catch { /* keep what we have */ } finally { setLoading(false) }
  }, [user])
  useEffect(() => { refresh() }, [refresh])
  // new messages appear without a reload: every 3 seconds on the Messages page, otherwise every 10. The host has no permanent connections.
  useEffect(() => { const t = setInterval(() => document.hidden || refresh(), live ? 3000 : 10000); return () => clearInterval(t) }, [refresh, live])
  const markRead = useCallback(id => { setList(l => l.map(c => c.id === id ? { ...c, unread: 0 } : c)); return api.post(`/conversations/${id}/read`).then(() => notifs?.(), () => {}) }, [notifs])
  const run = useCallback(async (p, ok) => { try { const r = await p; await refresh(); if (ok) toast(ok); return r } catch (e) { toast(e.message, 'error'); throw e } }, [refresh, toast])
  const request = useCallback(({ lawyer, problem, source, shared, mode, time, caseId }) => run(api.post('/conversations', {
    lawyerId: lawyer.id, problem, caseId: caseId || null, source: source === 'AI chat' ? 'ai_chat' : 'find_lawyer', preferredMode: mode === 'In person' ? 'in_person' : 'online',
    preferredTime: time, sharedItems: [...new Set((shared || []).map(s => SHARE_TO_API[s]).filter(Boolean))] })).then(r => r.id), [run])
  const accept = useCallback(id => run(api.post(`/conversations/${id}/accept`)), [run])
  const decline = useCallback((id, reason) => run(api.post(`/conversations/${id}/decline`, { reason })), [run])
  const cancel = useCallback(id => run(api.post(`/conversations/${id}/cancel`)), [run])
  const revoke = useCallback(id => run(api.post(`/conversations/${id}/consent/revoke`), 'You stopped sharing with this lawyer'), [run])
  const grant = useCallback(id => run(api.post(`/conversations/${id}/consent/grant`), 'You are sharing with this lawyer again'), [run])
  const close = useCallback(id => run(api.post(`/conversations/${id}/close`)), [run])
  const review = useCallback((id, rating, comment) => run(api.post('/reviews', { conversationId: id, rating, comment }), 'Thank you. Your review was saved.'), [run])
  // a message may carry a real file (fileObj): it is uploaded to My Documents first and then shared only in this chat
  const post = useCallback(async (id, t, fileObj) => {
    const documentIds = fileObj ? [(await api.upload('/documents', fileObj, { purpose: 'chat' })).id] : []
    return run(api.post(`/conversations/${id}/messages`, { body: fileObj && t === 'Shared a document privately' ? '' : t, documentIds }))
  }, [run])
  const send = useCallback((id, msg) => post(id, msg.t, msg.fileObj), [post])
  const reply = useCallback((id, t, _file, fileObj) => post(id, t, fileObj), [post])
  const active = lawyerId => list.find(c => c.lawyer?.id === lawyerId && (c.status === 'Pending' || c.status === 'Accepted'))
  // the number next to Messages: unread messages, and for a lawyer the requests that wait for an answer
  const waiting = list.reduce((n, c) => n + c.unread + (c.mine && c.status === 'Pending' ? 1 : 0), 0)
  return <Ctx.Provider value={{ list, waiting, setLive, markRead, loading, request, accept, cancel, decline, reply, send, revoke, grant, close, review, active, refresh }}>{children}</Ctx.Provider>
}
