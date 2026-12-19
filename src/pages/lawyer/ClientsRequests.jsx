import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Check, X, Clock, Eye, FileCheck2, MessageSquare, Mail } from 'lucide-react'
import { PageHeader, Tabs, Btn, Badge, Avatar, Status, useTable, SearchBox, Th, Pager, Drawer, Confirm, useToast, Empty, Modal, Field } from '../../components/ui'
import { CLIENTS, REQUESTS } from '../../data/mock'
import { useConsults, DEMO_LAWYER } from '../../components/consults'

export function Requests() {
  const { live: apiMode, list: consults } = useConsults()
  const [rows, setRows] = useState(apiMode ? [] : REQUESTS); const [tab, setTab] = useState('New')
  const [rej, setRej] = useState(null); const [acc, setAcc] = useState(null)
  const toast = useToast()
  const map = { New: 'New', Pending: 'Pending', Accepted: 'Accepted', Rejected: 'Rejected' }
  const list = rows.filter(r => r.status === map[tab])
  const set = (id, s) => setRows(r => r.map(x => x.id === id ? { ...x, status: s } : x))
  return (
    <>
      <PageHeader eyebrow="Practice" title="Consultation Requests" desc="Each request shows the case summary and evidence-checklist progress the client chose to share." />
      <LiveRequests />
      {apiMode ? (!consults.some(c => c.mine && c.status !== 'Cancelled') && <div className="card"><Empty kind="doc" title="No consultation requests yet" text="Requests that citizens send you appear here. Accept one to open a private chat." /></div>) : <>
      <Tabs id="rq" value={tab} onChange={setTab} tabs={Object.keys(map).map(k => ({ key: k, label: k, count: rows.filter(r => r.status === k).length }))} />
      {list.length === 0 ? <div className="card"><Empty kind="doc" title={`No ${tab.toLowerCase()} requests`} text="New requests from citizens will appear here." /></div> :
        <div style={{ display: 'grid', gap: 14 }}><AnimatePresence>{list.map(r => (
          <motion.div key={r.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 60, scale: .96 }} className="card hover req-row" style={{ alignItems: 'center' }}>
            <div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}><Avatar name={r.client} size={34} /><b>{r.client}</b><Badge tone={r.cat === 'Family Law' ? 'gold' : 'info'}>{r.cat}</Badge><span className="muted" style={{ fontSize: 12 }}>{r.date}</span></div>
              <h3 className="serif" style={{ fontSize: 19, fontWeight: 600, margin: '0 0 4px' }}>{r.issue}</h3><p className="muted sub" style={{ fontSize: 13.5, maxWidth: 680 }}>{r.desc}</p>
              <Badge tone="success" icon={FileCheck2}>Evidence: {r.checklist}</Badge></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(r.status === 'New' || r.status === 'Pending') ? <><Btn variant="success" icon={Check} onClick={() => setAcc(r)}>Accept</Btn><Btn icon={Clock} onClick={() => { set(r.id, 'Pending'); toast('Alternative time proposed') }}>Propose time</Btn><Btn variant="danger" icon={X} onClick={() => setRej(r)}>Decline</Btn></> : <Status s={r.status} />}</div>
          </motion.div>))}</AnimatePresence></div>}</>}
      <Confirm open={!!acc} onClose={() => setAcc(null)} title="Accept this consultation?" confirmLabel="Accept" body={`${acc?.client} will be notified. You will gain read-only access to the case items they agreed to share.`} onConfirm={() => { set(acc.id, 'Accepted'); toast(`Accepted — ${acc.client} has been notified`) }} />
      <Confirm open={!!rej} onClose={() => setRej(null)} danger title="Decline this request?" confirmLabel="Decline" body="The client is told you are unable to take this matter. You can add a short message." onConfirm={() => { set(rej.id, 'Rejected'); toast('Request declined', 'error') }}><div style={{ marginTop: 12 }}><textarea className="textarea" placeholder="Optional message to the client…" /></div></Confirm>
    </>
  )
}

