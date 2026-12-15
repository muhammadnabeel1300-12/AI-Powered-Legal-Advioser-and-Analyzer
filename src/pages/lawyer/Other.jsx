import { useState } from 'react'
import { motion } from 'framer-motion'
import { FileText, Upload, ChevronLeft, ChevronRight, Eye, Trash2, Download, BadgeCheck, Clock, XCircle } from 'lucide-react'
import { PageHeader, Btn, Badge, Seg, Tabs, useToast, Switch, Field, Status, Confirm, Avatar } from '../../components/ui'

const DOCS = [
  ['Licence copy', 'License', 'Verified', '2026-01-12'], ['LL.B. certificate', 'Education', 'Verified', '2026-01-12'], ['Bar-at-Law certificate', 'Education', 'Pending', '2026-03-04'],
  ['Membership card', 'Credential', 'Verified', '2026-01-14'], ['PK-2038 reply draft', 'Case', 'Active', '2026-11-12'], ['PK-2041 notice draft', 'Case', 'Active', '2026-11-14'],
]
export function LawyerDocuments() {
  const [tab, setTab] = useState('All'); const [rows, setRows] = useState(DOCS); const [del, setDel] = useState(null)
  const toast = useToast()
  const list = rows.filter(r => tab === 'All' || r[1] === tab)
  return (
    <>
      <PageHeader eyebrow="Identity" title="Documents" desc="Credentials used for verification and documents attached to your cases.">
        <label className="btn primary"><Upload size={16} />Upload<input type="file" hidden onChange={e => e.target.files[0] && (setRows(r => [[e.target.files[0].name, 'Credential', 'Pending', 'Today'], ...r]), toast('Uploaded — sent for verification'))} /></label>
      </PageHeader>
      <Tabs id="ld" value={tab} onChange={setTab} tabs={['All', 'License', 'Education', 'Credential', 'Case']} />
      <div className="grid g2">{list.map(([n, t, s, d]) => <div className="card hover tight" key={n} style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <span className="ico gold" style={{ width: 44, height: 44 }}><FileText size={19} /></span><div style={{ flex: 1, minWidth: 0 }}><b>{n}</b><div className="muted" style={{ fontSize: 12.5 }}>{t} · {d}</div></div>
        {s === 'Verified' ? <Badge tone="success" icon={BadgeCheck}>Verified</Badge> : s === 'Pending' ? <Badge tone="warning" icon={Clock}>Pending</Badge> : <Status s="Active" />}
        <div className="row-actions"><button className="ra" aria-label="View" onClick={() => toast('Opening (demo)')}><Eye size={16} /></button><button className="ra" aria-label="Download" onClick={() => toast('Downloading')}><Download size={16} /></button><button className="ra danger" aria-label="Delete" onClick={() => setDel(n)}><Trash2 size={16} /></button></div></div>)}</div>
      <Confirm open={!!del} onClose={() => setDel(null)} danger title="Delete document?" body={`${del} will be removed. Removing a credential may un-verify your profile.`} confirmLabel="Delete" onConfirm={() => { setRows(r => r.filter(x => x[0] !== del)); toast('Deleted', 'error') }} />
    </>
  )
}

