import { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo, useId, Children, cloneElement, isValidElement } from 'react'
import { motion, AnimatePresence, animate, useInView, useMotionValue, useSpring, useTransform } from 'framer-motion'
import { X, Check, AlertTriangle, Info, ChevronLeft, ChevronRight, ChevronDown, ArrowUp, ArrowDown, Search } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer } from 'recharts'

/* ---------- brand ---------- */
export function Logo({ size = 40, color = '#0B7F57', strokeWidth = 1.8 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-label="Scales of justice">
      <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
      <path d="M7 21h10" /><path d="M12 3v18" /><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
    </svg>
  )
}

const PALETTE = ['#075F41', '#2E7D5B', '#3B7A57', '#1F6F4A', '#2F855A', '#276749', '#22543D']
export function Avatar({ name = '?', size = 36 }) {
  const initials = name.replace(/^(Adv\.|Advocate|Mr\.|Ms\.|Dr\.)\s*/i, '').split(' ').filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase()
  const bg = PALETTE[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTE.length]
  return <div className="avatar" style={{ width: size, height: size, fontSize: size * 0.4, background: bg, boxShadow: 'inset 0 0 0 1px rgba(11,127,87,.25)' }} aria-label={name}>{initials}</div>
}

export const Badge = ({ tone = '', dot, children, icon: Icon }) => (
  <span className={`badge ${tone}`}>{dot && <i className="bd" />}{Icon && <Icon size={12} />}{children}</span>
)

const STATUS_TONE = {
  Active: 'success', Verified: 'success', Resolved: 'success', Completed: 'success', Accepted: 'success', Available: 'success', Analyzed: 'success', Indexed: 'success', Approved: 'success', Closed: '',
  Pending: 'warning', 'Pending Verification': 'warning', 'Under Review': 'warning', Submitted: 'info', New: 'info', Processing: 'info', 'Awaiting Review': 'warning', 'In Progress': 'info', 'Lawyer Assigned': 'gold', Scheduled: 'info',
  Inactive: '', Suspended: 'danger', Rejected: 'danger', Deleted: 'danger', Declined: 'danger', Failed: 'danger', Retired: '', 'Needs Attention': 'warning', Expired: 'danger',
}
export const Status = ({ s }) => <Badge tone={STATUS_TONE[s] ?? ''} dot>{s}</Badge>

export const Btn = ({ variant = 'ghost', size = '', icon: Icon, children, className = '', ...p }) => (
  <button className={`btn ${variant} ${size} ${className}`} {...p}>{Icon && <Icon size={size === 'sm' ? 14 : 16} />}{children}</button>
)

export function Switch({ on, onChange, label }) {
  return <button role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} />
}

/* ---------- counters & sparkline ---------- */
export function Counter({ value, decimals = 0, prefix = '', suffix = '', duration = 1.1 }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true })
  const [v, setV] = useState(0)
  useEffect(() => {
    if (!inView) return
    const c = animate(0, value, { duration, ease: 'easeOut', onUpdate: x => setV(x) })
    return () => c.stop()
  }, [inView, value, duration])
  return <span ref={ref} className="num">{prefix}{v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</span>
}

