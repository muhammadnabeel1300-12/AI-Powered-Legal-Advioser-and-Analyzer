import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Clock, Video, MapPin, Plus, Info, Wallet } from 'lucide-react'
import { PageHeader, Btn, Badge, Modal, Field, Confirm, useToast, Empty, PageSkeleton } from '../../components/ui'
import { useApiMode } from '../../components/session'
import { useConsults } from '../../components/consults'
import { api } from '../../lib/api'
import { apptFromApi } from '../lawyer/Practice'

const NEED_API = <div className="card"><Empty kind="folder" title="Available with the server" text="Start the back end (see MONGODB_SETUP.md) to book and track real appointments and payments." /></div>

/* Citizen: appointments with lawyers whose consultation request was accepted (book, view, cancel). */
export function UserAppointments() {
  const apiMode = useApiMode(); const toast = useToast()
  const { list: consults } = useConsults()
  const accepted = consults.filter(c => c.status === 'Accepted')
  const [rows, setRows] = useState(null)
  const [form, setForm] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const [cancel, setCancel] = useState(null)
  const load = () => api.get('/appointments?limit=100').then(r => setRows(r.items.map(apptFromApi))).catch(e => { setRows([]); toast(e.message, 'error') })
  useEffect(() => { if (apiMode) load() }, [apiMode])
  if (!apiMode) return <><PageHeader title="My Appointments" desc="Meetings with your lawyers." />{NEED_API}</>
  const book = async () => {
    if (!form.when) return setErr('Choose a date and time.')
    setBusy(true); setErr('')
    try {
      await api.post('/appointments', { conversationId: form.conv, scheduledAt: new Date(form.when).toISOString(), mode: form.mode, durationMinutes: 30, notes: form.notes || null })
      toast('Appointment requested. The lawyer will confirm it.'); setForm(null); load()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <>
      <PageHeader title="My Appointments" desc="Meetings with lawyers who accepted your consultation request.">
        <Btn variant="primary" icon={Plus} disabled={!accepted.length} title={accepted.length ? undefined : 'A lawyer must accept your request first'}
          onClick={() => setForm({ conv: accepted[0]?.id, when: '', mode: 'online', notes: '' })}>Book appointment</Btn>
      </PageHeader>
      {!rows ? <PageSkeleton /> : rows.length === 0 ? <div className="card"><Empty kind="folder" title="No appointments yet" text={accepted.length ? 'Book a meeting with your lawyer.' : 'Send a consultation request first. You can book once a lawyer accepts.'} action={!accepted.length && <Link to="/user/lawyers" className="btn primary">Find a Lawyer</Link>} /></div> :
        <div className="card">{rows.map(a => (
          <div key={a.id} className="appt-row bordered">
            <span className="date-chip"><small>{a.mon}</small><b>{a.day}</b></span>
            <div className="grow"><b>{a.lawyer || 'Your lawyer'}</b><span><Clock size={13} aria-hidden="true" /> {a.date} · {a.time} · {a.mode === 'Online' ? <Video size={13} aria-hidden="true" /> : <MapPin size={13} aria-hidden="true" />} {a.mode}</span></div>
            <Badge tone={a.status === 'Upcoming' ? 'success' : a.status === 'Cancelled' ? 'danger' : ''}>{a.raw === 'requested' && a.status === 'Upcoming' ? 'Waiting for lawyer' : a.status}</Badge>
            {a.status === 'Upcoming' && <Btn size="sm" variant="danger" onClick={() => setCancel(a)}>Cancel</Btn>}
          </div>))}</div>}
      <Modal open={!!form} onClose={() => setForm(null)} label="Book an appointment">
        {form && <><h3>Book an appointment</h3>
          <Field label="Lawyer" required><select className="select" value={form.conv} onChange={e => setForm({ ...form, conv: e.target.value })}>{accepted.map(c => <option key={c.id} value={c.id}>{c.lawyer?.name}</option>)}</select></Field>
          <Field label="Date and time" required error={err} hint="At least 30 minutes from now, within 6 months."><input className="input" type="datetime-local" value={form.when} onChange={e => { setForm({ ...form, when: e.target.value }); setErr('') }} /></Field>
          <Field label="Meeting type"><select className="select" value={form.mode} onChange={e => setForm({ ...form, mode: e.target.value })}><option value="online">Online</option><option value="in_person">In person</option><option value="phone">Phone</option></select></Field>
          <Field label="Note for the lawyer (optional)"><input className="input" maxLength={300} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></Field>
          <div className="m-actions"><Btn onClick={() => setForm(null)}>Cancel</Btn><Btn variant="primary" icon={CalendarDays} onClick={book} disabled={busy} aria-busy={busy}>{busy ? 'Booking…' : 'Request appointment'}</Btn></div></>}
      </Modal>
      <Confirm open={!!cancel} onClose={() => setCancel(null)} danger title="Cancel this appointment?" confirmLabel="Cancel appointment" body={cancel && `Your ${cancel.date} meeting will be cancelled and the lawyer told.`}
        onConfirm={async () => { try { await api.patch(`/appointments/${cancel.id}`, { status: 'cancelled' }); toast('Appointment cancelled'); load() } catch (e) { toast(e.message, 'error') } setCancel(null) }} />
    </>
  )
}

const LABEL = { succeeded: ['Paid', 'success'], initiated: ['Not paid yet', 'warning'], pending: ['Processing', 'warning'], failed: ['Failed', 'danger'], cancelled: ['Cancelled', ''], refunded: ['Refunded', ''], partially_refunded: ['Part refunded', ''] }

/* Citizen: payment history. Amounts come from the server; nothing is marked paid without the payment provider. */
export function UserPayments() {
  const apiMode = useApiMode(); const toast = useToast()
  const [rows, setRows] = useState(null)
  const load = () => api.get('/payments?limit=100').then(r => setRows(r.items)).catch(e => { setRows([]); toast(e.message, 'error') })
  useEffect(() => { if (apiMode) load() }, [apiMode])
  if (!apiMode) return <><PageHeader title="Payment History" desc="Fees for your consultations." />{NEED_API}</>
  return (
    <>
      <PageHeader title="Payment History" desc="Fees for your consultations and appointments." />
      <div className="callout" style={{ marginBottom: 16, fontSize: 13 }}><Info size={16} /><span>Online payment (JazzCash, Easypaisa, PayFast, bank transfer) is planned. Until a gateway is connected no money is taken, and a payment shows as paid only after the provider confirms it. Card numbers and PINs are never stored here.</span></div>
      {!rows ? <PageSkeleton /> : rows.length === 0 ? <div className="card"><Empty kind="folder" title="No payments yet" text="Payments for consultations will appear here." /></div> :
        <div className="card"><div className="table-wrap"><table className="table"><thead><tr><th>Reference</th><th>For</th><th>Method</th><th>Amount</th><th>Date</th><th>Status</th><th /></tr></thead>
          <tbody>{rows.map(p => { const [l, tone] = LABEL[p.status] || [p.status, '']; return (
            <tr key={p.id}><td className="num">{p.reference}</td><td>{p.purpose === 'appointment' ? 'Appointment' : 'Consultation'}</td><td style={{ textTransform: 'capitalize' }}>{p.provider.replace('_', ' ')}</td>
              <td className="num">Rs {(p.amountMinor / 100).toLocaleString('en-PK')}</td><td>{new Date(p.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
              <td><Badge tone={tone}>{l}</Badge></td>
              <td>{(p.status === 'initiated' || p.status === 'pending') && <Btn size="sm" onClick={async () => { try { await api.post(`/payments/${p.id}/cancel`); toast('Payment cancelled'); load() } catch (e) { toast(e.message, 'error') } }}>Cancel</Btn>}</td></tr>) })}</tbody></table></div></div>}
      <p className="muted" style={{ fontSize: 12.5, marginTop: 12, display: 'flex', gap: 6, alignItems: 'center' }}><Wallet size={14} />Fees are set by each lawyer and shown on their profile.</p>
    </>
  )
}
