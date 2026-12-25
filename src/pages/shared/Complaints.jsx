import { useState, useEffect } from 'react'
import { MessageSquareWarning, Send, Plus } from 'lucide-react'
import { PageHeader, Btn, Badge, Empty, Field, PageSkeleton, useToast } from '../../components/ui'
import { useSession } from '../../components/session'
import { api, stamp } from '../../lib/api'
import { COMPLAINT_KINDS, COMPLAINT_STATUS } from '../../data/constants'

/* Citizens and lawyers report a problem and follow the answer. */
export function Complaints() {
  const { user } = useSession(); const toast = useToast()
  const [list, setList] = useState(null); const [lawyers, setLawyers] = useState([]); const [form, setForm] = useState(null); const [err, setErr] = useState({}); const [busy, setBusy] = useState(false); const [load, setLoad] = useState('')
  useEffect(() => {
    let on = true
    api.all('/complaints').then(r => on && setList(r.items)).catch(e => { if (on) { setList([]); setLoad(e.message) } })
    if (user.role === 'citizen') api.all('/conversations').then(r => on && setLawyers([...new Map(r.items.filter(c => c.lawyerId).map(c => [c.lawyerId, c.lawyer?.fullName || c.lawyerName || 'Lawyer'])).entries()])).catch(() => {})
    return () => { on = false }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const put = c => setList(l => l.map(x => x.id === c.id ? c : x))
  const send = async e => {
    e.preventDefault()
    const er = {}
    if (!form.kind) er.kind = 'Choose what it is about.'
    if (form.subject.trim().length < 5) er.subject = 'Write a short title (at least 5 letters).'
    if (form.body.trim().length < 15) er.body = 'Describe what happened (at least 15 letters).'
    setErr(er); if (Object.keys(er).length || busy) return
    setBusy(true)
    try { const c = await api.post('/complaints', { kind: form.kind, subject: form.subject, body: form.body, lawyerId: form.kind === 'lawyer' && form.lawyerId ? form.lawyerId : null }); setList(l => [c, ...l]); setForm(null); toast(`Complaint ${c.number} sent`) }
    catch (x) { setErr({ form: x.message }) }
    setBusy(false)
  }
  const up = k => e => { setForm({ ...form, [k]: e.target.value }); setErr({ ...err, [k]: undefined }) }
  if (!list) return <PageSkeleton />
  return (
    <>
      <PageHeader title="Help and complaints" desc="Report a problem to the administrators and read their answer here.">
        {!form && <Btn variant="primary" icon={Plus} onClick={() => setForm({ kind: '', subject: '', body: '', lawyerId: '' })}>New complaint</Btn>}
      </PageHeader>
      {load && <div className="callout danger" role="alert" style={{ marginBottom: 14 }}>{load}</div>}
      {form && <form className="card" onSubmit={send} noValidate style={{ marginBottom: 18 }}>
        <h2 style={{ fontSize: 17, marginBottom: 12 }}>New complaint</h2>
        <Field label="What is it about?" required error={err.kind}><select className="input" value={form.kind} onChange={up('kind')}><option value="">Choose</option>{Object.entries(COMPLAINT_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        {form.kind === 'lawyer' && lawyers.length > 0 && <Field label="Which lawyer?" hint="The lawyer is not told who complained."><select className="input" value={form.lawyerId} onChange={up('lawyerId')}><option value="">Not in this list</option>{lawyers.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></Field>}
        <Field label="Title" required error={err.subject}><input className="input" maxLength={120} value={form.subject} onChange={up('subject')} /></Field>
        <Field label="What happened?" required error={err.body} hint="Do not write passwords or card numbers."><textarea className="input" rows={5} maxLength={3000} value={form.body} onChange={up('body')} /></Field>
        {err.form && <div className="callout danger" role="alert" style={{ marginBottom: 10 }}>{err.form}</div>}
        <div style={{ display: 'flex', gap: 8 }}><Btn variant="primary" type="submit" icon={Send} disabled={busy}>{busy ? 'Sending…' : 'Send'}</Btn><Btn type="button" onClick={() => { setForm(null); setErr({}) }}>Cancel</Btn></div>
      </form>}
      {list.length === 0 && !form ? <div className="card"><Empty kind="bell" title="No complaints" text="If something does not work or somebody treated you badly, tell us." /></div> :
        list.map(c => <Thread key={c.id} c={c} onChange={put} />)}
    </>
  )
}

function Thread({ c, onChange }) {
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const toast = useToast()
  const add = async e => {
    e.preventDefault(); if (text.trim().length < 2 || busy) return
    setBusy(true)
    try { onChange(await api.post(`/complaints/${c.id}/replies`, { text })); setText('') } catch (x) { toast(x.message, 'error') }
    setBusy(false)
  }
  const [label, tone] = COMPLAINT_STATUS[c.status]
  return <section className="card cp" aria-label={`Complaint ${c.number}`}>
    <div className="cp-head"><MessageSquareWarning size={18} aria-hidden="true" /><div className="grow"><h2>{c.subject}</h2><span>{c.number} · {COMPLAINT_KINDS[c.kind]} · {stamp(c.createdAt)}</span></div><Badge tone={tone}>{label}</Badge></div>
    <p className="cp-body">{c.body}</p>
    {c.replies.map((r, i) => <div key={i} className={`cp-reply ${r.from}`}><b>{r.from === 'admin' ? 'Administrator' : 'You'}</b><small>{stamp(r.at)}</small><p>{r.text}</p></div>)}
    {c.status === 'closed' ? <p className="muted" style={{ fontSize: 13 }}>This complaint is closed.</p> :
      <form className="dv-ask" onSubmit={add}><input className="input" value={text} maxLength={3000} onChange={e => setText(e.target.value)} placeholder="Add a message" aria-label={`Add a message to ${c.number}`} /><Btn type="submit" icon={Send} disabled={busy || text.trim().length < 2}>Send</Btn></form>}
  </section>
}
