import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Folder, CalendarDays, Star, Wallet, Inbox } from 'lucide-react'
import { PageSkeleton, Badge } from '../../components/ui'
import { useConsults } from '../../components/consults'
import { HeroBookArt } from '../../components/Art'
import { apptFromApi } from './Practice'
import { useSession } from '../../components/session'
import { api, firstName } from '../../lib/api'

export default function LawyerDashboard() {
  const { list } = useConsults()
  const { user } = useSession()
  const [real, setReal] = useState(null)   // this lawyer's own cases, appointments, rating and payments
  useEffect(() => {
    const safe = p => p.catch(() => null)
    Promise.all([safe(api.get('/cases?limit=1')), safe(api.get('/appointments?limit=100')), safe(api.get('/lawyers/me')), safe(api.get('/payments?limit=100'))])
      .then(([c, a, me, p]) => setReal({ cases: c?.total ?? 0, appts: (a?.items || []).map(apptFromApi), rating: me?.ratingAvg || 0, reviews: me?.reviewCount || 0,
        paid: (p?.items || []).filter(x => x.status === 'succeeded').reduce((s, x) => s + Math.round(x.amountMinor / 100), 0) }))
  }, [])
  if (!real) return <PageSkeleton />
  const waiting = list.filter(c => c.mine && c.status === 'Pending').length
  const upcoming = real.appts.filter(a => a.status === 'Upcoming').reverse()     // the server sends the latest first
  const next = upcoming[0]
  const name = firstName(user.fullName)
  const tiles = [
    { to: '/lawyer/cases', icon: Folder, v: real.cases, l: 'Total Cases' },
    { to: '/lawyer/appointments', icon: CalendarDays, v: upcoming.length, l: 'Upcoming' },
    { to: '/lawyer/reviews', icon: Star, v: real.reviews ? Math.round(real.rating * 10) / 10 : '—', l: 'Rating', gold: true },
    { to: '/lawyer/earnings', icon: Wallet, v: `Rs ${real.paid.toLocaleString('en-PK')}`, l: 'Earnings' },
  ]
  return (
    <>
      <section className="ref-hero" aria-label="Welcome">
        <div>
          <h1>Welcome, {name}!</h1>
          <p>Manage your cases and grow your practice.</p>
          <Link to="/lawyer/cases" className="btn primary pill">View My Cases <ArrowRight size={16} /></Link>
        </div>
        <div className="art"><HeroBookArt /></div>
      </section>
      <div className="ref-tiles four">
        {tiles.map(x => (
          <Link key={x.l} to={x.to} className="ref-tile stat">
            <span className={`ti ${x.gold ? 'gold' : ''}`}><x.icon size={28} strokeWidth={2} /></span>
            <b>{x.v}</b><small>{x.l}</small>
          </Link>))}
      </div>
      <section className="card ref-card" aria-label="Upcoming appointment">
        <div className="card-head"><h3>Upcoming Appointment</h3><Link to="/lawyer/appointments" className="ref-more">View All <ArrowRight size={15} /></Link></div>
        {!next && <p className="muted" style={{ fontSize: 13 }}>No upcoming appointments.</p>}
        {next && <div className="appt-row">
          <span className="date-chip"><small>{next.mon}</small><b>{next.day}</b></span>
          <div className="grow"><b>{next.title}</b><span>{next.time}</span></div>
          <Link to={`/lawyer/appointments?open=${next.id}`} className="btn primary">View</Link>
        </div>}
      </section>
      <section className="card ref-card" aria-label="Consultation requests">
        <div className="card-head"><h3>Consultation Requests {waiting > 0 && <Badge tone="success">{waiting} waiting</Badge>}</h3><Link to="/lawyer/requests" className="ref-more">Open <ArrowRight size={15} /></Link></div>
        <div className="appt-row">
          <span className="ti-sm"><Inbox size={20} /></span>
          <div className="grow"><b>{waiting} new request{waiting === 1 ? '' : 's'} from citizens</b><span>Accept a request to open the private chat with that client.</span></div>
          <Link to="/lawyer/requests" className="btn">Review</Link>
        </div>
      </section>
    </>
  )
}
