import { Link } from 'react-router-dom'
import { ArrowRight, Folder, CalendarDays, Star, Wallet, Inbox } from 'lucide-react'
import { useLoading, PageSkeleton, Badge } from '../../components/ui'
import { useConsults, DEMO_LAWYER } from '../../components/consults'
import { REQUESTS, LAWYERS } from '../../data/mock'
import { HeroBookArt } from '../../components/Art'
import { APPOINTMENTS, EARN_TOTAL } from './Practice'

export default function LawyerDashboard() {
  const loading = useLoading(300)
  const { list } = useConsults()
  if (loading) return <PageSkeleton />
  const me = LAWYERS.find(l => l.name === DEMO_LAWYER)
  const live = list.filter(c => c.lawyer?.name === DEMO_LAWYER && c.status === 'Pending')
  const waiting = REQUESTS.filter(r => r.status === 'New').length + live.length
  const upcoming = APPOINTMENTS.filter(a => a.status === 'Upcoming')
  const next = upcoming[0]
  const tiles = [
    { to: '/lawyer/cases', icon: Folder, v: 12, l: 'Total Cases' },
    { to: '/lawyer/appointments', icon: CalendarDays, v: upcoming.length, l: 'Upcoming' },
    { to: '/lawyer/reviews', icon: Star, v: me?.rating ?? '4.9', l: 'Rating', gold: true },
    { to: '/lawyer/earnings', icon: Wallet, v: EARN_TOTAL, l: 'Earnings' },
  ]
  return (
    <>
      <section className="ref-hero" aria-label="Welcome">
        <div>
          <h1>Welcome, {DEMO_LAWYER.replace('Adv. ', '').split(' ')[0]}!</h1>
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
