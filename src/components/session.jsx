import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { api, checkHealth, restoreSession, setAccessToken, clearAccessToken } from '../lib/api'

/* Who is signed in, and whether the real API is available.
   mode: 'checking' (first load) | 'api' (backend + MongoDB running) | 'demo' (no backend: the prototype's mock data). */
const Ctx = createContext({ mode: 'demo', user: null, env: null })
export const useSession = () => useContext(Ctx)
export const useApiMode = () => useContext(Ctx).mode === 'api'

export function SessionProvider({ children }) {
  const [state, setState] = useState({ mode: 'checking', user: null, env: null })
  useEffect(() => {
    let live = true
    ;(async () => {
      const h = await checkHealth()
      if (!h?.ok) { live && setState({ mode: 'demo', user: null, env: null }); return }
      const r = await restoreSession()
      live && setState({ mode: 'api', user: r?.user || null, env: h.env })
    })()
    return () => { live = false }
  }, [])
  const login = useCallback(async (identifier, password, remember) => {
    const r = await api.post('/auth/login', { identifier, password, remember })
    setAccessToken(r.accessToken)
    setState(s => ({ ...s, user: r.user }))
    return r.user
  }, [])
  const logout = useCallback(async () => {
    try { await api.post('/auth/logout') } catch { /* already signed out */ }
    clearAccessToken()
    setState(s => ({ ...s, user: null }))
  }, [])
  const reload = useCallback(async () => { const u = await api.get('/auth/me'); setState(s => ({ ...s, user: u })); return u }, [])
  return <Ctx.Provider value={{ ...state, login, logout, reload }}>{children}</Ctx.Provider>
}

export const PORTAL_HOME = { user: '/user/dashboard', lawyer: '/lawyer/dashboard', admin: '/admin/dashboard' }
