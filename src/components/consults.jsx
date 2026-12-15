import { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react'
import { useToast } from './ui'
import { LAWYERS } from '../data/mock'

/* Consultation requests shared by the AI chat, Find a Lawyer and Messages.
   Status flow: Pending -> Accepted (or Declined / Cancelled).
   Chat and document sharing are only possible once a request is Accepted.
   In this prototype the lawyer's acceptance is simulated after a few seconds. */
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
  const send = useCallback((id, msg) => update(id, c => ({ thread: [...c.thread, { w: 'U', ...msg }] })), [update])
  const active = lawyerId => list.find(c => c.lawyer.id === lawyerId && (c.status === 'Pending' || c.status === 'Accepted'))
  return <Ctx.Provider value={{ list, request, accept, cancel, decline, reply, send, active }}>{children}</Ctx.Provider>
}
