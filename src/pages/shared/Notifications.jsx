import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, CheckCheck, FolderOpen, MessageSquare, FileCheck2, Inbox, BadgeCheck, Settings2, Trash2, Mail, MailOpen, Megaphone, Send } from 'lucide-react'
import { PageHeader, Badge, Btn, Empty, useToast, Tabs, Field } from '../../components/ui'
import { useNotifs } from '../../components/notifs'
import { BROADCASTS } from '../../data/mock'
import { useApiMode } from '../../components/session'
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

// Admin: compose an announcement for citizens and/or lawyers. Delivery needs the back end, so it is only queued here.
function Announcements() {
  const [f, setF] = useState({ title: '', body: '', audience: 'All users', channel: 'In-app' })
  const apiMode = useApiMode()
  const [err, setErr] = useState({}); const [rows, setRows] = useState(apiMode ? [] : BROADCASTS)   // API mode: only announcements sent in this session
  const toast = useToast()
  const up = k => e => { setF({ ...f, [k]: e.target.value }); setErr({ ...err, [k]: undefined }) }
  const send = async () => {
    const e = {}
    if (f.title.trim().length < 5) e.title = 'Write a title of at least 5 characters.'
    if (f.body.trim().length < 15) e.body = 'Write a message of at least 15 characters.'
    setErr(e); if (Object.keys(e).length) return
    if (apiMode) {   // delivered in-app to every active account in the audience
      try {
        const r = await api.post('/admin/announcements', { audience: { 'All users': 'all', Citizens: 'citizen', Lawyers: 'lawyer' }[f.audience] || 'all', title: f.title.trim(), body: f.body.trim() })
        setRows(x => [{ id: `Sent to ${r.recipients}`, title: f.title.trim(), audience: f.audience, channel: 'In-app', date: 'Today', status: 'Sent' }, ...x])
        setF({ title: '', body: '', audience: f.audience, channel: f.channel })
        toast(`Announcement sent to ${r.recipients} account${r.recipients === 1 ? '' : 's'}.`)
      } catch (er) { toast(er.message, 'error') }
      return
    }
    setRows(r => [{ id: 'BR-' + (15 + r.length - 3), title: f.title.trim(), audience: f.audience, channel: f.channel, date: 'Today', status: 'Queued' }, ...r])
    setF({ title: '', body: '', audience: f.audience, channel: f.channel })
    toast('Announcement queued. It will be delivered when the back end is connected.', 'info')
  }
  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <section className="card" aria-label="Send an announcement">
        <div className="card-head"><h3 style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Megaphone size={18} color="var(--navy)" />Send an announcement</h3></div>
        <Field label="Title" error={err.title} required><input className="input" value={f.title} onChange={up('title')} maxLength={90} placeholder="e.g. Scheduled maintenance on Sunday" /></Field>
        <Field label="Message" error={err.body} required hint={`${f.body.length}/400`}><textarea className="textarea" value={f.body} onChange={up('body')} maxLength={400} placeholder="Keep it short and in plain language." /></Field>
        <div className="row">
          <Field label="Audience"><select className="select" value={f.audience} onChange={up('audience')}>{(apiMode ? ['All users', 'Citizens', 'Lawyers'] : ['All users', 'Citizens', 'Lawyers', 'Pending lawyers']).map(o => <option key={o}>{o}</option>)}</select></Field>
          <Field label="Channel"><select className="select" value={f.channel} onChange={up('channel')}>{(apiMode ? ['In-app'] : ['In-app', 'In-app + Email']).map(o => <option key={o}>{o}</option>)}</select></Field>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}><Btn variant="primary" icon={Send} onClick={send}>{apiMode ? 'Send announcement' : 'Queue announcement'}</Btn></div>
      </section>
      <section className="card" aria-label="Past announcements">
        <h3 style={{ marginBottom: 8 }}>Past announcements</h3>
        {rows.length === 0 && <p className="muted" style={{ fontSize: 13 }}>No announcements sent yet.</p>}
        {rows.map((r, i) => <div className="list-row" key={r.id + i}><div className="grow"><b>{r.title}</b><span className="s">{r.id} · {r.audience} · {r.channel} · {r.date}</span></div><Badge tone={r.status === 'Sent' ? 'success' : 'warning'} dot>{r.status}</Badge></div>)}
      </section>
    </div>
  )
}