export function Spark({ data, color = '#0B7F57', h = 36 }) {
  const d = data.map((v, i) => ({ i, v }))
  const id = useMemo(() => 'sp' + Math.random().toString(36).slice(2, 8), [])
  return (
    <ResponsiveContainer width="100%" height={h}>
      <AreaChart data={d} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity={.12} /><stop offset="1" stopColor={color} stopOpacity={0} /></linearGradient></defs>
        <Area type="monotone" dataKey="v" stroke={color} strokeWidth={1.4} fill={`url(#${id})`} isAnimationActive animationDuration={900} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export const Trend = ({ pct }) => (
  <span className={`trend ${pct >= 0 ? 'up' : 'down'}`}>{pct >= 0 ? <ArrowUp size={12} /> : <ArrowDown size={12} />}{Math.abs(pct)}%</span>
)

/* ---------- toast ---------- */
const ToastCtx = createContext(() => { })
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const close = useCallback(id => setItems(x => x.filter(i => i.id !== id)), [])
  // push(message, type = 'success' | 'error' | 'info', { action: { label, run } })
  const push = useCallback((msg, type = 'success', opts = {}) => {
    const id = Math.random()
    setItems(x => [...x.slice(-3), { id, msg, type, action: opts.action }])
    setTimeout(() => close(id), opts.action ? 6500 : 4000)
  }, [close])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        <AnimatePresence>
          {items.map(t => (
            <motion.div key={t.id} className={`toast ${t.type}`} layout initial={{ opacity: 0, x: 40, scale: .96 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 40 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }}>
              {t.type === 'error' ? <AlertTriangle size={16} color="#E58C8C" /> : t.type === 'info' ? <Info size={16} color="#94E3CF" /> : <Check size={16} color="#6FD1A9" />}
              <span style={{ flex: 1 }}>{t.msg}</span>
              {t.action && <button className="toast-act" onClick={() => { t.action.run(); close(t.id) }}>{t.action.label}</button>}
              <button className="toast-x" aria-label="Dismiss notification" onClick={() => close(t.id)}><X size={14} /></button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  )
}

/* ---------- modal / drawer / confirm ---------- */
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])'
function useDialogFocus(open, ref, onClose) {
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement
    const t = setTimeout(() => { const el = ref.current?.querySelector('[data-autofocus]') || ref.current?.querySelector(FOCUSABLE); el?.focus() }, 40)
    const h = e => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll(FOCUSABLE)]; if (!f.length) return
        const first = f[0], last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    window.addEventListener('keydown', h)
    return () => { clearTimeout(t); window.removeEventListener('keydown', h); prev?.focus?.() }
  }, [open])
}
export function Modal({ open, onClose, children, wide, label }) {
  const ref = useRef(null)
  useDialogFocus(open, ref, onClose)
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={e => e.target === e.currentTarget && onClose()}>
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-label={label} className={`modal ${wide ? 'wide' : ''}`} initial={{ opacity: 0, scale: .94, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: .96 }} transition={{ duration: .2 }}>
            <button className="icon-btn modal-x" onClick={onClose} aria-label="Close dialog"><X size={18} /></button>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function Confirm({ open, onClose, onConfirm, title, body, confirmLabel = 'Confirm', danger, children }) {
  return (
    <Modal open={open} onClose={onClose} label={title}>
      <div className={`ico ${danger ? 'red' : 'gold'}`} style={{ marginBottom: 14, width: 44, height: 44, borderRadius: 14 }}>{danger ? <AlertTriangle size={20} /> : <Info size={20} />}</div>
      <h3>{title}</h3>
      <p className="muted sub" style={{ fontSize: 14 }}>{body}</p>
      {children}
      <div className="m-actions">
        <Btn onClick={onClose} data-autofocus>Cancel</Btn>
        <Btn variant={danger ? 'danger solid' : 'primary'} onClick={() => { onConfirm(); onClose() }}>{confirmLabel}</Btn>
      </div>
    </Modal>
  )
}

export function Drawer({ open, onClose, title, children }) {
  const ref = useRef(null)
  useDialogFocus(open, ref, onClose)
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="drawer-ov" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside ref={ref} className="drawer" role="dialog" aria-modal="true" aria-label={title} initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'tween', duration: .3, ease: [.4, 0, .2, 1] }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <span className="eyebrow">{title}</span>
              <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
            </div>
            {children}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}

