import { useState, useEffect } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { CalendarDays, Clock, Video, MapPin, Wallet, TrendingUp, Hourglass, Star, Info } from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { LAWYERS } from '../../data/mock'
import { DEMO_LAWYER } from '../../components/consults'
import { PageHeader, Btn, Badge, Modal, Confirm, Tabs, Avatar, ChartTip, useToast, PageSkeleton } from '../../components/ui'
import { useApiMode } from '../../components/session'
import { api } from '../../lib/api'

// API appointment -> the row shape used on this page
const T = d => d.toLocaleTimeString('en-PK', { hour: 'numeric', minute: '2-digit' })
export const apptFromApi = a => {
  const d = new Date(a.scheduledAt), end = new Date(d.getTime() + a.durationMinutes * 60000)
  const upcoming = (a.status === 'requested' || a.status === 'confirmed') && end > new Date()
  return { id: a.id, mon: d.toLocaleString('en', { month: 'short' }), day: d.getDate(), date: d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
    title: a.status === 'requested' ? 'Requested meeting' : 'Client Meeting', client: a.citizenName || 'Client', lawyer: a.lawyerName, topic: a.notes || 'Consultation',
    time: `${T(d)} – ${T(end)}`, mode: a.mode === 'in_person' ? 'In person' : a.mode === 'phone' ? 'Phone' : 'Online',
    status: upcoming ? 'Upcoming' : a.status === 'cancelled' ? 'Cancelled' : a.status === 'no_show' ? 'No show' : 'Completed', raw: a.status }
}

/* ---------- sample data (prototype) ---------- */
export const APPOINTMENTS = [
  { id: 'AP-501', mon: 'Dec', day: 16, date: 'Wed, 16 Dec 2026', title: 'Client Meeting', client: 'Ayesha Malik', topic: 'Tenancy notice', time: '10:00 AM – 11:00 AM', mode: 'Online', status: 'Upcoming' },
  { id: 'AP-502', mon: 'Dec', day: 17, date: 'Thu, 17 Dec 2026', title: 'Case Review', client: 'Bilal Ahmed', topic: 'Khula petition', time: '12:30 PM – 1:00 PM', mode: 'In person', status: 'Upcoming' },
  { id: 'AP-503', mon: 'Dec', day: 19, date: 'Sat, 19 Dec 2026', title: 'Document Check', client: 'Hina Farooq', topic: 'Inheritance papers', time: '4:30 PM – 5:00 PM', mode: 'Online', status: 'Upcoming' },
  { id: 'AP-498', mon: 'Dec', day: 10, date: 'Thu, 10 Dec 2026', title: 'Client Meeting', client: 'Usman Ali', topic: 'Maintenance claim', time: '11:00 AM – 11:30 AM', mode: 'Online', status: 'Completed' },
  { id: 'AP-495', mon: 'Dec', day: 7, date: 'Mon, 7 Dec 2026', title: 'First Consultation', client: 'Sara Javed', topic: 'Rent increase', time: '3:00 PM – 3:30 PM', mode: 'In person', status: 'Completed' },
]
const PAYMENTS = [
  ['PAY-1208', 'Ayesha Malik', 'Tenancy notice', 25000, '12 Dec 2026', 'Paid'],
  ['PAY-1204', 'Bilal Ahmed', 'Khula petition', 60000, '09 Dec 2026', 'Pending'],
  ['PAY-1199', 'Usman Ali', 'Maintenance claim', 40000, '03 Dec 2026', 'Paid'],
  ['PAY-1187', 'Hina Farooq', 'Inheritance papers', 35000, '26 Nov 2026', 'Paid'],
  ['PAY-1175', 'Sara Javed', 'Rent increase', 15000, '18 Nov 2026', 'Paid'],
]
const MONTHLY = [['Jul', 180], ['Aug', 210], ['Sep', 195], ['Oct', 240], ['Nov', 230], ['Dec', 250]].map(([name, v]) => ({ name, earnings: v * 1000 }))
export const EARN_TOTAL = 'Rs 250K'
const rs = n => `Rs ${n.toLocaleString('en-PK')}`
const REVIEWS = [
  ['Ayesha Malik', 5, '12 Dec 2026', 'Explained my tenancy notice in simple words and replied quickly in chat.'],
  ['Usman Ali', 5, '05 Dec 2026', 'Very professional. Told me exactly which documents to bring.'],
  ['Sara Javed', 4, '28 Nov 2026', 'Helpful first consultation. The meeting started a little late.'],
  ['Kamran Shah', 5, '20 Nov 2026', 'Clear guidance on the khula process and the court steps.'],
  ['Nadia Hussain', 5, '11 Nov 2026', 'Kind and patient. I felt comfortable sharing my documents.'],
]
const DIST = [[5, 52], [4, 9], [3, 2], [2, 1], [1, 0]]   // adds up to the review count in the lawyer's mock profile

