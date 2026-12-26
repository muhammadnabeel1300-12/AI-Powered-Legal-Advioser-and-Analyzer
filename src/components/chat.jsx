import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, Check, CheckCheck, Clock, FileText, Lock, MessageSquare, Paperclip, Search, Send, X } from 'lucide-react'
import { Avatar, Badge, Btn, useToast } from './ui'
import { useConsults } from './consults'
import { ago } from '../lib/api'
import { saveDocument } from '../lib/files'
import { ACCEPT, checkFile } from '../lib/validate'

/* The private chat between a citizen and a lawyer, shared by the Messages pages of both portals. */
const STATUS = { Pending: ['Pending', 'warning', Clock], Accepted: ['Accepted', 'success', Check], Declined: ['Rejected', 'danger', X], Closed: ['Closed', '', Lock] }
export function RequestStatus({ s }) { const [t, tone, icon] = STATUS[s] || [s, '']; return <Badge tone={tone} icon={icon}>{t}</Badge> }

const GROUPS = [['Pending requests', 'Pending'], ['Chats', 'Accepted'], ['Rejected and closed', 'Declined', 'Closed']]
const grouped = items => GROUPS.map(([title, ...s]) => [title, items.filter(c => s.includes(c.status))]).filter(([, l]) => l.length)
const WIDE = '(min-width:821px)'

// Which conversation is open: the one in the address, or on a wide screen an open chat first. What is on the screen counts as read.
export function useInbox(items) {
  const [params, setParams] = useSearchParams(); const { markRead, setLive } = useConsults()
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches)
  useEffect(() => { const m = window.matchMedia(WIDE), h = () => setWide(m.matches); m.addEventListener('change', h); return () => m.removeEventListener('change', h) }, [])
  useEffect(() => { setLive(true); return () => setLive(false) }, [setLive])
  const picked = items.find(c => c.id === params.get('c'))
  const c = picked || (wide ? items.find(x => x.status === 'Accepted') || items[0] : null)
  const id = c?.id, unread = c?.unread
  useEffect(() => {
    if (!id || !unread) return
    const read = () => { if (!document.hidden) markRead(id) }
    read(); document.addEventListener('visibilitychange', read); return () => document.removeEventListener('visibilitychange', read)
  }, [id, unread, markRead])
  return { c, chosen: !!picked, open: x => setParams({ c: x }), back: () => setParams({}) }
}

export function Inbox({ items, sel, onOpen, nameOf, who }) {
  const [q, setQ] = useState('')
  const shown = grouped(items.filter(c => (nameOf(c) + ' ' + c.problem).toLowerCase().includes(q.trim().toLowerCase())))
  return (
    <div className="chat2-list">
      <div className="chat2-search input-ic"><Search size={15} /><input type="search" className="input" placeholder={`Search ${who}`} value={q} onChange={e => setQ(e.target.value)} aria-label={`Search ${who}`} /></div>
      {shown.length === 0 && <p className="muted" style={{ padding: 16, fontSize: 13 }}>Nothing matches “{q}”.</p>}
      {shown.map(([title, list]) => <div key={title} role="group" aria-label={title}><div className="hist-group">{title} ({list.length})</div>
        {list.map(c => { const last = c.thread[c.thread.length - 1], open = c.status === 'Accepted'
          return <button key={c.id} type="button" onClick={() => onOpen(c.id)} aria-current={sel === c.id ? 'true' : undefined} className={`chat2-row ${sel === c.id ? 'on' : ''} ${c.unread ? 'new' : ''}`}>
            <Avatar name={nameOf(c)} size={40} />
            <span className="chat2-row-t"><b>{nameOf(c)}</b><small>{last ? `${last.own ? 'You: ' : ''}${last.file && !last.t ? last.file : last.t}` : c.problem}</small></span>
            <span className="chat2-row-r"><small>{ago(c.lastAt)}</small>
              <span>{open ? <MessageSquare size={15} className="ok" role="img" aria-label="Chat is open" /> : <Lock size={14} role="img" aria-label="Chat is locked" />}{c.unread > 0 ? <i className="chat2-n">{c.unread}<span className="sr-only"> unread</span></i> : <RequestStatus s={c.status} />}</span></span>
          </button> })}</div>)}
    </div>
  )
}

