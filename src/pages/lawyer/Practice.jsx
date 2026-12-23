import { useState, useEffect } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { CalendarDays, Clock, Video, MapPin, Wallet, TrendingUp, Hourglass, Star, Info } from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { PageHeader, Btn, Badge, Modal, Confirm, Tabs, Avatar, ChartTip, useToast, PageSkeleton } from '../../components/ui'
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

const rs = n => `Rs ${n.toLocaleString('en-PK')}`
const Stars = ({ n, size = 15 }) => <span className="stars" role="img" aria-label={`${n} out of 5 stars`}>{[1, 2, 3, 4, 5].map(i => <Star key={i} size={size} fill={i <= n ? '#F2B01E' : 'none'} color={i <= n ? '#F2B01E' : '#C9D3CE'} aria-hidden="true" />)}</span>

/* ---------- Appointments ---------- */
export function Appointments() {
  const [q] = useSearchParams()
  const [tab, setTab] = useState('Upcoming')
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(null)
  const [cancel, setCancel] = useState(null)
  const toast = useToast()
  const load = () => api.all('/appointments').then(r => setList(r.items.map(apptFromApi))).catch(e => toast(e.message, 'error')).finally(() => setLoading(false))
  useEffect(() => { load() }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const setStatus = async (a, status, msg) => {
    try { await api.patch(`/appointments/${a.id}`, { status }); await load() } catch (e) { toast(e.message, 'error'); return }
    toast(msg)
  }
  useEffect(() => { const id = q.get('open'); if (id) setOpen(list.find(a => a.id === id) || null) }, [q, list])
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
  const [rows, setRows] = useState(null); const [err, setErr] = useState('')
  useEffect(() => {
    api.all('/payments').then(r => setRows(r.items.map(p => [p.reference, p.payerName || 'Client', p.purpose === 'appointment' ? 'Appointment' : 'Consultation',
      Math.round(p.amountMinor / 100), new Date(p.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), PAY_LABEL[p.status] || p.status, p.paidAt]))).catch(e => { setErr(e.message); setRows([]) })
  }, [])
  const PAYMENTS_ = rows || []
  const paid = PAYMENTS_.filter(p => p[5] === 'Paid').reduce((s, p) => s + p[3], 0)
  const pending = PAYMENTS_.filter(p => p[5] === 'Pending').reduce((s, p) => s + p[3], 0)
  const monthly = Object.values(PAYMENTS_.filter(p => p[5] === 'Paid' && p[6]).reduce((m, p) => { const k = new Date(p[6]).toLocaleString('en', { month: 'short' }); m[k] = m[k] || { name: k, earnings: 0 }; m[k].earnings += p[3]; return m }, {})).reverse()
  const tiles = [[Wallet, rs(paid), 'Received'], [TrendingUp, PAYMENTS_.length, 'Payments recorded'], [Hourglass, rs(pending), 'Pending']]
  if (!rows) return <PageSkeleton />
  return (
    <>
      <PageHeader title="Earnings" desc="Fees from your consultations." />
      <div className="callout" style={{ marginBottom: 16, fontSize: 13 }}><Info size={16} /><span>No online payment service is connected yet, so a payment is never marked paid without the provider’s confirmation.</span></div>
      {err && <div className="callout danger" role="alert" style={{ marginBottom: 16 }}>{err}</div>}
      <div className="ref-tiles three" style={{ marginBottom: 18 }}>
        {tiles.map(([I, v, l]) => <div key={l} className="ref-tile stat"><span className="ti"><I size={26} /></span><b>{v}</b><small>{l}</small></div>)}
      </div>
      <div className="card" style={{ marginBottom: 18 }}>
        <h3 style={{ marginBottom: 10 }}>Monthly earnings</h3>
        <div style={{ height: 230 }} role="img" aria-label="Bar chart of earnings per month">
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
export function Reviews() {
  const [real, setReal] = useState(null); const [err, setErr] = useState('')
  useEffect(() => {
    api.all('/reviews/me').then(r => setReal(r.items)).catch(e => { setErr(e.message); setReal([]) })
  }, [])
  if (!real) return <PageSkeleton />
  const REVIEWS_ = real.map(r => ['Client', r.rating, new Date(r.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), r.comment || 'No comment.', r.id])
  const DIST_ = [5, 4, 3, 2, 1].map(s => [s, real.filter(r => r.rating === s).length])
  const total = DIST_.reduce((s, [, n]) => s + n, 0)
  const avg = total ? Math.round(real.reduce((s, r) => s + r.rating, 0) / total * 10) / 10 : 0
  return (
    <>
      <PageHeader title="Reviews" desc="What clients said after a consultation." />
      {err && <div className="callout danger" role="alert" style={{ marginBottom: 16 }}>{err}</div>}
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
