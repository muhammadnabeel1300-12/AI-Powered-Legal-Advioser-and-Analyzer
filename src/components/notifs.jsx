import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { NOTIFS } from '../data/mock'
import { useApiMode } from './session'
import { api, ago } from '../lib/api'

/* Notifications for the current portal, shared by the top-bar bell and the Notifications page.
   With the API: stored in MongoDB (notifications collection), per signed-in account.
   Demo mode (no back end): kept in localStorage so read/unread state survives a reload. */
const Ctx = createContext(null)
export const useNotifs = () => useContext(Ctx)
const key = p => `ala-notifs-${p}`
const load = p => { try { const v = JSON.parse(localStorage.getItem(key(p)) || 'null'); return Array.isArray(v) ? v : NOTIFS[p] || [] } catch { return NOTIFS[p] || [] } }

const CAT = { case_updates: 'Case updates', lawyer_responses: 'Lawyer responses', documents: 'Documents', requests: 'Requests', verification: 'Verification', system: 'System' }
const fromApi = n => ({ id: n.id, cat: CAT[n.category] || 'System', t: n.title, d: n.body || '', time: ago(n.createdAt), unread: !n.readAt, to: n.link })

export function NotifProvider({ portal, children }) {
  return useApiMode() ? <ApiNotifs>{children}</ApiNotifs> : <LocalNotifs portal={portal}>{children}</LocalNotifs>
}

function LocalNotifs({ portal, children }) {
  const [items, setItems] = useState(() => load(portal))
  useEffect(() => { setItems(load(portal)) }, [portal])
  useEffect(() => { try { localStorage.setItem(key(portal), JSON.stringify(items)) } catch { /* storage unavailable */ } }, [items, portal])
  const markRead = useCallback((id, unread = false) => setItems(x => x.map(n => n.id === id ? { ...n, unread } : n)), [])
  const markAll = useCallback(() => setItems(x => x.map(n => ({ ...n, unread: false }))), [])
  const remove = useCallback(id => setItems(x => x.filter(n => n.id !== id)), [])
  const restore = useCallback(list => setItems(list), [])
  const unread = items.filter(n => n.unread).length
  return <Ctx.Provider value={{ items, unread, markRead, markAll, remove, restore }}>{children}</Ctx.Provider>
}

function ApiNotifs({ children }) {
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
    setItems(list)
  }, [])
  const unread = items.filter(n => n.unread).length
  return <Ctx.Provider value={{ items, unread, markRead, markAll, remove, restore, refresh }}>{children}</Ctx.Provider>
}
