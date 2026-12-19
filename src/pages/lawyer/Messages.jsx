import { useState, useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileText, Lock, Paperclip, Send, FolderOpen, ShieldCheck, Search } from 'lucide-react'
import { PageHeader, Btn, Badge, Avatar, Empty, useToast } from '../../components/ui'
import { useConsults, DEMO_LAWYER } from '../../components/consults'
import { checkFile } from '../user/Other'
import { LAWYER_THREADS } from '../../data/mock'

/* Private chats with clients. A chat exists only for an accepted consultation request.
   Requests the citizen portal sends to the demo lawyer come from the shared store (consults.jsx). */
export function LawyerMessages() {
  const { list, reply, live: apiMode } = useConsults()
  const [params] = useSearchParams()
  const [local, setLocal] = useState(apiMode ? [] : LAWYER_THREADS)   // sample chats only in demo mode
  const live = list.filter(c => (c.mine ?? c.lawyer?.name === DEMO_LAWYER) && c.status === 'Accepted')
    .map(c => ({ id: c.id, client: c.client || (apiMode ? 'Citizen' : 'Muhammad Ali'), caseId: c.caseId, topic: c.problem, when: c.when, shared: c.shared || [], thread: c.thread, live: true }))
  const all = [...live, ...local]
  const [q, setQ] = useState('')
  const shown = all.filter(c => (c.client + c.topic).toLowerCase().includes(q.toLowerCase()))
  const [sel, setSel] = useState(params.get('c') || all[0]?.id)
  const [t, setT] = useState('')
  const toast = useToast(); const end = useRef(null)
  const c = all.find(x => x.id === sel) || all[0]
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [c?.thread.length, sel])
  const add = async (msg, fileObj) => {
    if (c.live) await reply(c.id, msg.t, msg.file, fileObj)
    else setLocal(l => l.map(x => x.id === c.id ? { ...x, thread: [...x.thread, { w: 'L', ...msg }] } : x))
  }
  const post = async () => { if (!t.trim()) return; const text = t.trim(); setT(''); try { await add({ t: text }); toast('Message sent') } catch { setT(text) } }
  const share = async f => { if (!f) return; const er = checkFile(f); if (er) return toast(er, 'error'); try { await add({ t: 'Shared a document privately', file: f.name }, f) } catch { return } toast(`${f.name} shared privately with ${c.client}`) }
  const docs = c ? c.thread.filter(m => m.file) : []
  return (
    <>
      <PageHeader eyebrow="Communication" title="Messages" desc="Private chats with clients whose consultation requests you accepted. Documents shared here are visible only to you and the client." />
      {all.length === 0 ? <div className="card"><Empty kind="people" title="No conversations yet" text="Accept a consultation request to open a private chat with the client." action={<Link to="/lawyer/requests" className="btn primary">Open requests</Link>} /></div> :
      <div className="msg-grid">
        <div className="card msg-list" style={{ padding: 0 }}>
          <div style={{ padding: 12, borderBottom: '1px solid var(--line)' }}><div className="input-ic"><Search size={15} /><input className="input" placeholder="Search clients" value={q} onChange={e => setQ(e.target.value)} aria-label="Search conversations" /></div></div>
          <div role="group" aria-label="Conversations">
            {shown.length === 0 && <p className="muted" style={{ padding: 16, fontSize: 13 }}>No client matches “{q}”.</p>}
            {shown.map(x => <button key={x.id} onClick={() => setSel(x.id)} aria-current={c.id === x.id ? 'true' : undefined} className={`hist-item ${c.id === x.id ? 'on' : ''}`} style={{ display: 'flex', gap: 10, alignItems: 'center', borderRadius: 0, padding: 14 }}>
              <Avatar name={x.client} size={38} /><span style={{ flex: 1, minWidth: 0 }}><b style={{ color: 'var(--text)', fontSize: 13.5, display: 'flex', gap: 6, alignItems: 'center' }}>{x.client}{x.live && <Badge tone="success">Live</Badge>}</b>
                <small style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>{x.thread.length ? x.thread[x.thread.length - 1].t : x.topic}</small></span><span className="muted" style={{ fontSize: 11 }}>{x.when}</span></button>)}
          </div>
        </div>
        <div className="card" style={{ padding: 0, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 500 }}>
          <div style={{ padding: 14, borderBottom: '1px solid var(--line)', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <Avatar name={c.client} size={34} /><b>{c.client}</b><Badge tone="success">Accepted</Badge><span className="muted" style={{ fontSize: 12 }}>{c.id}{c.caseId ? ` · ${c.caseId}` : ''}</span>
            {c.caseId && <Link to={`/lawyer/cases/${c.caseId}`} className="btn ghost sm" style={{ marginLeft: 'auto' }}><FolderOpen size={14} />Open case</Link>}
          </div>
          <div className="req-sum"><b>Request:</b> {c.topic}<div className="muted" style={{ fontSize: 12, marginTop: 4 }}><ShieldCheck size={12} style={{ verticalAlign: -2 }} /> Shared with consent: {c.shared.length ? c.shared.join(', ') : 'nothing yet'}</div></div>
          <div style={{ flex: 1, padding: 18, display: 'grid', gap: 8, alignContent: 'start', overflowY: 'auto', maxHeight: 420 }} role="log" aria-live="polite" aria-label={`Conversation with ${c.client}`}>
            {c.thread.map((m, i) => <div key={i} className={`bubble ${m.w === 'L' ? 'me' : ''}`}>{m.file && <span className="bubble-file"><FileText size={13} />{m.file}<Lock size={11} aria-label="private" /></span>}{m.t}</div>)}
            <div ref={end} />
          </div>
          <div style={{ padding: 12, borderTop: '1px solid var(--line)', display: 'flex', gap: 8, alignItems: 'center' }}>
            <label className="icon-btn" style={{ cursor: 'pointer' }} title="Share a document privately with this client" tabIndex={0} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), e.currentTarget.querySelector('input').click())}><Paperclip size={18} /><span className="sr-only">Share a document with {c.client}</span><input type="file" hidden accept=".pdf,.jpg,.jpeg,.png" onChange={e => { share(e.target.files[0]); e.target.value = '' }} /></label>
            <input className="input" placeholder={`Write to ${c.client}…`} value={t} maxLength={1000} onChange={e => setT(e.target.value)} onKeyDown={e => e.key === 'Enter' && post()} aria-label={`Message to ${c.client}`} />
            <Btn variant="primary" icon={Send} disabled={!t.trim()} onClick={post}>Send</Btn>
          </div>
        </div>
        <aside className="card msg-side">
          <h3 style={{ marginBottom: 8 }}>Shared in this chat</h3>
          {docs.length === 0 ? <p className="muted" style={{ fontSize: 13 }}>No documents yet. Documents the client shares here appear in this list.</p> :
            docs.map((m, i) => <div className="list-row" key={i}><span className="ico"><FileText size={15} /></span><div className="grow"><b style={{ fontSize: 13 }}>{m.file}</b><span className="s">{m.w === 'L' ? 'Shared by you' : `Shared by ${c.client}`}</span></div></div>)}
          <div className="callout gold" style={{ fontSize: 12, marginTop: 12 }}><Lock size={14} />If the client withdraws consent, this chat and its documents close for you.</div>
        </aside>
      </div>}
    </>
  )
}
