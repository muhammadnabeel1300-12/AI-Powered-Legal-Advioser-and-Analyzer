import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '../../components/session'
import { PasswordForm, TwoFactor, NotificationPrefs, lastSignIn } from '../../components/account'
import { api } from '../../lib/api'
import { saveDocument } from '../../lib/files'
import { ACCEPT, checkFile, nameError, PK_MOBILE } from '../../lib/validate'
import { apptFromApi } from './Practice'
import { FileText, Upload, ChevronLeft, ChevronRight, Trash2, Download, ShieldCheck } from 'lucide-react'
import { PageHeader, Btn, Tabs, useToast, Switch, Field, Confirm, Empty, PageSkeleton } from '../../components/ui'

// the lawyer's own files (verification credentials and other uploads)
const PURPOSE = { verification: 'Credential', case: 'Case', chat: 'Chat', personal: 'Personal', ai_analysis: 'Personal' }
export function LawyerDocuments() {
  const [rows, setRows] = useState(null); const [del, setDel] = useState(null); const toast = useToast()
  const load = () => api.all('/documents').then(r => setRows(r.items)).catch(e => { setRows([]); toast(e.message, 'error') })
  useEffect(() => { load() }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const { user, reload } = useSession(); const st = user.lawyer?.verificationStatus
  // while the application is open the file is attached to it, so an administrator sees it
  const open = st !== 'approved' && st !== 'suspended'
  const upload = async f => { if (!f) return; const er = checkFile(f, open); if (er) return toast(er, 'error')
    try { const d = await api.upload('/documents', f, { purpose: open ? 'verification' : 'personal' }); if (open) { await api.post('/lawyers/me/verification', { documents: [{ kind: 'other', documentId: d.id }] }); await reload() } toast(open ? 'Uploaded and sent for verification' : 'Uploaded'); load() } catch (e) { toast(e.message, 'error') } }
  const download = async d => { try { await saveDocument(d.id, d.fileName) } catch (e) { toast(e.message, 'error') } }
  if (!rows) return <PageSkeleton />
  return (
    <>
      <PageHeader eyebrow="Identity" title="Documents" desc="Credentials used for verification and files you have uploaded.">
        <label className="btn primary"><Upload size={16} />Upload<input type="file" hidden accept={open ? '.pdf,.jpg,.jpeg,.png' : ACCEPT} onChange={e => { upload(e.target.files[0]); e.target.value = '' }} /></label>
      </PageHeader>
      {rows.length === 0 ? <div className="card"><Empty kind="doc" title="No documents yet" text="Upload your licence and certificates so an administrator can verify you." /></div> :
        <div className="grid g2">{rows.map(d => <div className="card hover tight" key={d.id} style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <span className="ico gold" style={{ width: 44, height: 44 }}><FileText size={19} /></span><div style={{ flex: 1, minWidth: 0 }}><Link to={d.id} style={{ fontWeight: 700 }}>{d.fileName}</Link><div className="muted" style={{ fontSize: 12.5 }}>{PURPOSE[d.purpose] || d.purpose} · {new Date(d.createdAt).toLocaleDateString('en-GB')}</div></div>
          <div className="row-actions"><button className="ra" aria-label={`Download ${d.fileName}`} onClick={() => download(d)}><Download size={16} /></button><button className="ra danger" aria-label={`Delete ${d.fileName}`} onClick={() => setDel(d)}><Trash2 size={16} /></button></div></div>)}</div>}
      <Confirm open={!!del} onClose={() => setDel(null)} danger title="Delete document?" body={`${del?.fileName} will be removed.`} confirmLabel="Delete" onConfirm={async () => { try { await api.del(`/documents/${del.id}`); toast('Deleted', 'error'); load() } catch (e) { toast(e.message, 'error') } }} />
    </>
  )
}

// this month's real appointments
export function Calendar() {
  const [list, setList] = useState(null); const [off, setOff] = useState(0)
  useEffect(() => { api.all('/appointments').then(r => setList(r.items.filter(a => a.status !== 'cancelled'))).catch(() => setList([])) }, [])
  if (!list) return <PageSkeleton />
  const now = new Date(), base = new Date(now.getFullYear(), now.getMonth() + off, 1)
  const days = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate(), lead = (base.getDay() + 6) % 7
  const inMonth = list.filter(a => { const d = new Date(a.scheduledAt); return d.getFullYear() === base.getFullYear() && d.getMonth() === base.getMonth() })
  const byDay = inMonth.reduce((m, a) => { const d = new Date(a.scheduledAt).getDate(); (m[d] = m[d] || []).push(a); return m }, {})
  const up = list.map(apptFromApi).filter(a => a.status === 'Upcoming')
  const isToday = d => off === 0 && d === now.getDate()
  return (
    <>
      <PageHeader eyebrow="Practice" title="Calendar" desc="Your appointments with clients." />
      <div className="grid g-8-4">
        <div className="card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}><button className="icon-btn" aria-label="Previous month" onClick={() => setOff(off - 1)}><ChevronLeft size={18} /></button><h2 className="serif" style={{ fontSize: 22, fontWeight: 600, flex: 1 }}>{base.toLocaleString('en-GB', { month: 'long', year: 'numeric' })}</h2><button className="icon-btn" aria-label="Next month" onClick={() => setOff(off + 1)}><ChevronRight size={18} /></button></div>
          <div className="cal-head">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <div key={d}>{d}</div>)}</div>
          <div className="cal-grid">{Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => { const d = i - lead + 1; const ok = d >= 1 && d <= days
            return <div key={i} className={`cal-cell ${ok ? '' : 'out'} ${ok && isToday(d) ? 'today' : ''}`}>{ok && <><div className="dn">{d}</div>{(byDay[d] || []).map(a => <div key={a.id} className="ev c">{new Date(a.scheduledAt).toLocaleTimeString('en-PK', { hour: 'numeric', minute: '2-digit' })} · {a.citizenName || 'Client'}</div>)}</>}</div> })}</div>
        </div>
        <div className="card" style={{ alignSelf: 'start' }}><h3 style={{ marginBottom: 12 }}>Upcoming</h3>
          {up.length === 0 ? <p className="muted" style={{ fontSize: 13 }}>No upcoming appointments.</p> : up.map(a => <div className="list-row" key={a.id}><span style={{ width: 4, alignSelf: 'stretch', borderRadius: 3, background: 'var(--royal)' }} /><div className="grow"><b style={{ fontSize: 13 }}>{a.client} · {a.mode}</b><span className="s">{a.date} · {a.time}</span></div></div>)}</div>
      </div>
    </>
  )
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export function LawyerSettings() {
  const [tab, setTab] = useState(new URLSearchParams(window.location.search).get('tab') === 'Security' ? 'Security' : 'Personal'); const toast = useToast()
  const { user, reload } = useSession()
  const [lp, setLp] = useState(null); const [f, setF] = useState(null); const [err, setErr] = useState({}); const [busy, setBusy] = useState(false)
  const fill = l => { setLp(l); setF({ name: user.fullName, phone: user.phone ? `0${user.phone.slice(3, 6)} ${user.phone.slice(6)}` : '', spec: l.specialization || '', exp: String(l.experienceYears ?? ''), fee: String(l.consultationFee?.amount ?? ''), office: l.officeAddress || '',
    days: l.availability?.days || [], from: l.availability?.from || '09:00', to: l.availability?.to || '17:00' }) }
  useEffect(() => { api.get('/lawyers/me').then(fill).catch(e => setErr({ load: e.message })) }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const up = k => e => { setF({ ...f, [k]: e.target.value }); setErr({ ...err, [k]: undefined }) }
  const flip = async (body, msg) => { try { setLp(await api.patch('/lawyers/me', body)); toast(msg) } catch (e) { toast(e.message, 'error') } }
  const save = async () => {
    const e = {}
    if (tab === 'Personal') { const n = nameError(f.name); if (n) e.name = n; if (!PK_MOBILE.test(f.phone.trim())) e.phone = 'Enter a mobile number like 0300 1234567.' }
    if (tab === 'Professional') { if (f.spec.trim().length < 2) e.spec = 'Enter your specialization.'; if (!/^\d{1,2}$/.test(f.exp)) e.exp = 'Enter the number of years.'; if (!/^\d{1,7}$/.test(f.fee)) e.fee = 'Enter the fee in rupees, numbers only.' }
    if (tab === 'Availability') { if (!f.days.length) e.days = 'Choose at least one day.'; if (f.from >= f.to) e.to = 'The end time must be after the start time.' }
    setErr(e); if (Object.keys(e).length) return
    setBusy(true)
    try {
      if (tab === 'Personal') { await api.patch('/users/me', { fullName: f.name.trim(), phone: f.phone.trim() }); await reload() }
      else setLp(await api.patch('/lawyers/me', tab === 'Professional' ? { specialization: f.spec.trim(), experienceYears: Number(f.exp), consultationFee: Number(f.fee), officeAddress: f.office.trim() } : { availability: { days: DAYS.filter(d => f.days.includes(d)), from: f.from, to: f.to } }))
      toast('Settings saved')
    } catch (ex) { const x = ex.fields || {}; setErr({ name: x.fullName, phone: x.phone, spec: x.specialization, exp: x.experienceYears, fee: x.consultationFee }); toast(ex.message, 'error') } finally { setBusy(false) }
  }
  if (!f) return err.load ? <div className="callout danger" role="alert">{err.load}</div> : <PageSkeleton />
  return (
    <>
      <PageHeader eyebrow="Identity" title="Settings" desc="Manage your details, visibility and availability." />
      <Tabs id="ls" value={tab} onChange={t => { setTab(t); setErr({}) }} tabs={['Personal', 'Professional', 'Visibility', 'Availability', 'Notifications', 'Security']} />
      <div className="card" style={{ maxWidth: 760 }}>
        {tab === 'Personal' && <><div className="row"><Field label="Full name" error={err.name} required><input className="input" value={f.name} onChange={up('name')} autoComplete="name" /></Field><Field label="Phone" error={err.phone} required><input className="input" value={f.phone} onChange={up('phone')} inputMode="tel" autoComplete="tel" /></Field></div><Field label="Email" hint="Used to sign in. It cannot be changed here."><input className="input" value={user.email} readOnly /></Field></>}
        {tab === 'Professional' && <><Field label="Specialization" error={err.spec} required><input className="input" value={f.spec} onChange={up('spec')} maxLength={80} /></Field><div className="row"><Field label="Years of experience" error={err.exp} required><input className="input" inputMode="numeric" value={f.exp} onChange={up('exp')} /></Field><Field label="Consultation fee (Rs)" error={err.fee} required><input className="input" inputMode="numeric" value={f.fee} onChange={up('fee')} /></Field></div><Field label="Office address"><input className="input" value={f.office} onChange={up('office')} maxLength={200} /></Field></>}
        {tab === 'Visibility' && <div className="list-row"><div className="grow"><b>Show profile in directory</b><span className="s">{lp.verificationStatus === 'approved' ? 'Citizens can find you in Find a Lawyer' : 'You appear only after an administrator has verified you'}</span></div><Switch on={lp.isListed !== false} onChange={v => flip({ isListed: v }, v ? 'Your profile is listed' : 'Your profile is hidden')} label="Show profile in directory" /></div>}
        {tab === 'Availability' && <><div className="list-row"><div className="grow"><b>Pause new requests</b><span className="s">Existing consultations are unaffected</span></div><Switch on={lp.acceptingRequests === false} onChange={v => flip({ acceptingRequests: !v }, v ? 'New requests are paused' : 'You are taking new requests')} label="Pause new requests" /></div>
          <div style={{ margin: '14px 0 8px', fontWeight: 800, fontSize: 12 }}>Available days</div><div role="group" aria-label="Available days" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{DAYS.map(d => <button key={d} type="button" aria-pressed={f.days.includes(d)} className={`chip ${f.days.includes(d) ? 'on' : ''}`} onClick={() => { setErr({ ...err, days: undefined }); setF({ ...f, days: f.days.includes(d) ? f.days.filter(x => x !== d) : [...f.days, d] }) }}>{d}</button>)}</div>{err.days && <span className="err" role="alert">{err.days}</span>}
          <div className="row" style={{ marginTop: 16 }}><Field label="From"><input className="input" type="time" value={f.from} onChange={up('from')} /></Field><Field label="To" error={err.to}><input className="input" type="time" value={f.to} onChange={up('to')} /></Field></div></>}
        {tab === 'Notifications' && <NotificationPrefs portal="lawyer" />}
        {tab === 'Security' && <><PasswordForm /><div className="divider" /><TwoFactor /><div className="divider" /><div className="list-row"><ShieldCheck size={18} color="var(--success)" /><div className="grow"><b>Last sign-in</b><span className="s">{lastSignIn(user)}</span></div></div></>}
        {['Personal', 'Professional', 'Availability'].includes(tab) && <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}><Btn variant="primary" onClick={save} disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : 'Save changes'}</Btn></div>}
      </div>
    </>
  )
}
