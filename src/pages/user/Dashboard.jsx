import { Link } from 'react-router-dom'
import { ArrowRight, MessageCircle, Search, Users, FileText } from 'lucide-react'
import { useLoading, PageSkeleton } from '../../components/ui'
import { HeroScalesArt } from '../../components/Art'
import { useSession } from '../../components/session'
import { firstName } from '../../lib/api'

// citizen dashboard: welcome band and four big actions (reference picture)
const TILES = [
  { to: '/user/advisor', icon: MessageCircle, t: 'AI Chat', d: 'Get instant legal help' },
  { to: '/user/cases', icon: Search, t: 'Track Case', d: 'Check your case status' },
  { to: '/user/lawyers', icon: Users, t: 'Find Lawyer', d: 'Connect with experts' },
  { to: '/user/documents', icon: FileText, t: 'My Documents', d: 'Manage your files' },
]

export default function UserDashboard() {
  const loading = useLoading(300)
  const { mode, user } = useSession()
  const first = mode === 'api' ? firstName(user?.fullName) : 'Ali'
  if (loading) return <PageSkeleton />
  return (
    <>
      <section className="ref-hero" aria-label="Welcome">
        <div>
          <h1>Welcome Back{first ? `, ${first}` : ''}!</h1>
          <p>Get legal help easily in just a few clicks.</p>
          <Link to="/user/advisor" className="btn primary pill"><MessageCircle size={17} />Ask Legal Question <ArrowRight size={16} /></Link>
        </div>
        <div className="art"><HeroScalesArt /></div>
      </section>
      <div className="ref-tiles two">
        {TILES.map(x => (
          <Link key={x.t} to={x.to} className="ref-tile">
            <span className="ti"><x.icon size={30} strokeWidth={2} /></span>
            <b>{x.t}</b><small>{x.d}</small>
          </Link>))}
      </div>
    </>
  )
}