const Stars = ({ n, size = 15 }) => <span className="stars" role="img" aria-label={`${n} out of 5 stars`}>{[1, 2, 3, 4, 5].map(i => <Star key={i} size={size} fill={i <= n ? '#F2B01E' : 'none'} color={i <= n ? '#F2B01E' : '#C9D3CE'} aria-hidden="true" />)}</span>

/* ---------- Appointments ---------- */
export function Appointments() {
  const [q] = useSearchParams()
  const [tab, setTab] = useState('Upcoming')
  const apiMode = useApiMode()
  const [list, setList] = useState(apiMode ? [] : APPOINTMENTS)
  const [loading, setLoading] = useState(apiMode)
  const [open, setOpen] = useState(null)
  const [cancel, setCancel] = useState(null)
  const toast = useToast()
  const load = () => api.get('/appointments?limit=100').then(r => setList(r.items.map(apptFromApi))).catch(e => toast(e.message, 'error')).finally(() => setLoading(false))
  useEffect(() => { if (apiMode) load() }, [apiMode])
  const setStatus = async (a, status, msg) => {
    if (apiMode) { try { await api.patch(`/appointments/${a.id}`, { status }); await load() } catch (e) { toast(e.message, 'error'); return } }
    else setList(l => l.map(x => x.id === a.id ? { ...x, status: 'Cancelled' } : x))
    toast(msg)
  }
  useEffect(() => { const id = q.get('open'); if (id) setOpen(APPOINTMENTS.find(a => a.id === id) || null) }, [q])
  const shown = list.filter(a => tab === 'Upcoming' ? a.status === 'Upcoming' : a.status !== 'Upcoming')
  return (
    <>
      <PageHeader title="Appointments" desc="Meetings with clients whose consultation request you accepted." />
      <div className="card">
        <Tabs id="ap" value={tab} onChange={setTab} tabs={['Upcoming', 'Past']} />
        {loading && <PageSkeleton />}
        {!loading && shown.length === 0 && <p className="muted" style={{ padding: 20, textAlign: 'center' }}>No {tab.toLowerCase()} appointments.</p>}
        {shown.map(a => (
          <div key={a.id} className="appt-row bordered">
            <span className="date-chip"><small>{a.mon}</small><b>{a.day}</b></span>
            <div className="grow"><b>{a.title} · {a.client}</b><span><Clock size={13} aria-hidden="true" /> {a.time} · {a.mode === 'Online' ? <Video size={13} aria-hidden="true" /> : <MapPin size={13} aria-hidden="true" />} {a.mode} · {a.topic}</span></div>
            <Badge tone={a.status === 'Upcoming' ? 'success' : a.status === 'Cancelled' ? 'danger' : ''}>{a.status}</Badge>
            <Btn variant="primary" size="sm" onClick={() => setOpen(a)} aria-label={`View appointment with ${a.client}`}>View</Btn>
          </div>))}
      </div>
      <Modal open={!!open} onClose={() => setOpen(null)} label="Appointment details">
        {open && <><h3>{open.title}</h3>
          <dl className="kv" style={{ marginTop: 12 }}><dt>Client</dt><dd>{open.client}</dd><dt>Date</dt><dd>{open.date}</dd><dt>Time</dt><dd>{open.time}</dd><dt>Type</dt><dd>{open.mode}</dd><dt>Topic</dt><dd>{open.topic}</dd><dt>Status</dt><dd>{open.status}</dd></dl>
          <div className="m-actions">
            {open.raw === 'requested' && <Btn variant="success" onClick={() => { setStatus(open, 'confirmed', 'Appointment confirmed. The client was notified.'); setOpen(null) }}>Confirm</Btn>}
            {open.raw === 'confirmed' && open.status !== 'Upcoming' && <Btn onClick={() => { setStatus(open, 'completed', 'Marked as completed'); setOpen(null) }}>Mark completed</Btn>}
            {open.status === 'Upcoming' && <Btn variant="danger" onClick={() => { setCancel(open); setOpen(null) }}>Cancel appointment</Btn>}
            <Link to="/lawyer/messages" className="btn">Message client</Link>
            <Btn variant="primary" onClick={() => setOpen(null)} data-autofocus>Close</Btn>
          </div></>}
      </Modal>
      <Confirm open={!!cancel} onClose={() => setCancel(null)} danger title="Cancel this appointment?" confirmLabel="Cancel appointment"
        body={cancel && `${cancel.client} will be told that the ${cancel.date} meeting is cancelled.`}
        onConfirm={() => { setStatus(cancel, 'cancelled', 'Appointment cancelled. The client was notified.'); setCancel(null) }} />
    </>
  )
}