export function ChatHead({ name, c, sub, onBack, children }) {
  return (
    <header className="chat2-head">
      <button type="button" className="icon-btn chat2-back" onClick={onBack} aria-label="Back to all conversations"><ArrowLeft size={18} /></button>
      <Avatar name={name} size={40} />
      <div className="chat2-who"><h2>{name}</h2><small className="muted">{sub}</small></div>
      <RequestStatus s={c.status} />
      {children && <div className="chat2-acts">{children}</div>}
    </header>
  )
}

const dayOf = at => new Date(at).toDateString()
const dayName = at => { const d = new Date(at), n = new Date(); if (dayOf(d) === dayOf(n)) return 'Today'; n.setDate(n.getDate() - 1); return dayOf(d) === dayOf(n) ? 'Yesterday' : d.toLocaleDateString('en-PK', { day: 'numeric', month: 'long', year: 'numeric' }) }
const clock = at => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

// Messages with day, time and read marks, and the field to write. A closed consultation can be read but not continued.
export function Thread({ c, name, onSend }) {
  const [t, setT] = useState(''); const [busy, setBusy] = useState(false); const box = useRef(null); const input = useRef(null); const toast = useToast()
  const n = c.thread.length
  useEffect(() => { const b = box.current; if (b) b.scrollTop = b.scrollHeight }, [n])
  const go = async (text, file) => { setBusy(true); try { await onSend(text, file); return true } catch { return false } finally { setBusy(false) } }      // the error was already shown
  const post = async () => { const text = t.trim(); if (!text || busy) return; if (await go(text)) setT(''); input.current?.focus() }
  const share = async f => { if (!f || busy) return; const er = checkFile(f); if (er) return toast(er, 'error'); if (await go('Shared a document privately', f)) toast(`${f.name} shared privately with ${name}`) }
  const download = async m => { try { await saveDocument(m.docId, m.file) } catch (e) { toast(e.message, 'error') } }
  return <>
    <div className="chat2-thread" ref={box} role="log" aria-live="polite" tabIndex={0} aria-label={`Messages with ${name}`}>
      {c.thread.map((m, i) => <div key={m.id} className="chat2-item">
        {(i === 0 || dayOf(c.thread[i - 1].at) !== dayOf(m.at)) && <div className="chat2-day"><span>{dayName(m.at)}</span></div>}
        <div className={`bubble ${m.own ? 'me' : ''}`}><span className="sr-only">{m.own ? 'You' : name}: </span>
          {m.file && <button type="button" className="bubble-file" onClick={() => download(m)} title="Download" aria-label={`Download ${m.file}`}><FileText size={13} />{m.file}<Lock size={11} aria-label="private" /></button>}{m.t}
          <span className="chat2-time"><time dateTime={m.at}>{clock(m.at)}</time>{m.own && (m.seen ? <CheckCheck size={14} role="img" aria-label="Read" /> : <Check size={14} role="img" aria-label="Sent, not read yet" />)}</span>
        </div></div>)}
    </div>
    {c.status === 'Accepted' ? <div className="chat2-write">
      <label className="icon-btn" style={{ cursor: 'pointer' }} title="Share a document privately" tabIndex={0} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), e.currentTarget.querySelector('input').click())}><Paperclip size={18} /><span className="sr-only">Share a document with {name}</span><input type="file" hidden accept={ACCEPT} onChange={e => { share(e.target.files[0]); e.target.value = '' }} /></label>
      <input ref={input} className="input" placeholder="Write a message…" value={t} maxLength={1000} onChange={e => setT(e.target.value)} onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && post()} aria-label={`Message to ${name}`} />
      <Btn variant="primary" icon={Send} disabled={!t.trim() || busy} aria-busy={busy} onClick={post}>{busy ? 'Sending…' : 'Send'}</Btn>
    </div> : <p className="chat2-closed"><Lock size={14} aria-hidden="true" />This consultation is closed. You can read the messages, but not write new ones.</p>}
  </>
}
