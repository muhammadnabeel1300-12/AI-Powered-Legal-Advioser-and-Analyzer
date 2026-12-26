import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, FileText, FolderOpen, Lock, ShieldCheck, X } from 'lucide-react'
import { Btn, Confirm, Empty, Field, PageHeader, PageSkeleton, useToast } from '../../components/ui'
import { useConsults } from '../../components/consults'
import { ChatHead, Inbox, Thread, useInbox } from '../../components/chat'
import { saveDocument } from '../../lib/files'

const date = at => new Date(at).toLocaleDateString('en-PK', { day: 'numeric', month: 'long', year: 'numeric' })

/* Requests from citizens and the private chats. A chat opens only when this lawyer accepts the request. */
export function LawyerMessages() {
  const { list, loading, reply, accept, decline } = useConsults()
  const items = list.filter(c => c.mine && c.status !== 'Cancelled').map(c => ({ ...c, client: c.client || 'Citizen' }))
  const { c, open, back, chosen } = useInbox(items)
  const [rej, setRej] = useState(null); const [why, setWhy] = useState(''); const [busy, setBusy] = useState(false)
  const toast = useToast()
  const take = async () => { setBusy(true); try { await accept(c.id); open(c.id); toast('Accepted. The chat is open for both of you.') } catch { /* shown */ } finally { setBusy(false) } }
  const refuse = async () => { try { await decline(rej.id, why.trim() || null); toast('Request rejected', 'info') } catch { /* shown */ } }
  const download = async m => { try { await saveDocument(m.docId, m.file) } catch (e) { toast(e.message, 'error') } }
  const docs = c ? c.thread.filter(m => m.file) : []; const who = c?.citizen || {}
  return (
    <>
      <PageHeader eyebrow="Communication" title="Messages" desc="Requests from citizens and your private chats. Accepting a request opens the chat for both of you." />
      {loading ? <PageSkeleton /> : items.length === 0 ? <div className="card"><Empty kind="people" title="No requests yet" text="When a citizen sends you a request, it appears here. You can accept or reject it." /></div> :
      <div className={`card chat2 ${chosen ? 'has-open' : ''}`}>
        <Inbox items={items} sel={c?.id} onOpen={open} nameOf={x => x.client} who="citizens" />
        {c && <section className="chat2-main" aria-label={`Conversation with ${c.client}`}>
          <ChatHead name={c.client} c={c} onBack={back} sub={[who.memberSince && `Member since ${date(who.memberSince)}`, who.city, who.phone, who.email].filter(Boolean).join(' · ')}>
            {c.caseId && c.status === 'Accepted' && <Link to={`/lawyer/cases/${c.caseId}`} className="btn ghost sm"><FolderOpen size={14} />Open case</Link>}
          </ChatHead>
          {c.status === 'Accepted' || c.status === 'Closed' ? <>
            <div className="req-sum"><b>Request:</b> {c.problem}<div className="muted" style={{ fontSize: 12, marginTop: 4 }}><ShieldCheck size={12} style={{ verticalAlign: -2 }} aria-hidden="true" /> Shared with consent: {c.shared.length ? c.shared.join(', ') : 'nothing'}</div>
              {docs.length > 0 && <details className="chat2-docs"><summary>Documents in this chat ({docs.length})</summary>{docs.map(m => <button key={m.id} type="button" className="btn sm" onClick={() => download(m)} aria-label={`Download ${m.file}`}><FileText size={13} />{m.file}</button>)}</details>}</div>
            <Thread key={c.id} c={c} name={c.client} onSend={(t, f) => reply(c.id, t, null, f)} />
          </> : <div className="chat2-req">
            <div className="chat2-lock"><Lock size={18} aria-hidden="true" /><span>{c.status === 'Pending' ? 'The chat is locked until you accept this request.' : 'You rejected this request. The chat stays locked.'}</span></div>
            <h3>What {c.client} needs</h3><p>{c.problem}</p>
            <dl className="kv">
              <dt>Sent</dt><dd>{date(c.createdAt)} ({c.when.toLowerCase()})</dd>
              <dt>Meeting</dt><dd>{[c.mode === 'in_person' ? 'In person' : c.mode === 'online' ? 'Online' : null, c.time].filter(Boolean).join(', ') || 'No preference'}</dd>
              <dt>Case</dt><dd>{c.caseId || 'None connected'}</dd>
              <dt>Shared with you</dt><dd>{c.shared.length ? c.shared.join(', ') : 'Nothing'}</dd>
              {c.reason && <><dt>Your message</dt><dd>{c.reason}</dd></>}
            </dl>
            {c.status === 'Pending' && <div className="chat2-answer"><Btn variant="primary" icon={Check} disabled={busy} aria-busy={busy} onClick={take}>{busy ? 'Accepting…' : 'Accept'}</Btn><Btn variant="danger" icon={X} disabled={busy} onClick={() => { setWhy(''); setRej(c) }}>Reject</Btn></div>}
          </div>}
        </section>}
      </div>}
      <Confirm open={!!rej} onClose={() => setRej(null)} danger title="Reject this request?" confirmLabel="Reject" body={`${rej?.client || 'The citizen'} is told that you cannot take this matter. The chat stays locked.`} onConfirm={refuse}>
        <div style={{ marginTop: 12 }}><Field label="Message to the citizen (optional)"><textarea className="textarea" maxLength={500} value={why} onChange={e => setWhy(e.target.value)} /></Field></div></Confirm>
    </>
  )
}
