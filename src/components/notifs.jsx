import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { NOTIFS } from '../data/mock'

/* Notifications for the current portal, shared by the top-bar bell and the Notifications page.
   Kept in localStorage so read/unread state survives a reload (prototype stand-in for the back end). */
const Ctx = createContext(null)
export const useNotifs = () => useContext(Ctx)
const key = p => `ala-notifs-${p}`
const load = p => { try { const v = JSON.parse(localStorage.getItem(key(p)) || 'null'); return Array.isArray(v) ? v : NOTIFS[p] || [] } catch { return NOTIFS[p] || [] } }

export function NotifProvider({ portal, children }) {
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