/* ---------- tabs ---------- */
export function Tabs({ tabs, value, onChange, id = 'tabs' }) {
  return (
    <div className="tabs" role="tablist" aria-label="Sections">
      {tabs.map(t => {
        const k = t.key ?? t
        const on = value === k
        return (
          <button key={k} role="tab" aria-selected={on} tabIndex={on ? 0 : -1} className={`tab ${on ? 'on' : ''}`} onClick={() => onChange(k)}
            onKeyDown={e => { const keys = tabs.map(x => x.key ?? x); const i = keys.indexOf(k); const n = e.key === 'ArrowRight' ? keys[(i + 1) % keys.length] : e.key === 'ArrowLeft' ? keys[(i - 1 + keys.length) % keys.length] : null; if (n != null) { e.preventDefault(); const list = e.currentTarget.parentElement; onChange(n); setTimeout(() => list?.querySelector('[aria-selected=true]')?.focus(), 0) } }}>
            {t.label ?? t}{t.count != null && <span className="cnt">{t.count}</span>}
            {on && <motion.span layoutId={`${id}-ul`} className="tl" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          </button>
        )
      })}
    </div>
  )
}
export function Seg({ options, value, onChange }) {
  return <div className="seg">{options.map(o => <button key={o} aria-pressed={value === o} className={value === o ? 'on' : ''} onClick={() => onChange(o)}>{o}</button>)}</div>
}

/* ---------- table ---------- */
export function useTable(rows, { searchKeys = [], pageSize = 6 } = {}) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState({ key: null, dir: 1 })
  const [page, setPage] = useState(1)
  const filtered = useMemo(() => {
    let r = rows
    if (q) r = r.filter(x => searchKeys.some(k => String(x[k]).toLowerCase().includes(q.toLowerCase())))
    if (sort.key) r = [...r].sort((a, b) => (a[sort.key] > b[sort.key] ? 1 : -1) * sort.dir)
    return r
  }, [rows, q, sort, searchKeys.join()])
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const cur = Math.min(page, pages)
  const view = filtered.slice((cur - 1) * pageSize, cur * pageSize)
  return { q, setQ: v => { setQ(v); setPage(1) }, sort, toggleSort: k => setSort(s => ({ key: k, dir: s.key === k ? -s.dir : 1 })), page: cur, setPage, pages, view, total: filtered.length, pageSize }
}
export function SearchBox({ value, onChange, placeholder = 'Search…', width = 280 }) {
  return <div className="search" style={{ width, maxWidth: '100%' }}><Search size={16} aria-hidden="true" /><input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></div>
}
export function Th({ t, k, children }) {
  return <th className={k ? 'sortable' : ''} onClick={k ? () => t.toggleSort(k) : undefined}>{children}{t && k && t.sort.key === k && (t.sort.dir > 0 ? ' ↑' : ' ↓')}</th>
}
export function Pager({ t }) {
  const from = t.total === 0 ? 0 : (t.page - 1) * t.pageSize + 1
  return (
    <div className="pager">
      <span>Showing {from}–{Math.min(t.page * t.pageSize, t.total)} of {t.total}</span>
      <div className="pg">
        <button disabled={t.page === 1} onClick={() => t.setPage(t.page - 1)} aria-label="Previous"><ChevronLeft size={15} /></button>
        {Array.from({ length: t.pages }, (_, i) => <button key={i} className={t.page === i + 1 ? 'on' : ''} onClick={() => t.setPage(i + 1)}>{i + 1}</button>)}
        <button disabled={t.page === t.pages} onClick={() => t.setPage(t.page + 1)} aria-label="Next"><ChevronRight size={15} /></button>
      </div>
    </div>
  )
}
// disabled: the action exists but the signed-in admin may not use it (the reason is shown on hover and read out)
export function RowAction({ icon: Icon, label, tone = '', onClick, disabled, reason }) {
  const tip = disabled && reason ? `${label}: ${reason}` : label
  return <button className={`ra ${tone}`} onClick={disabled ? undefined : onClick} aria-label={tip} title={tip} aria-disabled={disabled || undefined} disabled={disabled}><Icon size={16} /></button>
}

/* ---------- misc ---------- */
export function Skeleton({ h = 16, w = '100%', r = 8, style }) { return <div className="skel" style={{ height: h, width: w, borderRadius: r, ...style }} /> }
export function useLoading(ms = 650) {
  const [l, setL] = useState(true)
  useEffect(() => { const t = setTimeout(() => setL(false), ms); return () => clearTimeout(t) }, [ms])
  return l
}
export function PageSkeleton() {
  return <div style={{ display: 'grid', gap: 16 }}><Skeleton h={44} w="40%" /><div className="grid g4">{[0, 1, 2, 3].map(i => <Skeleton key={i} h={110} r={18} />)}</div><Skeleton h={300} r={18} /></div>
}

export function Expand({ title, icon: Icon, children, defaultOpen = false, right }) {
  const [o, setO] = useState(defaultOpen)
  return (
    <div className="expand">
      <button type="button" className="expand-h" onClick={() => setO(!o)} aria-expanded={o}>
        <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>{Icon && <Icon size={16} color="var(--gold)" />}{title}</span>
        <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>{right}<motion.span animate={{ rotate: o ? 180 : 0 }}><ChevronDown size={16} /></motion.span></span>
      </button>
      <AnimatePresence initial={false}>
        {o && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: .25 }} style={{ overflow: 'hidden' }}><div style={{ padding: '0 16px 16px' }}>{children}</div></motion.div>}
      </AnimatePresence>
    </div>
  )
}

