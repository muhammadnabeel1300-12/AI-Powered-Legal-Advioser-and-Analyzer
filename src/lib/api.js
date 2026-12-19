/* Client for the MongoDB-backed API (backend/).
   - The access token lives only in memory (never localStorage), so a script injected into the page cannot read it later.
   - The refresh token is an httpOnly cookie the browser sends to /api/auth only; on reload we ask /api/auth/refresh for a new access token.
   - When the API is not running, the app falls back to its demo mode (mock data), so the prototype still works on its own. */

let access = null
let refreshing = null

export class ApiError extends Error {
  constructor(status, message, fields) { super(message); this.status = status; this.fields = fields || {} }
}

export const setAccessToken = t => { access = t }
export const clearAccessToken = () => { access = null }

async function refresh() {
  if (!refreshing) {
    refreshing = fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
      .then(async r => { if (!r.ok) { access = null; return null } const d = await r.json(); access = d.accessToken; return d })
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
  post: (p, body) => request(p, { method: 'POST', body: body ?? {} }),
  patch: (p, body) => request(p, { method: 'PATCH', body }),
  put: (p, body) => request(p, { method: 'PUT', body }),
  del: p => request(p, { method: 'DELETE' }),
  upload: (p, file, extra = {}) => { const f = new FormData(); f.append('file', file); Object.entries(extra).forEach(([k, v]) => v != null && f.append(k, v)); return request(p, { method: 'POST', form: f }) },
  blob: async p => (await request(p, { raw: true })).blob(),
}

// Is the API (and MongoDB behind it) up? Checked once per page load.
let health = null
// VITE_API_MODE=demo at build time skips the check (pure prototype build, e.g. for the old QA suites).
export function checkHealth() {
  if (import.meta.env.VITE_API_MODE === 'demo') return Promise.resolve(null)
  if (!health) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 2500)
    health = fetch('/api/health', { signal: ctl.signal }).then(r => r.ok ? r.json() : null).catch(() => null).finally(() => clearTimeout(t))
  }
  return health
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
export const day = iso => iso ? new Date(iso).toISOString().slice(0, 10) : ''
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