const EVENTS = { 3: [['c', '10:00 Consult · Ayesha M.']], 5: [['d', 'Deadline PK-2038']], 8: [['m', 'Chambers meeting']], 12: [['c', '12:30 Consult · Bilal A.'], ['r', 'Renew licence']], 14: [['c', '16:30 Consult · Hina F.']], 17: [['d', 'Hearing 9:30']], 19: [['m', 'Bar assoc. meeting']], 22: [['c', '11:00 Consult']], 25: [['d', 'Filing deadline']], 27: [['r', 'Invoice reminder']] }
const KIND = { c: 'Consultation', m: 'Meeting', d: 'Case deadline', r: 'Reminder' }
export function Calendar() {
  const [view, setView] = useState('Month'); const today = 16
  const first = 6 // Nov 2026 starts on Sunday? offset sample
  const cells = Array.from({ length: 35 }, (_, i) => { const d = i - 0 + 1; return d <= 30 ? d : null })
  const hours = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00']
  const up = [['Today 10:00', 'Consultation · Ayesha Malik', 'c'], ['Tomorrow 09:30', 'Hearing · Rent recovery', 'd'], ['Fri', 'Reply deadline PK-2038', 'd'], ['Mon 24 Nov', 'Chambers meeting', 'm']]
  return (
    <>
      <PageHeader eyebrow="Practice" title="Calendar" desc="Consultations, meetings, case deadlines and reminders in one view.">
        <Seg options={['Day', 'Week', 'Month']} value={view} onChange={setView} /></PageHeader>
      <div className="legend" style={{ marginBottom: 14 }}>{[['var(--royal)', 'Consultations'], ['var(--gold)', 'Meetings'], ['var(--danger)', 'Case deadlines'], ['var(--success)', 'Reminders']].map(([c, l]) => <span key={l}><i style={{ background: c }} />{l}</span>)}</div>
      <div className="grid g-8-4">
        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}><button className="icon-btn" aria-label="Previous"><ChevronLeft size={18} /></button><h2 className="serif" style={{ fontSize: 22, fontWeight: 600, flex: 1 }}>November 2026</h2><button className="icon-btn" aria-label="Next"><ChevronRight size={18} /></button></div>
          {view === 'Month' && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}><div className="cal-head">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <div key={d}>{d}</div>)}</div>
            <div className="cal-grid">{Array.from({ length: 35 }, (_, i) => { const d = i - 5; const ok = d >= 1 && d <= 30; return <div key={i} className={`cal-cell ${ok ? '' : 'out'} ${d === today ? 'today' : ''}`}>{ok && <><div className="dn">{d}</div>{(EVENTS[d] || []).map(([k, t], j) => <div key={j} className={`ev ${k}`}>{t}</div>)}</>}</div> })}</div></motion.div>}
          {view !== 'Month' && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'grid', gap: 0 }}>
            {hours.map(h => { const ev = h === '10:00' ? ['c', 'Consultation · Ayesha Malik (online)'] : h === '12:00' ? ['c', 'Consultation · Bilal Ahmed (in person)'] : h === '16:00' ? ['c', 'Consultation · Hina Farooq'] : h === '14:00' ? ['d', 'Draft reply · PK-2038'] : null
              return <div key={h} style={{ display: 'grid', gridTemplateColumns: '60px 1fr', borderTop: '1px solid var(--line-2)', minHeight: 54, padding: '6px 0' }}><span className="num muted" style={{ fontSize: 12, fontWeight: 700 }}>{h}</span><div>{ev && <div className={`ev ${ev[0]}`} style={{ padding: '8px 10px', fontSize: 12.5 }}>{ev[1]}</div>}</div></div> })}
            {view === 'Week' && <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>Showing Thursday. Week columns follow the same colours.</p>}</motion.div>}
        </div>
        <div className="card" style={{ alignSelf: 'start' }}><h3 style={{ marginBottom: 12 }}>Upcoming</h3>{up.map(([t, d, k]) => <div className="list-row" key={d}><span style={{ width: 4, alignSelf: 'stretch', borderRadius: 3, background: { c: 'var(--royal)', d: 'var(--danger)', m: 'var(--gold)' }[k] }} /><div className="grow"><b style={{ fontSize: 13 }}>{d}</b><span className="s">{t}</span></div></div>)}</div>
      </div>
    </>
  )
}