export function PageHeader({ eyebrow, title, desc, children }) {
  useEffect(() => { if (typeof title === 'string') document.title = `${title} · AI Legal Advisor and Analyzer` }, [title])
  const seg = (typeof window !== 'undefined' ? window.location.pathname.split('/')[1] : '') || ''
  const label = { admin: 'Admin Portal', user: 'Citizen Portal', lawyer: 'Lawyer Portal' }[seg] || 'AI Legal Intelligence'
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <header className="ph-wrap">
      <div className="mast"><span>AI Legal Intelligence · {label}</span><span>{date}</span></div>
      <div className="ph">
        <div className="grow">{eyebrow && <div className="eyebrow" style={{ marginBottom: 10 }}>{eyebrow}</div>}<h1>{title}</h1>{desc && <p>{desc}</p>}</div>
        {children && <div className="actions">{children}</div>}
      </div>
    </header>
  )
}

export function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return <div className="ct"><b>{label ?? payload[0].payload?.name}</b>{payload.map((p, i) => <div key={i}><i style={{ background: p.color || p.payload?.fill }} />{p.name}: <b style={{ display: 'inline', margin: 0 }} className="num">{typeof p.value === 'number' ? p.value.toLocaleString() : p.value}</b></div>)}</div>
}
export const Legend = ({ items }) => <div className="legend">{items.map(([c, l]) => <span key={l}><i style={{ background: c }} />{l}</span>)}</div>

function linkInput(node, id, describedBy, invalid, required) {
  if (!isValidElement(node)) return node
  const tag = typeof node.type === 'string' ? node.type : ''
  if (['input', 'select', 'textarea'].includes(tag) && node.props.type !== 'checkbox') {
    return cloneElement(node, { id: node.props.id || id, 'aria-describedby': describedBy, 'aria-invalid': invalid || undefined, 'aria-required': required || undefined })
  }
  if (typeof node.type === 'function' && node.props.fieldControl) {
    return cloneElement(node, { id, 'aria-describedby': describedBy, 'aria-invalid': invalid || undefined, 'aria-required': required || undefined })
  }
  if (node.props?.children) {
    let done = false
    const kids = Children.map(node.props.children, c => { if (done) return c; const r = linkInput(c, id, describedBy, invalid, required); if (r !== c) done = true; return r })
    return cloneElement(node, {}, kids)
  }
  return node
}
// Field: visible label tied to its control, optional hint, and an error message read out by screen readers
export function Field({ label, hint, error, required, children }) {
  const id = useId()
  const hid = hint ? id + '-h' : undefined, eid = error ? id + '-e' : undefined
  const desc = [eid, hid].filter(Boolean).join(' ') || undefined
  return <div className={`field ${error ? 'has-err' : ''}`}><label htmlFor={id} className={required ? 'req-l' : undefined}>{label}</label>
    {Children.map(children, c => linkInput(c, id, desc, !!error, required))}
    {error && <span className="err" id={eid} role="alert"><AlertTriangle size={13} />{error}</span>}
    {hint && <span className="hint" id={hid}>{hint}</span>}</div>
}

