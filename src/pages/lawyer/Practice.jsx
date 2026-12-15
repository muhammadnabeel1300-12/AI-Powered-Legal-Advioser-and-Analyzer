import { useState, useEffect } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { CalendarDays, Clock, Video, MapPin, Wallet, TrendingUp, Hourglass, Star, Info } from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { LAWYERS } from '../../data/mock'
import { DEMO_LAWYER } from '../../components/consults'
import { PageHeader, Btn, Badge, Modal, Confirm, Tabs, Avatar, ChartTip, useToast } from '../../components/ui'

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
  const [list, setList] = useState(APPOINTMENTS)
  const [open, setOpen] = useState(null)
  const [cancel, setCancel] = useState(null)
  const toast = useToast()
  useEffect(() => { const id = q.get('open'); if (id) setOpen(APPOINTMENTS.find(a => a.id === id) || null) }, [q])
  const shown = list.filter(a => tab === 'Upcoming' ? a.status === 'Upcoming' : a.status !== 'Upcoming')
  return (
    <>
      <PageHeader title="Appointments" desc="Meetings with clients whose consultation request you accepted." />
      <div className="card">
        <Tabs id="ap" value={tab} onChange={setTab} tabs={['Upcoming', 'Past']} />
        {shown.length === 0 && <p className="muted" style={{ padding: 20, textAlign: 'center' }}>No {tab.toLowerCase()} appointments.</p>}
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
            {open.status === 'Upcoming' && <Btn variant="danger" onClick={() => { setCancel(open); setOpen(null) }}>Cancel appointment</Btn>}
            <Link to="/lawyer/messages" className="btn">Message client</Link>
            <Btn variant="primary" onClick={() => setOpen(null)} data-autofocus>Close</Btn>
          </div></>}
      </Modal>
      <Confirm open={!!cancel} onClose={() => setCancel(null)} danger title="Cancel this appointment?" confirmLabel="Cancel appointment"
        body={cancel && `${cancel.client} will be told that the ${cancel.date} meeting is cancelled.`}
        onConfirm={() => { setList(l => l.map(x => x.id === cancel.id ? { ...x, status: 'Cancelled' } : x)); toast('Appointment cancelled. The client was notified.'); setCancel(null) }} />
    </>
  )
}

/* ---------- Earnings ---------- */
export function Earnings() {
  const paid = PAYMENTS.filter(p => p[5] === 'Paid').reduce((s, p) => s + p[3], 0)
  const pending = PAYMENTS.filter(p => p[5] === 'Pending').reduce((s, p) => s + p[3], 0)
  const tiles = [[Wallet, EARN_TOTAL, 'This month'], [TrendingUp, rs(paid), 'Received (last 5)'], [Hourglass, rs(pending), 'Pending']]
  return (
    <>
      <PageHeader title="Earnings" desc="Fees from your consultations." />
      <div className="callout" style={{ marginBottom: 16, fontSize: 13 }}><Info size={16} /><span>Record only: clients pay your fee outside the platform. Online payment is not part of this prototype.</span></div>
      <div className="ref-tiles three" style={{ marginBottom: 18 }}>
        {tiles.map(([I, v, l]) => <div key={l} className="ref-tile stat"><span className="ti"><I size={26} /></span><b>{v}</b><small>{l}</small></div>)}
      </div>
      <div className="card" style={{ marginBottom: 18 }}>
        <h3 style={{ marginBottom: 10 }}>Monthly earnings</h3>
        <div style={{ height: 230 }} role="img" aria-label="Bar chart of monthly earnings from July to December">
          <ResponsiveContainer><BarChart data={MONTHLY} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#EEF4F1" vertical={false} /><XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} /><YAxis tickLine={false} axisLine={false} fontSize={12} tickFormatter={v => `${v / 1000}K`} />
            <Tooltip content={<ChartTip />} /><Bar dataKey="earnings" name="Earnings (Rs)" fill="#0B7F57" radius={[8, 8, 0, 0]} />
          </BarChart></ResponsiveContainer>
        </div>
      </div>
      <div className="card">
        <h3 style={{ marginBottom: 10 }}>Recent payments</h3>
        <div className="table-wrap"><table className="table"><thead><tr><th>Payment</th><th>Client</th><th>Matter</th><th>Amount</th><th>Date</th><th>Status</th></tr></thead>
          <tbody>{PAYMENTS.map(([id, c, m, a, d, s]) => <tr key={id}><td className="num">{id}</td><td>{c}</td><td>{m}</td><td className="num">{rs(a)}</td><td>{d}</td><td><Badge tone={s === 'Paid' ? 'success' : 'warning'}>{s}</Badge></td></tr>)}</tbody></table></div>
      </div>
    </>
  )
}

/* ---------- Reviews ---------- */
const ME = LAWYERS.find(l => l.name === DEMO_LAWYER) || { rating: 4.8 }
export function Reviews() {
  const total = DIST.reduce((s, [, n]) => s + n, 0)
  return (
    <>
      <PageHeader title="Reviews" desc="What clients said after a completed consultation." />
      <div className="grid g-4-8">
        <div className="card rev-sum">
          <b className="big">{ME.rating}</b><Stars n={5} size={20} /><span className="muted">{total} reviews</span>
          <div className="rev-dist">{DIST.map(([s, n]) => <div key={s} className="rd"><span>{s}</span><Star size={13} fill="#F2B01E" color="#F2B01E" aria-hidden="true" /><div className="bar"><i style={{ width: `${n / total * 100}%` }} /></div><span className="muted">{n}</span></div>)}</div>
        </div>
        <div className="card">
          {REVIEWS.map(([n, s, d, t]) => (
            <div key={n} className="rev-row"><Avatar name={n} size={40} /><div className="grow"><div className="rev-top"><b>{n}</b><Stars n={s} /><time className="muted">{d}</time></div><p>{t}</p></div></div>))}
        </div>
      </div>
    </>
  )
}
