import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { api, ago } from '../lib/api'

/* Notifications for the current portal, shared by the top-bar bell and the Notifications page.
   Stored in MongoDB (notifications collection), per signed-in account. */
const Ctx = createContext(null)
export const useNotifs = () => useContext(Ctx)
const CAT = { case_updates: 'Case updates', lawyer_responses: 'Lawyer responses', documents: 'Documents', requests: 'Requests', verification: 'Verification', system: 'System' }
const fromApi = n => ({ id: n.id, cat: CAT[n.category] || 'System', t: n.title, d: n.body || '', at: n.createdAt, time: ago(n.createdAt), unread: !n.readAt, to: n.link })

export function NotifProvider({ children }) {
  const [items, setItems] = useState([])
  const pending = useRef(new Map())          // deletes wait a few seconds so "Undo" can cancel them
  const refresh = useCallback(() => api.get('/notifications?limit=100').then(r => setItems(r.items.filter(n => !pending.current.has(n.id)).map(fromApi))).catch(() => {}), [])
  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 30000)    // new requests, replies and case updates appear without a reload
    const timers = pending.current
    return () => { clearInterval(t); timers.forEach((tm, id) => { clearTimeout(tm); api.del(`/notifications/${id}`).catch(() => {}) }) }
  }, [refresh])
  const markRead = useCallback((id, unread = false) => {
    setItems(x => x.map(n => n.id === id ? { ...n, unread } : n))
    api.post(`/notifications/${id}/${unread ? 'unread' : 'read'}`).catch(refresh)
  }, [refresh])
  const markAll = useCallback(() => { setItems(x => x.map(n => ({ ...n, unread: false }))); api.post('/notifications/read-all').catch(refresh) }, [refresh])
  const remove = useCallback(id => {
    setItems(x => x.filter(n => n.id !== id))
    pending.current.set(id, setTimeout(() => { pending.current.delete(id); api.del(`/notifications/${id}`).catch(refresh) }, 6000))
  }, [refresh])
  const restore = useCallback(list => {
    list.forEach(n => { const tm = pending.current.get(n.id); if (tm) { clearTimeout(tm); pending.current.delete(n.id) } })
    // put only the undone ones back; everything that arrived meanwhile stays
    setItems(x => [...x, ...list.filter(n => !x.some(y => y.id === n.id))].sort((a, b) => b.at.localeCompare(a.at)))
  }, [])
  const unread = items.filter(n => n.unread).length
  return <Ctx.Provider value={{ items, unread, markRead, markAll, remove, restore, refresh }}>{children}</Ctx.Provider>
}
