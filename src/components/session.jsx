import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { ServerOff, RefreshCw } from 'lucide-react'
import { api, checkHealth, restoreSession, setOnSignedOut, setAccessToken, clearAccessToken } from '../lib/api'

/* Who is signed in. The app always works on the real API (FastAPI + MongoDB); there is no offline or demo copy.
   status: 'checking' (first load) | 'ready' (server answered) | 'offline' (server or database not reachable). */
const Ctx = createContext({ status: 'checking', user: null, env: null })
export const useSession = () => useContext(Ctx)

export function SessionProvider({ children }) {
  const [state, setState] = useState({ status: 'checking', user: null, env: null })
  const start = useCallback(async () => {
    setState(s => ({ ...s, status: 'checking' }))
    const h = await checkHealth()
    if (!h?.ok) { setState({ status: 'offline', user: null, env: null }); return }
    const r = await restoreSession()
    setState({ status: 'ready', user: r?.user || null, env: h.env })
  }, [])
  useEffect(() => { start() }, [start])
  const [slow, setSlow] = useState(false)
  useEffect(() => { setSlow(false); if (state.status !== 'checking') return; const t = setTimeout(() => setSlow(true), 4000); return () => clearTimeout(t) }, [state.status])
  // signed out elsewhere, suspended or expired: leave the portal instead of showing old data
  useEffect(() => { setOnSignedOut(() => setState(s => s.user ? { ...s, user: null } : s)) }, [])
  // a new session, or { ticket } when the account also asks for a code from the authenticator app
  const enter = r => {
    if (r.twoFactor) return { ticket: r.ticket }
    setAccessToken(r.accessToken)
    setState(s => ({ ...s, user: r.user, left: false }))
    return r.user
  }
  const login = useCallback(async (identifier, password, remember, admin = false) => {
    return enter(await api.post(admin ? '/auth/admin/login' : '/auth/login', { identifier, password, remember }))
  }, [])
  const loginCode = useCallback(async (ticket, code) => enter(await api.post('/auth/2fa/login', { ticket, code })), [])
  const loginGoogle = useCallback(async (credential, remember) => {
    return enter(await api.post('/auth/google', { credential, remember }))
  }, [])
  const logout = useCallback(async () => {
    try { await api.post('/auth/logout') }
    catch (e) { if (e.status !== 401) throw e }          // server not reached: the session is still open, so do not pretend it ended
    clearAccessToken()
    setState(s => ({ ...s, user: null, left: true }))
  }, [])
  const reload = useCallback(async () => { const u = await api.get('/auth/me'); setState(s => ({ ...s, user: u })); return u }, [])
  if (state.status === 'checking' && slow) return <Waking />
  if (state.status === 'offline') return <ServerDown retry={start} />
  return <Ctx.Provider value={{ ...state, login, loginCode, loginGoogle, logout, reload }}>{children}</Ctx.Provider>
}

// a sleeping server needs up to a minute
function Waking() {
  return (
    <main className="server-down" role="status">
      <span className="sd-ic"><RefreshCw size={34} className="spin" aria-hidden="true" /></span>
      <h1>Starting the service</h1>
      <p>The server was asleep. This can take up to a minute.</p>
    </main>
  )
}

// shown instead of the app when the API or MongoDB is not running
function ServerDown({ retry }) {
  return (
    <main className="server-down" role="alert">
      <span className="sd-ic"><ServerOff size={34} aria-hidden="true" /></span>
      <h1>The service is not available right now</h1>
      <p>We could not reach the server. Please try again in a moment. If you run this project yourself, start MongoDB and the API (<code>start-backend.bat</code>), then try again.</p>
      <button type="button" className="btn primary" onClick={retry}><RefreshCw size={16} aria-hidden="true" />Try again</button>
    </main>
  )
}

export const PORTAL_HOME = { user: '/user/dashboard', lawyer: '/lawyer/dashboard', admin: '/admin/dashboard' }