export function Clients() {
  const [view, setView] = useState(null); const nav = useNavigate()
  const { live: apiMode, list } = useConsults()
  // API mode: one row per citizen with an accepted (or finished) request to this lawyer
  const real = Object.values(list.filter(c => c.mine && (c.status === 'Accepted' || c.status === 'Closed')).reduce((m, c) => {
    const k = c.client || 'Client'; m[k] = m[k] || { id: c.id, name: k, email: 'Shared only with consent', cases: 0, last: c.when, status: c.status === 'Accepted' ? 'Active' : 'Inactive', convs: [] }
    m[k].cases += c.caseId ? 1 : 0; m[k].convs.push(c); return m }, {}))
  const t = useTable(apiMode ? real : CLIENTS, { searchKeys: ['id', 'name', 'email'], pageSize: 6 })
  return (
    <>
      <PageHeader eyebrow="Practice" title="Clients" desc="People with an accepted consultation or an active shared case." />
      <div className="tbl-wrap"><div className="tbl-bar"><SearchBox value={t.q} onChange={t.setQ} placeholder="Search clients" /></div>
        <div className="tbl-scroll"><table><thead><tr><Th t={t} k="id">Client ID</Th><Th t={t} k="name">Client</Th><Th>Email</Th><Th t={t} k="cases">Cases</Th><Th>Last activity</Th><Th t={t} k="status">Status</Th><Th /></tr></thead>
          <tbody>{t.view.length === 0 && <tr><td colSpan={7}><Empty kind="people" title="No clients yet" text="A citizen becomes your client when you accept their consultation request." /></td></tr>}{t.view.map(c => <tr key={c.id}><td className="num" style={{ fontWeight: 700 }}>{c.id}</td><td><div className="cell-user"><Avatar name={c.name} size={34} /><b>{c.name}</b></div></td><td className="muted">{c.email}</td><td className="num">{c.cases}</td><td className="muted">{c.last}</td><td><Status s={c.status} /></td><td><Btn size="sm" icon={Eye} onClick={() => setView(c)}>View profile</Btn></td></tr>)}</tbody></table></div><Pager t={t} /></div>
      <Drawer open={!!view} onClose={() => setView(null)} title="Client profile">
        {view && <><div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 18 }}><Avatar name={view.name} size={64} /><div><h3 className="serif" style={{ fontSize: 22 }}>{view.name}</h3><div className="muted">{view.email}</div></div></div>
          {view.convs ? <><h3 style={{ margin: '10px 0' }}>Consultations</h3>{view.convs.map(c => <div className="list-row" key={c.id}><div className="grow"><b>{c.caseId || c.id}</b><span className="s">{c.problem}</span><span className="s">Shared: {c.shared?.join(', ') || 'nothing'}{c.thread?.some(m => m.file) ? ` · Documents: ${c.thread.filter(m => m.file).map(m => m.file).join(', ')}` : ''}</span></div><Status s={c.status === 'Accepted' ? 'In Progress' : 'Resolved'} /></div>)}</> : <>
          <h3 style={{ margin: '10px 0' }}>Assigned cases</h3>{Array.from({ length: view.cases }, (_, i) => <div className="list-row" key={i}><div className="grow"><b>PK-20{40 - i} · Sample matter</b><span className="s">Shared: summary, guidance</span></div><Status s={i ? 'Resolved' : 'In Progress'} /></div>)}
          <h3 style={{ margin: '18px 0 10px' }}>Shared documents</h3>{['Rent_Agreement_2024.pdf'].map(d => <div className="list-row" key={d}><FileCheck2 size={16} color="var(--gold)" /><b>{d}</b></div>)}
          <h3 style={{ margin: '18px 0 10px' }}>Communication history</h3><div className="tl-list">{[['Message: documents received', '2 days ago'], ['Consultation completed', '5 days ago'], ['Consultation accepted', '1 week ago']].map(([a, b]) => <div className="tl-item done" key={a}><div className="pt" /><b>{a}</b><span>{b}</span></div>)}</div></>}
          <Btn variant="primary" icon={MessageSquare} className="block" onClick={() => nav('/lawyer/messages')}>Open messages</Btn></>}
      </Drawer>
    </>
  )
}

// Requests sent from the citizen portal to this lawyer (shared store). Accepting opens the citizen's private chat.
function LiveRequests() {
  const { list, accept, decline, reply } = useConsults(); const toast = useToast()
  const [rej, setRej] = useState(null); const [msg, setMsg] = useState({})
  const mine = list.filter(c => (c.mine ?? c.lawyer?.name === DEMO_LAWYER) && c.status !== 'Cancelled')
  const who = c => c.client || (c.mine === undefined ? 'Muhammad Ali' : 'Citizen')
  if (!mine.length) return null
  return (
    <section className="card live-req" aria-label="Requests from the citizen portal" style={{ marginBottom: 18 }}>
      <div className="card-head"><h3>From the citizen portal</h3><Badge tone="success">Live</Badge></div>
      <p className="muted" style={{ fontSize: 13, margin: '-4px 0 12px' }}>You see only the problem description and the items the citizen agreed to share. Accepting opens a private chat where the citizen can share documents.</p>
      {mine.map(c => (
        <div key={c.id} className="list-row" style={{ alignItems: 'flex-start', gap: 14 }}>
          <Avatar name={who(c)} size={36} />
          <div className="grow"><b>{who(c)} · {c.id}</b><span className="s">{c.problem}</span>
            <span className="s" style={{ marginTop: 4 }}>Shared with consent: {c.shared?.length ? c.shared.join(', ') : 'nothing'} · via {c.source}</span>
            {c.status === 'Accepted' && <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><input className="input" style={{ maxWidth: 420 }} placeholder="Reply to the citizen…" aria-label={`Reply to ${who(c)} about ${c.id}`} value={msg[c.id] || ''} onChange={e => setMsg({ ...msg, [c.id]: e.target.value })} onKeyDown={e => { if (e.key === 'Enter' && (msg[c.id] || '').trim()) { reply(c.id, msg[c.id].trim()); setMsg({ ...msg, [c.id]: '' }); toast('Reply sent') } }} />
              <Btn size="sm" variant="primary" disabled={!(msg[c.id] || '').trim()} onClick={() => { reply(c.id, msg[c.id].trim()); setMsg({ ...msg, [c.id]: '' }); toast('Reply sent') }}>Send</Btn></div>}
            {c.thread?.some(m => m.file) && <span className="s" style={{ marginTop: 4 }}>Documents shared with you: {c.thread.filter(m => m.file).map(m => m.file).join(', ')}</span>}</div>
          <Status s={c.status === 'Pending' ? 'Pending' : c.status === 'Accepted' ? 'Accepted' : 'Rejected'} />
          {c.status === 'Pending' && <div style={{ display: 'flex', gap: 8 }}><Btn variant="success" icon={Check} onClick={async () => { try { await accept(c.id); toast('Accepted. The citizen can now chat and share documents.') } catch { /* shown */ } }}>Accept</Btn><Btn variant="danger" icon={X} onClick={() => setRej(c)}>Decline</Btn></div>}
        </div>))}
      <Confirm open={!!rej} onClose={() => setRej(null)} danger title="Decline this request?" confirmLabel="Decline" body="The citizen is told you cannot take this matter, and nothing more is shared with you." onConfirm={async () => { try { await decline(rej.id, 'Not available'); toast('Request declined', 'info') } catch { /* shown */ } }} />
    </section>
  )
}
