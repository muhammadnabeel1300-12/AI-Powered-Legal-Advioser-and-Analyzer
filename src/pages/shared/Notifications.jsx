import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, CheckCheck, FolderOpen, MessageSquare, FileCheck2, Inbox, BadgeCheck, Settings2, Trash2, Mail, MailOpen, Megaphone, Send } from 'lucide-react'
import { PageHeader, Badge, Btn, Empty, useToast, Tabs, Field } from '../../components/ui'
import { useNotifs } from '../../components/notifs'
import { api } from '../../lib/api'

const ICON = { 'Case updates': FolderOpen, 'Lawyer responses': MessageSquare, Documents: FileCheck2, Requests: Inbox, Verification: BadgeCheck, System: Settings2 }
const CATS = {
  user: ['Case updates', 'Lawyer responses', 'Documents', 'System'],
  lawyer: ['Requests', 'Case updates', 'Documents', 'Verification', 'System'],
  admin: ['Verification', 'Requests', 'System'],
}
const DESC = {
  user: 'Updates on your cases, replies from lawyers and AI document checks.',
  lawyer: 'New consultation requests, client documents, hearings and verification updates.',
  admin: 'Platform alerts for you, and announcements sent to citizens and lawyers.',
}

export default function Notifications({ portal = 'user' }) {
  const { items, unread, markRead, markAll, remove, restore } = useNotifs()
  const [tab, setTab] = useState('All')
  const toast = useToast()
  const tabs = ['All', 'Unread', ...CATS[portal]]
  const list = items.filter(n => tab === 'All' || (tab === 'Unread' ? n.unread : n.cat === tab))
  const del = n => { const snap = items; remove(n.id); toast('Notification deleted', 'info', { action: { label: 'Undo', run: () => restore(snap) } }) }
  return (
    <>
      <PageHeader eyebrow="Updates" title="Notifications" desc={DESC[portal]}>
        <Btn icon={CheckCheck} disabled={!unread} onClick={() => { markAll(); toast('All notifications marked as read') }}>Mark all as read</Btn>
      </PageHeader>
      <div className={portal === 'admin' ? 'grid g-7-5' : ''} style={{ alignItems: 'start' }}>
        <div>
          <Tabs id={`nt-${portal}`} value={tab} onChange={setTab} tabs={tabs.map(k => ({ key: k, label: k, count: k === 'All' ? items.length : k === 'Unread' ? unread : items.filter(n => n.cat === k).length }))} />
          <div className="card" style={{ padding: 8 }}>
            {list.length === 0 ? <Empty kind="bell" title={tab === 'Unread' ? 'No unread notifications' : 'Nothing here'} text={tab === 'Unread' ? 'You are all caught up.' : 'Notifications in this category will appear here.'} /> :
              list.map(n => { const I = ICON[n.cat] || Bell; return (
                <div key={n.id} className={`notif-row ${n.unread ? 'unread' : ''}`}>
                  <span className="ai"><I size={17} aria-hidden="true" /></span>
                  <Link to={n.to || '#'} className="grow" onClick={() => markRead(n.id)}>
                    <b>{n.t}{n.unread && <span className="sr-only"> (unread)</span>}</b>
                    <span className="muted">{n.d}</span>
                    <small><Badge>{n.cat}</Badge><time>{n.time}</time></small>
                  </Link>
                  <div className="row-actions">
                    <button className="ra" onClick={() => { markRead(n.id, !n.unread); toast(n.unread ? 'Marked as read' : 'Marked as unread', 'info') }} aria-label={n.unread ? `Mark “${n.t}” as read` : `Mark “${n.t}” as unread`} title={n.unread ? 'Mark as read' : 'Mark as unread'}>{n.unread ? <MailOpen size={16} /> : <Mail size={16} />}</button>
                    <button className="ra danger" onClick={() => del(n)} aria-label={`Delete “${n.t}”`} title="Delete"><Trash2 size={16} /></button>
                  </div>
                </div>) })}
          </div>
        </div>
        {portal === 'admin' && <Announcements />}
      </div>
    </>
  )
}

// Admin: compose an announcement for citizens and/or lawyers. Delivered inside the app to every active account in the audience.
function Announcements() {
  const [f, setF] = useState({ title: '', body: '', audience: 'All users' })
  const [err, setErr] = useState({}); const [rows, setRows] = useState([])   // sent since this page was opened; older ones are in the Audit Log
  const [busy, setBusy] = useState(false); const toast = useToast()
  const up = k => e => { setF({ ...f, [k]: e.target.value }); setErr({ ...err, [k]: undefined }) }
  const send = async () => {
    const e = {}
    if (f.title.trim().length < 5) e.title = 'Write a title of at least 5 characters.'
    if (f.body.trim().length < 15) e.body = 'Write a message of at least 15 characters.'
    setErr(e); if (Object.keys(e).length) return
    setBusy(true)
    try {
      const r = await api.post('/admin/announcements', { audience: { 'All users': 'all', Citizens: 'citizen', Lawyers: 'lawyer' }[f.audience], title: f.title.trim(), body: f.body.trim() })
      setRows(x => [{ title: f.title.trim(), audience: f.audience, n: r.recipients }, ...x])
      setF({ title: '', body: '', audience: f.audience })
      toast(`Announcement sent to ${r.recipients} account${r.recipients === 1 ? '' : 's'}.`)
    } catch (er) { toast(er.message, 'error') } finally { setBusy(false) }
  }
  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <section className="card" aria-label="Send an announcement">
        <div className="card-head"><h3 style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Megaphone size={18} color="var(--navy)" />Send an announcement</h3></div>
        <Field label="Title" error={err.title} required><input className="input" value={f.title} onChange={up('title')} maxLength={90} placeholder="e.g. Scheduled maintenance on Sunday" /></Field>
        <Field label="Message" error={err.body} required hint={`${f.body.length}/400`}><textarea className="textarea" value={f.body} onChange={up('body')} maxLength={400} placeholder="Keep it short and in plain language." /></Field>
        <div className="row">
          <Field label="Audience"><select className="select" value={f.audience} onChange={up('audience')}>{['All users', 'Citizens', 'Lawyers'].map(o => <option key={o}>{o}</option>)}</select></Field>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}><Btn variant="primary" icon={Send} onClick={send} disabled={busy} aria-busy={busy}>{busy ? 'Sending…' : 'Send announcement'}</Btn></div>
      </section>
      <section className="card" aria-label="Sent just now">
        <h3 style={{ marginBottom: 8 }}>Sent just now</h3>
        {rows.length === 0 && <p className="muted" style={{ fontSize: 13 }}>Announcements you send appear here. Older ones are in the Audit Log.</p>}
        {rows.map((r, i) => <div className="list-row" key={i}><div className="grow"><b>{r.title}</b><span className="s">{r.audience} · {r.n} account{r.n === 1 ? '' : 's'}</span></div><Badge tone="success" dot>Sent</Badge></div>)}
      </section>
    </div>
  )
}
