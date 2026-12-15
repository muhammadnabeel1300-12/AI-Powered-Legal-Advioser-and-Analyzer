import { useState } from 'react'
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { PageHeader, Seg, ChartTip, Legend } from '../../components/ui'
import { Donut, donutLegend } from '../admin/Analytics'
import { monthlyCases, lawyerStatus, clientGrowth } from '../../data/mock'

const ax = { tickLine: false, axisLine: false, tick: { fontSize: 11, fill: 'var(--text-2)' } }
export default function LawyerAnalytics() {
  const [r, setR] = useState('Last 10 months')
  const data = r === 'Last 6 months' ? monthlyCases.slice(-6) : monthlyCases
  const cl = r === 'Last 6 months' ? clientGrowth.slice(-6) : clientGrowth
  const cat = [{ name: 'Property Disputes', value: 34 }, { name: 'Family Disputes', value: 27 }, { name: 'Tenancy', value: 13 }, { name: 'Inheritance', value: 9 }]
  return (
    <>
      <PageHeader eyebrow="Insight" title="Practice Analytics" desc="How your caseload, categories and client demand are evolving."><Seg options={['Last 6 months', 'Last 10 months']} value={r} onChange={setR} /></PageHeader>
      <div className="grid g-8-4" style={{ marginBottom: 18 }}>
        <div className="card"><div className="card-head"><div><h3>Case performance</h3><div className="card-sub">New vs. completed cases</div></div><Legend items={[['var(--c1)', 'New'], ['var(--c2)', 'Completed']]} /></div>
          <ResponsiveContainer width="100%" height={270}><LineChart data={data} margin={{ left: -20 }}><CartesianGrid stroke="var(--line-2)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} /><Line key={r + 'n'} dataKey="new" name="New" stroke="var(--c1)" strokeWidth={2} dot={false} animationDuration={1000} /><Line key={r + 'c'} dataKey="completed" name="Completed" stroke="var(--c2)" strokeWidth={2} dot={false} animationDuration={1000} /></LineChart></ResponsiveContainer></div>
        <div className="card"><h3>Case categories</h3><div className="card-sub">Share of your caseload</div><Donut data={cat} total={83} label="Cases" />{donutLegend(cat)}</div>
      </div>
      <div className="grid g3">
        <div className="card"><h3>Monthly activity</h3><div className="card-sub">Cases handled</div><ResponsiveContainer width="100%" height={220}><BarChart data={data} margin={{ left: -24 }}><CartesianGrid stroke="var(--line-2)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} cursor={{ fill: 'var(--line-2)' }} /><Bar dataKey="new" name="Cases" fill="var(--c1)" radius={[1, 1, 0, 0]} animationDuration={900} /></BarChart></ResponsiveContainer></div>
        <div className="card"><h3>Case status</h3><div className="card-sub">Current pipeline</div><Donut data={lawyerStatus} label="Cases" />{donutLegend(lawyerStatus)}</div>
        <div className="card"><h3>Client growth</h3><div className="card-sub">Monthly consultation requests</div><ResponsiveContainer width="100%" height={220}><AreaChart data={cl} margin={{ left: -24 }}><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--c2)" stopOpacity={.14} /><stop offset="1" stopColor="var(--c2)" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="var(--line-2)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} /><Area dataKey="requests" name="Requests" stroke="var(--c2)" strokeWidth={1.75} fill="url(#cg)" animationDuration={1000} /></AreaChart></ResponsiveContainer></div>
      </div>
    </>
  )
}