/* ---------- Earnings ---------- */
const PAY_LABEL = { succeeded: 'Paid', initiated: 'Pending', pending: 'Pending', failed: 'Failed', cancelled: 'Cancelled', refunded: 'Refunded', partially_refunded: 'Part refunded' }
export function Earnings() {
  const apiMode = useApiMode()
  const [rows, setRows] = useState(apiMode ? null : PAYMENTS)
  useEffect(() => {
    if (apiMode) api.get('/payments?limit=100').then(r => setRows(r.items.map(p => [p.reference, p.payerName || 'Client', p.purpose === 'appointment' ? 'Appointment' : 'Consultation',
      Math.round(p.amountMinor / 100), new Date(p.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), PAY_LABEL[p.status] || p.status, p.paidAt]))).catch(() => setRows([]))
  }, [apiMode])
  const PAYMENTS_ = rows || []
  const paid = PAYMENTS_.filter(p => p[5] === 'Paid').reduce((s, p) => s + p[3], 0)
  const pending = PAYMENTS_.filter(p => p[5] === 'Pending').reduce((s, p) => s + p[3], 0)
  const monthly = apiMode ? Object.values(PAYMENTS_.filter(p => p[5] === 'Paid' && p[6]).reduce((m, p) => { const k = new Date(p[6]).toLocaleString('en', { month: 'short' }); m[k] = m[k] || { name: k, earnings: 0 }; m[k].earnings += p[3]; return m }, {})) : MONTHLY
  const tiles = [[Wallet, apiMode ? rs(paid) : EARN_TOTAL, apiMode ? 'Received' : 'This month'], [TrendingUp, rs(paid), apiMode ? 'Paid through the gateway' : 'Received (last 5)'], [Hourglass, rs(pending), 'Pending']]
  if (!rows) return <PageSkeleton />
  return (
    <>
      <PageHeader title="Earnings" desc="Fees from your consultations." />
      <div className="callout" style={{ marginBottom: 16, fontSize: 13 }}><Info size={16} /><span>{apiMode ? 'Payments are recorded on the server. No payment gateway is connected yet, so a payment is never marked paid without the provider’s confirmation.' : 'Record only: clients pay your fee outside the platform. Online payment is not part of this prototype.'}</span></div>
      <div className="ref-tiles three" style={{ marginBottom: 18 }}>
        {tiles.map(([I, v, l]) => <div key={l} className="ref-tile stat"><span className="ti"><I size={26} /></span><b>{v}</b><small>{l}</small></div>)}
      </div>
      <div className="card" style={{ marginBottom: 18 }}>
        <h3 style={{ marginBottom: 10 }}>Monthly earnings</h3>
        <div style={{ height: 230 }} role="img" aria-label="Bar chart of monthly earnings from July to December">
          <ResponsiveContainer><BarChart data={monthly} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#EEF4F1" vertical={false} /><XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} /><YAxis tickLine={false} axisLine={false} fontSize={12} tickFormatter={v => `${v / 1000}K`} />
            <Tooltip content={<ChartTip />} /><Bar dataKey="earnings" name="Earnings (Rs)" fill="#0B7F57" radius={[8, 8, 0, 0]} />
          </BarChart></ResponsiveContainer>
        </div>
      </div>
      <div className="card">
        <h3 style={{ marginBottom: 10 }}>Recent payments</h3>
        <div className="table-wrap"><table className="table"><thead><tr><th>Payment</th><th>Client</th><th>Matter</th><th>Amount</th><th>Date</th><th>Status</th></tr></thead>
          <tbody>{PAYMENTS_.length === 0 && <tr><td colSpan={6} className="muted" style={{ textAlign: 'center', padding: 18 }}>No payments yet.</td></tr>}{PAYMENTS_.map(([id, c, m, a, d, s]) => <tr key={id}><td className="num">{id}</td><td>{c}</td><td>{m}</td><td className="num">{rs(a)}</td><td>{d}</td><td><Badge tone={s === 'Paid' ? 'success' : 'warning'}>{s}</Badge></td></tr>)}</tbody></table></div>
      </div>
    </>
  )
}

