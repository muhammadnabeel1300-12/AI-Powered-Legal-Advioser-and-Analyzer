import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, X, Eye, MessageSquare } from 'lucide-react'
import { PageHeader, Tabs, Btn, Avatar, Status, useTable, SearchBox, Th, Pager, Drawer, Confirm, useToast, Empty, Field, PageSkeleton } from '../../components/ui'
import { useConsults } from '../../components/consults'

// Consultation requests citizens sent to this lawyer. Accepting opens the private chat.
const LABEL = { Pending: 'New', Accepted: 'Accepted', Declined: 'Declined', Closed: 'Closed' }
export function Requests() {
  const { list, loading, accept, decline, reply } = useConsults(); const toast = useToast()
  const [tab, setTab] = useState('New'); const [rej, setRej] = useState(null); const [why, setWhy] = useState(''); const [acc, setAcc] = useState(null); const [msg, setMsg] = useState({})
  const mine = list.filter(c => c.mine && LABEL[c.status])
  const shown = mine.filter(c => LABEL[c.status] === tab)
  const send = async c => { const t = (msg[c.id] || '').trim(); if (!t) return; try { await reply(c.id, t); setMsg(m => ({ ...m, [c.id]: '' })); toast('Reply sent') } catch { /* shown */ } }
  return (
    <>
      <PageHeader eyebrow="Practice" title="Consultation Requests" desc="You see only the problem description and the items the citizen agreed to share. Accepting opens a private chat." />
      <Tabs id="rq" value={tab} onChange={setTab} tabs={Object.values(LABEL).map(k => ({ key: k, label: k, count: mine.filter(c => LABEL[c.status] === k).length }))} />
      {loading ? <PageSkeleton /> : shown.length === 0 ? <div className="card"><Empty kind="doc" title={`No ${tab.toLowerCase()} requests`} text="Requests that citizens send you appear here." /></div> :
        <section className="card live-req" aria-label={`${tab} requests`}>
          {shown.map(c => (
            <div key={c.id} className="list-row" style={{ alignItems: 'flex-start', gap: 14 }}>
              <Avatar name={c.client || 'Citizen'} size={36} />
              <div className="grow"><b>{c.client || 'Citizen'}{c.caseId ? ` · ${c.caseId}` : ''} <span className="muted" style={{ fontWeight: 500, fontSize: 12 }}>{c.when}</span></b><span className="s" style={{ display: 'block' }}>{c.problem}</span>
                <span className="s" style={{ display: 'block', marginTop: 4 }}>Shared with consent: {c.shared?.length ? c.shared.join(', ') : 'nothing'} · via {c.source}</span>
                {c.status === 'Accepted' && <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><input className="input" style={{ maxWidth: 420 }} placeholder="Reply to the citizen…" aria-label={`Reply to ${c.client || 'the citizen'}`} value={msg[c.id] || ''} maxLength={1000} onChange={e => setMsg({ ...msg, [c.id]: e.target.value })} onKeyDown={e => e.key === 'Enter' && send(c)} />
                  <Btn size="sm" variant="primary" disabled={!(msg[c.id] || '').trim()} onClick={() => send(c)}>Send</Btn></div>}
                {c.thread?.some(m => m.file) && <span className="s" style={{ display: 'block', marginTop: 4 }}>Documents in this chat: {c.thread.filter(m => m.file).map(m => m.file).join(', ')}</span>}</div>
              {c.status === 'Pending' ? <div style={{ display: 'flex', gap: 8 }}><Btn variant="success" icon={Check} onClick={() => setAcc(c)}>Accept</Btn><Btn variant="danger" icon={X} onClick={() => { setWhy(''); setRej(c) }}>Decline</Btn></div> : <Status s={c.status === 'Declined' ? 'Rejected' : c.status} />}
            </div>))}
        </section>}
      <Confirm open={!!acc} onClose={() => setAcc(null)} title="Accept this consultation?" confirmLabel="Accept" body={`${acc?.client || 'The citizen'} will be notified and a private chat opens.`} onConfirm={async () => { try { await accept(acc.id); toast('Accepted. The citizen can now chat and share documents.') } catch { /* shown */ } }} />
      <Confirm open={!!rej} onClose={() => setRej(null)} danger title="Decline this request?" confirmLabel="Decline" body="The citizen is told you cannot take this matter, and nothing more is shared with you."
        onConfirm={async () => { try { await decline(rej.id, why.trim() || null); toast('Request declined', 'info') } catch { /* shown */ } }}><div style={{ marginTop: 12 }}><Field label="Message to the citizen (optional)"><textarea className="textarea" maxLength={500} value={why} onChange={e => setWhy(e.target.value)} /></Field></div></Confirm>
    </>
  )
}

export function Clients() {
  const [view, setView] = useState(null); const nav = useNavigate()
  const { list } = useConsults()
  // one row per citizen with an accepted (or finished) request to this lawyer
  const real = Object.values(list.filter(c => c.mine && (c.status === 'Accepted' || c.status === 'Closed')).reduce((m, c) => {
    const k = c.clientId; m[k] = m[k] || { id: k, name: c.client || 'Client', cases: 0, last: c.when, status: 'Inactive', convs: [] }
    if (c.status === 'Accepted') m[k].status = 'Active'
    m[k].cases += c.caseId ? 1 : 0; m[k].convs.push(c); return m }, {}))
  const t = useTable(real, { searchKeys: ['name'], pageSize: 6 })
  return (
    <>
      <PageHeader eyebrow="Practice" title="Clients" desc="People with an accepted consultation or an active shared case." />
      <div className="tbl-wrap"><div className="tbl-bar"><SearchBox value={t.q} onChange={t.setQ} placeholder="Search clients" /></div>
        <div className="tbl-scroll"><table><thead><tr><Th t={t} k="name">Client</Th><Th t={t} k="cases">Cases</Th><Th>Last activity</Th><Th t={t} k="status">Status</Th><Th /></tr></thead>
          <tbody>{t.view.length === 0 && <tr><td colSpan={5}><Empty kind="people" title="No clients yet" text="A citizen becomes your client when you accept their consultation request." /></td></tr>}{t.view.map(c => <tr key={c.id}><td><div className="cell-user"><Avatar name={c.name} size={34} /><b>{c.name}</b></div></td><td className="num">{c.cases}</td><td className="muted">{c.last}</td><td><Status s={c.status} /></td><td><Btn size="sm" icon={Eye} onClick={() => setView(c)}>View profile</Btn></td></tr>)}</tbody></table></div><Pager t={t} /></div>
      <Drawer open={!!view} onClose={() => setView(null)} title="Client profile">
        {view && <><div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 18 }}><Avatar name={view.name} size={64} /><div><h3 className="serif" style={{ fontSize: 22 }}>{view.name}</h3><div className="muted">Contact details are shown only if the client shares them in the chat.</div></div></div>
          <h3 style={{ margin: '10px 0' }}>Consultations</h3>{view.convs.map(c => <div className="list-row" key={c.id}><div className="grow"><b>{c.caseId || 'Consultation'}</b><span className="s">{c.problem}</span><span className="s">Shared: {c.shared?.join(', ') || 'nothing'}{c.thread?.some(m => m.file) ? ` · Documents: ${c.thread.filter(m => m.file).map(m => m.file).join(', ')}` : ''}</span></div><Status s={c.status === 'Accepted' ? 'In Progress' : 'Resolved'} /></div>)}
          <Btn variant="primary" icon={MessageSquare} className="block" onClick={() => nav('/lawyer/messages')}>Open messages</Btn></>}
      </Drawer>
    </>
  )
}