export function LawyerSettings() {
  const [tab, setTab] = useState('Personal'); const [n, setN] = useState({ a: true, b: true, c: false }); const [vis, setVis] = useState(true); const [pause, setPause] = useState(false)
  const [days, setDays] = useState({ Mon: 1, Tue: 1, Wed: 1, Thu: 1, Fri: 1, Sat: 0, Sun: 0 })
  const [pw, setPw] = useState({ cur: '', nw: '', cf: '' }); const [pe, setPe] = useState({})
  const toast = useToast()
  const save = () => {
    if (tab !== 'Security') return toast('Settings saved')
    const e = {}
    if (!pw.cur) e.cur = 'Enter your current password.'
    if (pw.nw.length < 8) e.nw = 'Use at least 8 characters.'
    if (!pw.cf || pw.cf !== pw.nw) e.cf = 'Both new passwords must match.'
    setPe(e); if (Object.keys(e).length) return
    setPw({ cur: '', nw: '', cf: '' }); toast('Password updated')
  }
  return (
    <>
      <PageHeader eyebrow="Identity" title="Settings" desc="Manage your details, visibility and availability." />
      <Tabs id="ls" value={tab} onChange={setTab} tabs={['Personal', 'Professional', 'Visibility', 'Availability', 'Notifications', 'Security']} />
      <div className="card" style={{ maxWidth: 760 }}>
        {tab === 'Personal' && <><div className="row"><Field label="Full name"><input className="input" defaultValue="Sana Imtiaz" /></Field><Field label="Phone"><input className="input" defaultValue="0300 0000000" /></Field></div><Field label="Email"><input className="input" defaultValue="sana@example.com" /></Field></>}
        {tab === 'Professional' && <><div className="row"><Field label="Years of experience"><input className="input" type="number" defaultValue={12} /></Field><Field label="Fee range (PKR)"><input className="input" defaultValue="5,000–10,000" /></Field></div><Field label="Office address"><input className="input" defaultValue="Sample Chambers, Islamabad" /></Field></>}
        {tab === 'Visibility' && <><div className="list-row"><div className="grow"><b>Show profile in directory</b><span className="s">Only visible once an administrator has verified you</span></div><Switch on={vis} onChange={setVis} label="Visible" /></div><div className="list-row"><div className="grow"><b>Show fee range</b></div><Switch on={true} onChange={() => { }} label="Fee" /></div></>}
        {tab === 'Availability' && <><div className="list-row"><div className="grow"><b>Pause new requests</b><span className="s">Existing consultations are unaffected</span></div><Switch on={pause} onChange={setPause} label="Pause" /></div><div style={{ margin: '14px 0 8px', fontWeight: 800, fontSize: 12 }}>Available days</div><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{Object.keys(days).map(d => <button key={d} className={`chip ${days[d] ? 'on' : ''}`} onClick={() => setDays({ ...days, [d]: days[d] ? 0 : 1 })}>{d}</button>)}</div><div className="row" style={{ marginTop: 16 }}><Field label="From"><input className="input" type="time" defaultValue="09:00" /></Field><Field label="To"><input className="input" type="time" defaultValue="17:00" /></Field></div></>}
        {tab === 'Notifications' && [['a', 'New consultation requests', 'Instant alert'], ['b', 'Client messages', 'Alert on new messages'], ['c', 'Daily digest', 'Morning summary by email']].map(([k, a, b]) => <div className="list-row" key={k}><div className="grow"><b>{a}</b><span className="s">{b}</span></div><Switch on={n[k]} onChange={v => setN({ ...n, [k]: v })} label={a} /></div>)}
        {tab === 'Security' && <><Field label="Current password" error={pe.cur} required><input className="input" type="password" autoComplete="current-password" value={pw.cur} onChange={e => setPw({ ...pw, cur: e.target.value })} /></Field><div className="row"><Field label="New password" error={pe.nw} required hint="At least 8 characters."><input className="input" type="password" autoComplete="new-password" value={pw.nw} onChange={e => setPw({ ...pw, nw: e.target.value })} /></Field><Field label="Confirm new password" error={pe.cf} required><input className="input" type="password" autoComplete="new-password" value={pw.cf} onChange={e => setPw({ ...pw, cf: e.target.value })} /></Field></div></>}
        <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}><Btn variant="primary" onClick={save}>{tab === 'Security' ? 'Update password' : 'Save changes'}</Btn></div>
      </div>
    </>
  )
}
