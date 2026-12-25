import { Link } from 'react-router-dom'
import { Users, Gavel, UserRound, Folder, Library, Cpu, Flag, ScrollText, BarChart3, Bell, ArrowRight, MessageSquareWarning, FileText, Database } from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { ChartTip, useLoading, PageSkeleton } from '../../components/ui'
import { useAdmin } from '../../components/admins'
import { HeroShieldArt } from '../../components/Art'
import { useOverview } from '../../components/overview'

const TOOLS = [
  { to: 'knowledge-base', mod: 'kb', icon: Library, l: 'Legal Knowledge Base' }, { to: 'ai-monitoring', mod: 'ai', icon: Cpu, l: 'AI Monitoring' },
  { to: 'moderation', mod: 'moderation', icon: Flag, l: 'Moderation' }, { to: 'audit-log', mod: 'audit', icon: ScrollText, l: 'Audit Log' },
  { to: 'complaints', mod: 'complaints', icon: MessageSquareWarning, l: 'Complaints' }, { to: 'documents', mod: 'documents', icon: FileText, l: 'Documents' }, { to: 'system', mod: 'admins', icon: Database, l: 'System' },
  { to: 'analytics', mod: 'reports', icon: BarChart3, l: 'Analytics' }, { to: 'notifications', icon: Bell, l: 'Notifications' },
]

export default function AdminDashboard() {
  const loading = useLoading(300)
  const { me, isSuper, can, admins } = useAdmin()
  const ov = useOverview()
  if (loading || ov.loading) return <PageSkeleton />
  const T = ov.data?.totals
  const tiles = [
    { l: 'Citizens', v: T?.citizens ?? 0, i: Users, to: '/admin/users', mod: 'users' },
    { l: 'Lawyers', v: T?.lawyers ?? 0, i: Gavel, to: '/admin/lawyers', mod: 'lawyers' },
    { l: 'Admins', v: admins.filter(a => a.status === 'Active').length, i: UserRound, to: '/admin/admins', mod: 'admins' },
    { l: 'Cases', v: T?.cases ?? 0, i: Folder, to: '/admin/cases', mod: 'cases', gold: true },
  ]
  const data = ov.data?.growth.Monthly || []
  return (
    <>
      <section className="ref-hero" aria-label="Welcome">
        <div>
          <h1>Welcome, {isSuper ? 'Super Admin' : me.name.split(' ')[0]}!</h1>
          <p>{isSuper ? 'Manage the entire platform.' : 'Manage the sections the Super Admin gave you.'}</p>
        </div>
        <div className="art"><HeroShieldArt /></div>
      </section>
      <div className="ref-tiles four">
        {tiles.map(s => { const inner = <><span className={`ti ${s.gold ? 'gold' : ''}`}><s.i size={28} strokeWidth={2} /></span><b>{s.v}</b><small>{s.l}</small></>
          return can(s.mod) ? <Link key={s.l} to={s.to} className="ref-tile stat">{inner}</Link> : <div key={s.l} className="ref-tile stat">{inner}</div> })}
      </div>
      <section className="card ref-card" aria-label="Platform overview">
        <h3 style={{ marginBottom: 8 }}>Platform Overview</h3>{<div className="card-sub" style={{ marginTop: -4 }}>New citizen and lawyer accounts per month{ov.error ? ` · ${ov.error}` : ''}</div>}
        <div style={{ height: 230 }} role="img" aria-label="Line chart of platform users growing month by month">
          <ResponsiveContainer><AreaChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
            <defs><linearGradient id="po" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#0B7F57" stopOpacity=".28" /><stop offset="1" stopColor="#0B7F57" stopOpacity="0" /></linearGradient></defs>
            <CartesianGrid stroke="#EEF4F1" vertical={false} /><XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} /><YAxis tickLine={false} axisLine={false} fontSize={12} />
            <Tooltip content={<ChartTip />} /><Area type="monotone" dataKey="users" name="Users" stroke="#0B7F57" strokeWidth={2.5} fill="url(#po)" dot={{ r: 3.5, fill: '#0B7F57' }} />
          </AreaChart></ResponsiveContainer>
        </div>
      </section>
      <section className="card ref-card" aria-label="More tools">
        <h3 style={{ marginBottom: 12 }}>More tools</h3>
        <div className="tool-grid">{TOOLS.filter(t => !t.mod || can(t.mod)).map(t => <Link key={t.to} to={`/admin/${t.to}`} className="tool"><t.icon size={18} />{t.l}<ArrowRight size={14} className="go" /></Link>)}</div>
      </section>
    </>
  )
}
