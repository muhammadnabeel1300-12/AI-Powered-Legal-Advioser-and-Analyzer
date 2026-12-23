/* Client for the MongoDB-backed API (backend/).
   - The access token lives only in memory (never localStorage), so a script injected into the page cannot read it later.
   - The refresh token is an httpOnly cookie the browser sends to /api/auth only; on reload we ask /api/auth/refresh for a new access token.
   - The app has no offline copy: when the API is not running it shows a "service not available" screen. */

let access = null
let onSignedOut = () => {}
export const setOnSignedOut = f => { onSignedOut = f }      // called when the server no longer accepts this session
let refreshing = null

export class ApiError extends Error {
  constructor(status, message, fields) { super(message); this.status = status; this.fields = fields || {} }
}

export const setAccessToken = t => { access = t }
export const clearAccessToken = () => { access = null }

// The refresh token works once, so two tabs must not use the same one: the browser lock makes them take turns.
const inTurn = f => navigator.locks ? navigator.locks.request('ala-refresh', f) : f()
async function refresh() {
  if (!refreshing) {
    refreshing = inTurn(() => fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' }))
      .then(async r => { if (!r.ok) { access = null; if (r.status === 401) onSignedOut(); return null } const d = await r.json(); access = d.accessToken; return d })
      .catch(() => null)
      .finally(() => { setTimeout(() => { refreshing = null }, 0) })
  }
  return refreshing
}
export const restoreSession = refresh

export async function request(path, { method = 'GET', body, form, retry = true, raw = false } = {}) {
  const headers = {}
  if (access) headers.Authorization = `Bearer ${access}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  let res
  try {
    res = await fetch(`/api${path}`, { method, headers, credentials: 'same-origin', body: form || (body !== undefined ? JSON.stringify(body) : undefined) })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.')
  }
  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    const ok = await refresh()
    if (ok) return request(path, { method, body, form, retry: false, raw })
  }
  if (raw && res.ok) return res
  if (res.status === 204) return null
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.detail || 'Something went wrong. Please try again.', data.fields)
  return data
}

export const api = {
  get: p => request(p),
  // every page of a list (the server sends at most 100 records at a time), without repeats if something was added meanwhile
  all: async path => {
    const url = n => `${path}${path.includes('?') ? '&' : '?'}limit=100&page=${n}`
    const first = await request(url(1)); const seen = new Map(first.items.map(x => [x.id, x]))
    for (let n = 2; n <= Math.min(first.pages, 50); n++) (await request(url(n))).items.forEach(x => seen.set(x.id, x))
    return { ...first, items: [...seen.values()] }
  },
  post: (p, body) => request(p, { method: 'POST', body: body ?? {} }),
  patch: (p, body) => request(p, { method: 'PATCH', body }),
  put: (p, body) => request(p, { method: 'PUT', body }),
  del: p => request(p, { method: 'DELETE' }),
  upload: (p, file, extra = {}) => { const f = new FormData(); f.append('file', file); Object.entries(extra).forEach(([k, v]) => v != null && f.append(k, v)); return request(p, { method: 'POST', form: f }) },
  blob: async p => (await request(p, { raw: true })).blob(),
}

// Is the API (and MongoDB behind it) up? Checked at start and by the "Try again" button.
// A free host puts an idle server to sleep and needs up to a minute to wake it, so a hosted site keeps asking for 75 s.
// An answer from our own API (JSON) is final; on this computer the first failure is final too.
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
export async function checkHealth() {
  const end = Date.now() + (LOCAL ? 5000 : 75000)
  for (;;) {
    try {
      const r = await fetch('/api/health', { signal: AbortSignal.timeout(Math.max(1000, end - Date.now())) })
      if ((r.headers.get('content-type') || '').includes('json')) return r.ok ? await r.json() : null
    } catch { /* not reached yet */ }
    if (LOCAL || Date.now() + 3000 >= end) return null
    await new Promise(ok => setTimeout(ok, 3000))
  }
}

// small helpers shared by pages
export const ago = iso => {
  if (!iso) return ''
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'Just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 172800) return 'Yesterday'
  if (s < 604800) return `${Math.floor(s / 86400)} days ago`
  return new Date(iso).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' })
}
export const day = iso => stamp(iso).slice(0, 10)          // local date, like every other time in the app
export const stamp = iso => { if (!iso) return ''; const d = new Date(iso), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}` }
export const sizeLabel = b => b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`
export const areaLabel = a => a === 'family' ? 'Family Law' : a === 'property' ? 'Property Disputes' : a
export const statusLabel = s => (s || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())

// name to greet someone by: the first word after titles and common prefixes ("Muhammad Ali" -> "Ali", "Adv. Sara Khan" -> "Sara")
const PREFIX = /^(adv\.?|advocate|mr\.?|mrs\.?|ms\.?|dr\.?|m\.|muhammad|mohammad|muhammed|mohammed|syed|sayed|hafiz|mian)$/i
export const firstName = full => {
  const w = (full || '').trim().split(/\s+/).filter(Boolean)
  return w.find(x => !PREFIX.test(x)) || w[w.length - 1] || ''
}