/* ---------- user preferences (accessibility) ---------- */
const PREF_KEY = 'ala-prefs'
export function readPrefs() { try { return { text: 'md', motion: false, contrast: false, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') } } catch { return { text: 'md', motion: false, contrast: false } } }
export function applyPrefs(p) {
  const d = document.documentElement
  d.dataset.text = p.text; d.dataset.reduceMotion = p.motion ? '1' : '0'; d.dataset.contrast = p.contrast ? '1' : '0'
}
export function savePrefs(p) { try { localStorage.setItem(PREF_KEY, JSON.stringify(p)) } catch { /* storage unavailable */ } applyPrefs(p) }

/* ---------- original illustrations ---------- */
export function Illustration({ kind = 'scales', size = 120 }) {
  const common = { width: size, height: size, viewBox: '0 0 120 120', fill: 'none' }
  const g = '#0B7F57', n = '#075F41', b = '#E0A526'
  const P = {
    scales: <><path d="M60 24v66M38 90h44" stroke={n} strokeWidth="3" strokeLinecap="round" /><path d="M30 38h60" stroke={n} strokeWidth="3" strokeLinecap="round" /><path d="M34 40l-12 24a12 12 0 0024 0L34 40zM86 40l-12 24a12 12 0 0024 0L86 40z" fill={g} fillOpacity=".25" stroke={g} strokeWidth="2.5" strokeLinejoin="round" /><circle cx="60" cy="22" r="4" fill={g} /></>,
    doc: <><rect x="34" y="22" width="44" height="58" rx="6" fill="#fff" stroke={n} strokeWidth="2.5" /><path d="M42 36h28M42 46h28M42 56h18" stroke={b} strokeWidth="2.5" strokeLinecap="round" /><circle cx="76" cy="76" r="14" fill={g} fillOpacity=".25" stroke={g} strokeWidth="2.5" /><path d="M86 86l10 10" stroke={g} strokeWidth="4" strokeLinecap="round" /></>,
    people: <><circle cx="60" cy="46" r="13" fill="#fff" stroke={n} strokeWidth="2.5" /><path d="M36 86c2-16 12-22 24-22s22 6 24 22" stroke={n} strokeWidth="2.5" strokeLinecap="round" /><circle cx="86" cy="40" r="10" fill={g} fillOpacity=".25" stroke={g} strokeWidth="2.5" /><path d="M82 40l3 3 5-6" stroke={g} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></>,
    folder: <><path d="M30 44a6 6 0 016-6h16l6 8h26a6 6 0 016 6v28a6 6 0 01-6 6H36a6 6 0 01-6-6V44z" fill="#fff" stroke={n} strokeWidth="2.5" strokeLinejoin="round" /><path d="M30 56h60" stroke={g} strokeWidth="2.5" /></>,
    shield: <><path d="M60 24l28 10v22c0 18-12 30-28 38-16-8-28-20-28-38V34l28-10z" fill="#fff" stroke={n} strokeWidth="2.5" strokeLinejoin="round" /><path d="M48 60l9 9 16-18" stroke={g} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></>,
    bell: <><path d="M42 74V56a18 18 0 0136 0v18l6 6H36l6-6z" fill="#fff" stroke={n} strokeWidth="2.5" strokeLinejoin="round" /><path d="M54 86a6 6 0 0012 0" stroke={g} strokeWidth="2.5" strokeLinecap="round" /></>,
    ai: <><rect x="30" y="34" width="60" height="40" rx="12" fill="#fff" stroke={n} strokeWidth="2.5" /><path d="M46 74l-4 14 16-14" fill="#fff" stroke={n} strokeWidth="2.5" strokeLinejoin="round" /><path d="M60 44l3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7z" fill={g} /></>,
  }
  return <svg {...common} aria-hidden="true">{P[kind]}</svg>
}
export function Empty({ kind = 'folder', title, text, action }) {
  return <div className="empty"><Illustration kind={kind} size={110} /><h4>{title}</h4><p>{text}</p>{action}</div>
}

/* subtle Pakistan-inspired geometric pattern (original; abstract 8-point star lattice) */
export function Pattern({ opacity = .08, id = 'pat' }) {
  return (
    <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, opacity }} aria-hidden="true">
      <defs>
        <pattern id={id} width="56" height="56" patternUnits="userSpaceOnUse">
          <path d="M28 6l6 12 12-6-6 12 12 6-12 6 6 12-12-6-6 12-6-12-12 6 6-12-12-6 12-6-6-12 12 6z" fill="none" stroke="#0B7F57" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}

/* 3D tilt: perspective rotation + moving light glare that follows the pointer */
export function Tilt({ children, max = 7, className = '', style }) {
  const ref = useRef(null)
  const mx = useMotionValue(0.5), my = useMotionValue(0.5)
  const sx = useSpring(mx, { stiffness: 220, damping: 22 }), sy = useSpring(my, { stiffness: 220, damping: 22 })
  const rx = useTransform(sy, [0, 1], [max, -max]), ry = useTransform(sx, [0, 1], [-max, max])
  const glare = useTransform([sx, sy], ([x, y]) => `radial-gradient(420px circle at ${x * 100}% ${y * 100}%, rgba(255,244,214,.16), transparent 55%)`)
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const move = e => { if (reduced) return; const r = ref.current.getBoundingClientRect(); mx.set((e.clientX - r.left) / r.width); my.set((e.clientY - r.top) / r.height) }
  const leave = () => { mx.set(.5); my.set(.5) }
  return (
    <div style={{ perspective: 1000, ...style }} className={className}>
      <motion.div ref={ref} onMouseMove={move} onMouseLeave={leave} style={{ rotateX: reduced ? 0 : rx, rotateY: reduced ? 0 : ry, transformStyle: 'preserve-3d', position: 'relative', height: '100%' }}>
        {children}
        <motion.div aria-hidden style={{ position: 'absolute', inset: 0, background: glare, pointerEvents: 'none', borderRadius: 'inherit', mixBlendMode: 'soft-light' }} />
      </motion.div>
    </div>
  )
}
