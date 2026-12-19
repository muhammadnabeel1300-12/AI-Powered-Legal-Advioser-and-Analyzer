import { useState } from 'react'
import { ResponsiveContainer, LineChart, Line, AreaChart, Area, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { UserPlus, Sparkles, BadgeCheck, FilePlus2 } from 'lucide-react'
import { PageHeader, Seg, ChartTip, Legend, Btn, useToast, PageSkeleton } from '../../components/ui'
import * as mock from '../../data/mock'
import { useOverview } from '../../components/overview'
import { ago } from '../../lib/api'

const ax = { tickLine: false, axisLine: false, tick: { fontSize: 11, fill: 'var(--text-2)' } }
const COL = ['var(--c1)', 'var(--c2)', '#B5543F', '#2E8B57', '#9AA5B8']

export function Donut({ data, total, label = 'Total' }) {
  const [hover, setHover] = useState(null)
  const sum = data.reduce((a, b) => a + b.value, 0)
  const cur = hover != null ? data[hover] : null
  return (
    <div style={{ position: 'relative' }}>
      <ResponsiveContainer width="100%" height={230}>
        <PieChart>
          <Pie data={data} dataKey="value" innerRadius={68} outerRadius={96} paddingAngle={3} cornerRadius={5} stroke="none" animationDuration={900} onMouseEnter={(_, i) => setHover(i)} onMouseLeave={() => setHover(null)}>
            {data.map((d, i) => <Cell key={i} fill={COL[i % COL.length]} opacity={hover == null || hover === i ? 1 : .35} />)}
          </Pie><Tooltip content={<ChartTip />} />
        </PieChart>
      </ResponsiveContainer>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', textAlign: 'center' }}>
        <div><div className="num" style={{ fontSize: 26, fontWeight: 800 }}>{(cur ? cur.value : total ?? sum).toLocaleString()}</div><div className="muted" style={{ fontSize: 11.5, fontWeight: 700 }}>{cur ? cur.name : label}</div></div>
      </div>
    </div>
  )
}
export const donutLegend = d => <Legend items={d.map((x, i) => [COL[i % COL.length], `${x.name} (${x.value.toLocaleString()})`])} />

export default function AdminAnalytics() {
  const [range, setRange] = useState('Monthly')
  const toast = useToast()
  const icons = { user: UserPlus, ai: Sparkles, verify: BadgeCheck, case: FilePlus2 }
  const ov = useOverview(); const d = ov.data
  if (ov.loading) return <PageSkeleton />
  // API mode: real figures from MongoDB (zeros on an empty database). Demo mode: the prototype's sample figures.
  const growth = ov.apiMode ? (d?.growth || { Daily: [], Weekly: [], Monthly: [], Yearly: [] }) : mock.growth
  const categories = ov.apiMode ? (d?.categories || []) : mock.categories
  const consults = ov.apiMode ? (d?.monthly || []) : mock.consults
  const usersVsLawyers = ov.apiMode ? (d?.monthly || []) : mock.usersVsLawyers
  const KIND = a => /lawyer|verif/.test(a) ? 'verify' : /case/.test(a) ? 'case' : /ai|analys/.test(a) ? 'ai' : 'user'
  const activity = ov.apiMode ? (d?.activity || []).map(a => ({ k: KIND(a.action), t: a.action.replace(/[._]/g, ' ').replace(/^\w/, c => c.toUpperCase()), d: a.actorName || 'System', time: ago(a.createdAt) })) : mock.activity
  return (
    <>
      <PageHeader eyebrow="Intelligence" title="Platform Analytics" desc="Understand growth, usage and the legal topics citizens need most.">
        <Seg options={['Daily', 'Weekly', 'Monthly', 'Yearly']} value={range} onChange={setRange} />
        {!ov.apiMode && <Btn onClick={() => toast('Date range applied: last 12 months')}>Last 12 months</Btn>}
      </PageHeader>
      <div className="grid g-8-4" style={{ marginBottom: 18 }}>
        <div className="card"><div className="card-head"><div><h3>User growth</h3><div className="card-sub">Registrations with previous-period comparison</div></div><Legend items={[['var(--c1)', 'Current'], ['var(--c2)', 'Previous']]} /></div>
          <ResponsiveContainer width="100%" height={280}><LineChart data={growth[range]} margin={{ left: -18, top: 8 }}><CartesianGrid stroke="var(--line-2)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} />
            <Line key={range + 'p'} type="monotone" dataKey="prev" name="Previous" stroke="var(--c2)" strokeDasharray="5 4" strokeWidth={2} dot={false} /><Line key={range} type="monotone" dataKey="users" name="Current" stroke="var(--c1)" strokeWidth={2} dot={false} activeDot={{ r: 5 }} animationDuration={1100} /></LineChart></ResponsiveContainer></div>
        <div className="card"><div className="card-head"><div><h3>Legal case distribution</h3><div className="card-sub">By category</div></div></div><Donut data={categories} label="Cases & queries" />{donutLegend(categories)}</div>
      </div>
      <div className="grid g2" style={{ marginBottom: 18 }}>
        <div className="card"><div className="card-head"><div><h3>AI consultations</h3><div className="card-sub">Consultations vs. document analyses</div></div><Legend items={[['var(--c2)', 'Consultations'], ['var(--c1)', 'Analyses']]} /></div>
          <ResponsiveContainer width="100%" height={250}><AreaChart data={consults} margin={{ left: -14 }}><defs><linearGradient id="a1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--c2)" stopOpacity={.14} /><stop offset="1" stopColor="var(--c2)" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid stroke="var(--line-2)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} /><Area type="monotone" dataKey="consultations" name="Consultations" stroke="var(--c2)" strokeWidth={1.75} fill="url(#a1)" animationDuration={1000} /><Area type="monotone" dataKey="analyses" name="Analyses" stroke="var(--c1)" strokeWidth={2} fill="none" animationDuration={1000} /></AreaChart></ResponsiveContainer></div>
        <div className="card"><div className="card-head"><div><h3>Users vs. lawyers</h3><div className="card-sub">Monthly registrations</div></div><Legend items={[['var(--c1)', 'Users'], ['var(--c2)', 'Lawyers']]} /></div>
          <ResponsiveContainer width="100%" height={250}><BarChart data={usersVsLawyers} margin={{ left: -14 }} barGap={4}><CartesianGrid stroke="var(--line-2)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} cursor={{ fill: 'var(--line-2)' }} /><Bar dataKey="Users" fill="var(--c1)" radius={[1, 1, 0, 0]} animationDuration={900} /><Bar dataKey="Lawyers" fill="var(--c2)" radius={[1, 1, 0, 0]} animationDuration={900} /></BarChart></ResponsiveContainer></div>
      </div>
      <div className="card"><h3>Platform activity timeline</h3><div className="card-sub">Registrations, cases, consultations and verification events</div>
        <div className="tl-list" style={{ marginTop: 10 }}>{activity.length === 0 && <p className="muted" style={{ fontSize: 13 }}>No activity yet.</p>}{activity.map((a, i) => { const I = icons[a.k]; return <div key={i} className={`tl-item ${i < 3 ? 'done' : ''}`}><div className="pt"><I size={10} /></div><b>{a.t}</b><span>{a.d} · {a.time}</span></div> })}</div></div>
    </>
  )
}