/* ---------- Reviews ---------- */
const ME = LAWYERS.find(l => l.name === DEMO_LAWYER) || { rating: 4.8 }
export function Reviews() {
  const apiMode = useApiMode()
  const [real, setReal] = useState(null)   // API mode: reviews in MongoDB for the signed-in lawyer
  useEffect(() => {
    if (apiMode) api.get('/reviews/me?limit=100').then(r => setReal(r.items)).catch(() => setReal([]))
  }, [apiMode])
  if (apiMode && !real) return <PageSkeleton />
  const REVIEWS_ = apiMode ? real.map(r => ['Client', r.rating, new Date(r.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), r.comment || 'No comment.', r.id]) : REVIEWS
  const DIST_ = apiMode ? [5, 4, 3, 2, 1].map(s => [s, real.filter(r => r.rating === s).length]) : DIST
  const total = DIST_.reduce((s, [, n]) => s + n, 0)
  const avg = apiMode ? (total ? Math.round(real.reduce((s, r) => s + r.rating, 0) / total * 10) / 10 : 0) : ME.rating
  return (
    <>
      <PageHeader title="Reviews" desc="What clients said after a completed consultation." />
      <div className="grid g-4-8">
        <div className="card rev-sum">
          <b className="big">{avg || '—'}</b><Stars n={Math.round(avg)} size={20} /><span className="muted">{total} review{total === 1 ? '' : 's'}</span>
          <div className="rev-dist">{DIST_.map(([s, n]) => <div key={s} className="rd"><span>{s}</span><Star size={13} fill="#F2B01E" color="#F2B01E" aria-hidden="true" /><div className="bar"><i style={{ width: `${total ? n / total * 100 : 0}%` }} /></div><span className="muted">{n}</span></div>)}</div>
        </div>
        <div className="card">
          {REVIEWS_.length === 0 && <p className="muted" style={{ fontSize: 13 }}>No reviews yet. Clients can review you after a consultation.</p>}
          {REVIEWS_.map(([n, s, d, t, id]) => (
            <div key={id || n} className="rev-row"><Avatar name={n} size={40} /><div className="grow"><div className="rev-top"><b>{n}</b><Stars n={s} /><time className="muted">{d}</time></div><p>{t}</p></div></div>))}
        </div>
      </div>
    </>
  )
}
