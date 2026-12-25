import { useState, useRef, useEffect } from 'react'
import { useSearchParams, Link, useNavigate } from 'react-router-dom'
import UserAvatar, { savePhoto, readPhoto } from '../../components/UserAvatar'
import { useConsults } from '../../components/consults'
import { PasswordForm, TwoFactor, NotificationPrefs, lastSignIn } from '../../components/account'
import { api } from '../../lib/api'
import { saveBlob, saveDocument } from '../../lib/files'
import { checkFile, nameError, PK_MOBILE } from '../../lib/validate'
import { useSession } from '../../components/session'
import { FileText, Download, Trash2, Send, Camera, Paperclip, Lock, ShieldCheck, BadgeCheck, MapPin, Mail, Phone, CalendarDays, Pencil, Bot, FolderOpen, MessageSquare, Check, Circle, Star } from 'lucide-react'
import { PageHeader, Btn, Badge, useToast, PageSkeleton, Tabs, Field, Switch, Avatar, Empty, Modal, readPrefs, savePrefs, Pattern } from '../../components/ui'

export function Messages() {
  const { list, loading, send, cancel, review } = useConsults()
  const [params] = useSearchParams()
  const shown = list.filter(c => c.status !== 'Cancelled')
  const [sel, setSel] = useState(params.get('c') || shown[0]?.id)
  const [t, setT] = useState('')
  const toast = useToast()
  const c = shown.find(x => x.id === sel) || shown[0]
  const open = c?.status === 'Accepted'
  const [rate, setRate] = useState(null); const [stars, setStars] = useState(5); const [note, setNote] = useState('')
  const saveReview = async () => { try { await review(rate.id, stars, note.trim() || null); setRate(null) } catch { /* shown */ } }
  const rateBtn = c && !c.reviewed && ['Accepted', 'Closed'].includes(c.status) && <Btn size="sm" icon={Star} onClick={() => { setStars(5); setNote(''); setRate(c) }}>Rate lawyer</Btn>
  const [pay, setPay] = useState(null); const [provider, setProvider] = useState('jazzcash'); const nav = useNavigate()
  // creates a payment RECORD only: no gateway is connected, so nothing is charged and nothing is marked paid
  const startPayment = async () => {
    try {
      const r = await api.post('/payments', { purpose: 'consultation', serviceId: pay.id, provider })
      toast(`${r.payment.reference}: ${r.next.message || 'Continue on the payment page.'}`, 'info', { action: { label: 'View', run: () => nav('/user/payments') } })
    } catch (e) { toast(e.message, 'error') }
    setPay(null)
  }
  const post = async () => { if (!t.trim()) return; const text = t.trim(); setT(''); try { await send(c.id, { t: text }) } catch { setT(text) } }
  const share = async f => {
    if (!f) return; const er = checkFile(f); if (er) return toast(er, 'error')
    try { await send(c.id, { t: 'Shared a document privately', file: f.name, fileObj: f }) } catch { return }
    toast(`${f.name} shared privately with ${c.lawyer.name}`)
  }
  const download = async m => { try { await saveDocument(m.docId, m.file) } catch (e) { toast(e.message, 'error') } }
  return (
    <>
      <PageHeader eyebrow="Lawyer consultations" title="Messages" desc="Each request you send to a lawyer appears here. Chat and document sharing open once the lawyer accepts." />
      {loading ? <PageSkeleton /> : shown.length === 0 ? <div className="card"><Empty kind="people" title="No consultations yet" text="Ask the AI assistant to recommend a lawyer, or send a request from Find a Lawyer." action={<Link to="/user/advisor" className="btn primary">Ask AI Assistant</Link>} /></div> :
      <div className="card msg-shell" style={{ padding: 0, display: 'grid', gridTemplateColumns: 'minmax(230px,300px) 1fr', minHeight: 480, overflow: 'hidden' }}>
        <div style={{ borderRight: "1px solid var(--line)" }} role="group" aria-label="Consultations">{shown.map(x => <button key={x.id} onClick={() => setSel(x.id)} aria-current={c.id === x.id ? "true" : undefined} className={`hist-item ${c.id === x.id ? 'on' : ''}`} style={{ display: 'flex', gap: 10, alignItems: 'center', borderRadius: 0, padding: 14 }}><Avatar name={x.lawyer.name} size={38} /><span style={{ flex: 1, minWidth: 0 }}><b style={{ color: 'var(--text)', fontSize: 13.5 }}>{x.lawyer.name}</b><small style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>{x.thread.length ? x.thread[x.thread.length - 1].t : x.problem}</small></span><Badge tone={x.status === 'Accepted' ? 'success' : x.status === 'Declined' ? 'danger' : 'warning'}>{x.status}</Badge></button>)}</div>
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <div style={{ padding: 14, borderBottom: '1px solid var(--line)', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><b>{c.lawyer.name}</b><Badge tone={open ? 'success' : c.status === 'Declined' ? 'danger' : 'warning'}>{open ? 'Accepted' : c.status === 'Declined' ? 'Declined by the lawyer' : c.status === 'Closed' ? 'Closed' : 'Waiting for the lawyer to accept'}</Badge><span className="muted" style={{ fontSize: 12 }}>via {c.source}{c.caseId ? ` · ${c.caseId}` : ''}</span>
            {open && <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}><Link to="/user/appointments" className="btn ghost sm"><CalendarDays size={14} />Book meeting</Link>{rateBtn}<Btn size="sm" onClick={() => setPay(c)}>Pay fee</Btn></span>}</div>
          <div className="req-sum"><b>Your request:</b> {c.problem}<div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Shared with consent: {c.shared?.length ? c.shared.join(', ') : 'nothing yet'}</div></div>
          {open ? <>
            <div style={{ flex: 1, padding: 18, display: 'grid', gap: 8, alignContent: 'start' }} role="log" aria-live="polite" aria-label={`Conversation with ${c.lawyer.name}`}>{c.thread.map((m, i) => <div key={i} className={`bubble ${m.w === 'U' ? 'me' : ''}`}>{m.file && <button type="button" className="bubble-file" onClick={() => download(m)} title="Download"><FileText size={13} />{m.file}<Lock size={11} aria-label="private" /></button>}{m.t}</div>)}</div>
            <div style={{ padding: 12, borderTop: '1px solid var(--line)', display: 'flex', gap: 8, alignItems: 'center' }}>
              <label className="icon-btn" style={{ cursor: 'pointer' }} title="Share a document privately with this lawyer" tabIndex={0} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), e.currentTarget.querySelector('input').click())}><Paperclip size={18} /><span className="sr-only">Share a document with {c.lawyer.name}</span><input type="file" hidden accept=".pdf,.jpg,.jpeg,.png" onChange={e => { share(e.target.files[0]); e.target.value = '' }} /></label>
              <input className="input" placeholder="Write a message…" value={t} maxLength={1000} onChange={e => setT(e.target.value)} onKeyDown={e => e.key === 'Enter' && post()} aria-label={`Message to ${c.lawyer.name}`} /><Btn variant="primary" icon={Send} disabled={!t.trim()} onClick={post}>Send</Btn></div></>
          : <div className="locked">
              <Lock size={28} color="var(--gold)" />
              <h3>{c.status === 'Declined' ? `${c.lawyer.name} declined this request` : c.status === 'Closed' ? 'This consultation is closed' : `Chat opens after ${c.lawyer.name} accepts`}</h3>
              <p className="muted">{c.status === 'Declined' ? (c.reason || 'You can ask another verified lawyer.') : c.status === 'Closed' ? 'You can send a new request from Find a Lawyer.' : 'The lawyer can see only your request and the items you agreed to share. You can send messages and share documents here once the request is accepted.'}</p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>{c.status === 'Pending' && <Btn onClick={async () => { try { await cancel(c.id); toast('Request cancelled', 'info') } catch { /* shown */ } }}>Cancel request</Btn>}{rateBtn}</div>
            </div>}
        </div>
      </div>}
      <Modal open={!!rate} onClose={() => setRate(null)} label="Rate this lawyer">
        {rate && <><h3>Rate {rate.lawyer.name}</h3>
          <p className="muted sub" style={{ marginBottom: 12 }}>Your rating and comment appear on the lawyer’s profile without your name. You can review each consultation once.</p>
          <Field label="Rating"><select className="select" value={stars} onChange={e => setStars(+e.target.value)}>{[[5, 'Excellent'], [4, 'Good'], [3, 'Average'], [2, 'Poor'], [1, 'Very poor']].map(([n, l]) => <option key={n} value={n}>{n} – {l}</option>)}</select></Field>
          <Field label="Comment (optional)"><textarea className="input" rows={4} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></Field>
          <div className="m-actions"><Btn onClick={() => setRate(null)}>Cancel</Btn><Btn variant="primary" onClick={saveReview}>Save review</Btn></div></>}
      </Modal>
      <Modal open={!!pay} onClose={() => setPay(null)} label="Pay the consultation fee">
        {pay && <><h3>Pay the consultation fee</h3>
          <p className="muted sub" style={{ marginBottom: 12 }}>Fee set by {pay.lawyer.name}: <b>Rs {pay.lawyer.consult?.toLocaleString('en-PK')}</b>. You will pay on the provider’s own page; card numbers and PINs are never entered here.</p>
          <Field label="Payment method"><select className="select" value={provider} onChange={e => setProvider(e.target.value)}><option value="jazzcash">JazzCash</option><option value="easypaisa">Easypaisa</option><option value="payfast">PayFast (card)</option><option value="bank_transfer">Bank transfer</option></select></Field>
          <div className="callout warn" style={{ fontSize: 12.5 }}>Online payment is not connected yet. This creates a payment record only; no money is taken.</div>
          <div className="m-actions"><Btn onClick={() => setPay(null)}>Cancel</Btn><Btn variant="primary" onClick={startPayment}>Continue</Btn></div></>}
      </Modal>
    </>
  )
}

const CITIES = ['Islamabad', 'Rawalpindi', 'Lahore', 'Karachi', 'Peshawar', 'Quetta', 'Multan']

export function UserSettings() {
  const [params] = useSearchParams()
  const TABS = ['Personal', 'Security', 'Notifications', 'Accessibility', 'Privacy']
  const [tab, setTab] = useState(TABS.includes(params.get('tab')) ? params.get('tab') : 'Personal')
  const session = useSession(); const me = session.user
  const saved = { name: me.fullName, phone: me.phone ? `0${me.phone.slice(3, 6)} ${me.phone.slice(6)}` : '', city: me.city || '', lang: me.preferredLanguage === 'ur' ? 'Roman Urdu' : 'English' }
  const [p, setP] = useState(saved); const [perr, setPerr] = useState({}); const [busy, setBusy] = useState(false)
  const [del, setDel] = useState(false); const [delPw, setDelPw] = useState(''); const [delErr, setDelErr] = useState('')
  const [prefs, setPrefs] = useState(readPrefs())
  const [hasPhoto, setHasPhoto] = useState(() => !!readPhoto(me.id))
  const { list } = useConsults()
  const toast = useToast(); const nav = useNavigate(); const panel = useRef(null)
  const [counts, setCounts] = useState(null)
  useEffect(() => {
    Promise.all([api.get('/cases?limit=1').catch(() => null), api.get('/documents?limit=1').catch(() => null)]).then(([c, d]) => setCounts({ cases: c?.total ?? 0, docs: d?.total ?? 0 }))
  }, [])
  const dirty = JSON.stringify(p) !== JSON.stringify(saved)
  const up = k => e => { setP({ ...p, [k]: e.target.value }); setPerr({ ...perr, [k]: undefined }) }
  const savePersonal = async () => {
    const e = {}
    const n = nameError(p.name); if (n) e.name = n
    if (p.phone.trim() && !PK_MOBILE.test(p.phone.trim())) e.phone = 'Enter a mobile number like 0300 1234567.'
    if (!p.phone.trim() && saved.phone) e.phone = 'Enter a mobile number like 0300 1234567.'
    setPerr(e); if (Object.keys(e).length) return toast('Please fix the highlighted fields', 'error')
    setBusy(true)
    try {
      await api.patch('/users/me', { fullName: p.name.trim(), ...(p.city ? { city: p.city } : {}), ...(p.phone.trim() ? { phone: p.phone.trim() } : {}), preferredLanguage: p.lang === 'Roman Urdu' ? 'ur' : 'en' })
      const u = await session.reload()
      setP({ ...p, name: u.fullName, phone: u.phone ? `0${u.phone.slice(3, 6)} ${u.phone.slice(6)}` : '' }); toast('Profile saved')
    } catch (ex) { setPerr({ name: ex.fields?.fullName, phone: ex.fields?.phone || (!ex.fields?.fullName ? ex.message : undefined) }); toast('Please fix the highlighted fields', 'error') } finally { setBusy(false) }
  }
  const exportData = async () => { setBusy(true); try { saveBlob(new Blob([JSON.stringify(await api.get('/users/me/export'), null, 2)], { type: 'application/json' }), `my-data-${new Date().toISOString().slice(0, 10)}.json`); toast('Your data was saved to your downloads') } catch (e) { toast(e.message, 'error') } finally { setBusy(false) } }
  const deleteAccount = async e => {
    e.preventDefault(); if (!delPw) return setDelErr('Enter your password.')
    setBusy(true)
    try { await api.post('/users/me/delete', { password: delPw }) } catch (ex) { setDelErr(ex.message); setBusy(false); return }
    toast('Your account was closed', 'info'); await session.logout().catch(() => {}); nav('/login', { replace: true })
  }
  const setPref = (k, v) => { const x = { ...prefs, [k]: v }; setPrefs(x); savePrefs(x); toast('Preference saved') }
  const pickPhoto = f => {
    if (!f) return
    if (!/\.(jpe?g|png)$/i.test(f.name)) return toast('Choose a JPG or PNG image.', 'error')
    if (f.size > 2 * 1048576) return toast('The photo must be smaller than 2 MB.', 'error')
    const r = new FileReader(); r.onload = () => { if (savePhoto(me.id, r.result)) { setHasPhoto(true); toast('Profile photo saved on this device') } else toast('This browser could not save the photo. Try a smaller one.', 'error') }; r.readAsDataURL(f)
  }
  const go = t => { setTab(t); setTimeout(() => panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50) }
  const accepted = list.filter(c => c.status === 'Accepted')
  const checks = [['Full name', saved.name.trim().length >= 3], ['Email', true], ['Mobile number', !!saved.phone], ['City', !!saved.city], ['Profile photo', hasPhoto]]
  const pct = Math.round(checks.filter(c => c[1]).length / checks.length * 100)
  const STATS = [['My cases', String(counts?.cases ?? '…'), FolderOpen, '/user/cases'], ['Lawyers with access', String(accepted.length), ShieldCheck, '/user/messages'], ['My documents', String(counts?.docs ?? '…'), FileText, '/user/documents'], ['Open requests', String(list.filter(c => c.status === 'Pending').length), MessageSquare, '/user/messages']]
  return (
    <>
      <h1 className="sr-only">Profile &amp; Settings</h1>
      <section className="prof-hero" aria-label="Your profile">
        <div className="prof-cover"><Pattern opacity={.12} id="ucov" /><span className="prof-cover-tag"><ShieldCheck size={14} />Citizen account · Pakistan</span></div>
        <div className="prof-head">
          <div className="prof-avatar">
            <UserAvatar userId={me.id} size={112} />
            <label className="prof-cam" title="Change photo" tabIndex={0} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), e.currentTarget.querySelector('input').click())}><Camera size={15} /><span className="sr-only">Change profile photo</span><input type="file" hidden accept=".jpg,.jpeg,.png" onChange={e => { pickPhoto(e.target.files[0]); e.target.value = '' }} /></label>
          </div>
          <div className="prof-id">
            <div className="prof-name"><h2>{saved.name}</h2>{me.emailVerifiedAt && <Badge tone="success" icon={BadgeCheck}>Email verified</Badge>}</div>
            <div className="prof-meta">{saved.city && <span><MapPin size={14} />{saved.city}</span>}<span><Mail size={14} />{me.email}</span>{saved.phone && <span><Phone size={14} />{saved.phone}</span>}<span><CalendarDays size={14} />Member since {new Date(me.createdAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</span></div>
          </div>
          <div className="prof-actions">
            {hasPhoto && <Btn size="sm" onClick={() => { savePhoto(me.id, null); setHasPhoto(false); toast('Photo removed', 'info') }}>Remove photo</Btn>}
            <Btn icon={Pencil} onClick={() => go('Personal')}>Edit profile</Btn>
            <Btn variant="primary" icon={Bot} onClick={() => nav('/user/advisor')}>Ask AI Assistant</Btn>
          </div>
        </div>
        <div className="prof-stats">{STATS.map(([l, v, I, to]) => <Link key={l} to={to} className="prof-stat"><span className="psi"><I size={18} /></span><span><b>{v}</b><small>{l}</small></span></Link>)}</div>
      </section>

      <div className="prof-grid">
        <aside className="prof-side">
          <div className="card">
            <div className="card-head"><h3>Profile strength</h3><b className="prof-pct">{pct}%</b></div>
            <div className="bar-track" style={{ margin: '4px 0 12px', height: 8 }}><div className="bar-fill" style={{ width: pct + '%' }} /></div>
            {checks.map(([l, ok]) => <div key={l} className="prof-check">{ok ? <Check size={15} color="var(--success)" /> : <Circle size={15} color="var(--text-2)" />}<span className={ok ? '' : 'muted'}>{l}</span></div>)}
            {pct < 100 && <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>A complete profile helps a lawyer contact you after you share a case.</p>}
          </div>
          <div className="card">
            <h3 style={{ marginBottom: 10 }}>Contact details</h3>
            <dl className="prof-kv"><dt>Email</dt><dd>{me.email}</dd><dt>Mobile</dt><dd>{saved.phone || '—'}</dd><dt>City</dt><dd>{saved.city || '—'}</dd><dt>Language</dt><dd>{saved.lang}</dd></dl>
            <p className="muted" style={{ fontSize: 12, marginTop: 10 }}><Lock size={12} style={{ verticalAlign: -2 }} /> Lawyers never see these details unless you agree when sending a request.</p>
          </div>
          <div className="card">
            <h3 style={{ marginBottom: 10 }}>Who can see my case</h3>
            {accepted.length === 0 ? <p className="muted" style={{ fontSize: 13 }}>No lawyer has access to your cases.</p> :
              accepted.map(c => <div key={c.id} className="prof-access"><Avatar name={c.lawyer.name} size={34} /><div className="grow"><b>{c.lawyer.name}</b><small>{c.shared?.join(', ') || 'Case summary'}</small></div><Link to={`/user/messages?c=${c.id}`} className="btn ghost sm">Chat</Link></div>)}
            <Link to="/user/cases" className="muted" style={{ display: 'block', fontSize: 12, marginTop: 8, color: 'var(--navy)', fontWeight: 600 }}>Manage sharing from your case page</Link>
          </div>
        </aside>

        <section className="card prof-panel" ref={panel} aria-label="Settings">
          <Tabs id="us" value={tab} onChange={setTab} tabs={TABS} />
          <div role="tabpanel" aria-label={tab}>
            {tab === 'Personal' && <>
              <div className="prof-sec-h"><h3>Personal information</h3><p className="muted">Used for your account and, only with your consent, shared with a lawyer.</p></div>
              <div className="prof-form">
                <Field label="Full name" error={perr.name} required><input className="input" value={p.name} onChange={up('name')} autoComplete="name" /></Field>
                <Field label="Mobile number" error={perr.phone}><input className="input" value={p.phone} onChange={up('phone')} inputMode="tel" autoComplete="tel" /></Field>
                <Field label="Email" hint="Used to sign in. It cannot be changed here."><input className="input" value={me.email} readOnly /></Field>
                <Field label="City"><select className="select" value={p.city} onChange={up('city')}><option value="" disabled>Choose your city</option>{[...new Set([...CITIES, ...(saved.city ? [saved.city] : [])])].map(c => <option key={c}>{c}</option>)}</select></Field>
                <Field label="Preferred language"><select className="select" value={p.lang} onChange={up('lang')}><option>English</option><option>Roman Urdu</option></select></Field>
              </div>
              <div className="save-bar">{dirty ? <span className="muted" role="status">You have unsaved changes.</span> : <span className="muted">All changes saved.</span>}
                <div style={{ display: 'flex', gap: 8 }}><Btn disabled={!dirty} onClick={() => { setP(saved); setPerr({}) }}>Discard</Btn><Btn variant="primary" disabled={!dirty || busy} onClick={savePersonal}>{busy ? 'Saving…' : 'Save changes'}</Btn></div></div></>}
            {tab === 'Security' && <>
              <div className="prof-sec-h"><h3>Password &amp; security</h3><p className="muted">Use a strong password you do not use on other websites.</p></div>
              <PasswordForm /><div className="divider" /><TwoFactor />
              <div className="divider" />
              <div className="list-row"><ShieldCheck size={18} color="var(--success)" /><div className="grow"><b>Last sign-in</b><span className="s">{lastSignIn(me)}</span></div></div>
              <div className="callout danger" style={{ marginTop: 12 }}><Trash2 size={16} color="var(--danger)" /><div style={{ flex: 1 }}><b>Delete account</b><div style={{ fontSize: 12.5 }}>Closes your account and signs you out everywhere. Records are kept for the audit log.</div></div><Btn variant="danger" size="sm" onClick={() => { setDelPw(''); setDelErr(''); setDel(true) }}>Delete</Btn></div></>}
            {tab === 'Notifications' && <>
              <div className="prof-sec-h"><h3>Notification preferences</h3><p className="muted">Choose how we tell you about lawyer replies and case updates.</p></div>
              <NotificationPrefs portal="user" /></>}
            {tab === 'Accessibility' && <>
              <div className="prof-sec-h"><h3>Accessibility</h3><p className="muted">Saved on this device and applied straight away.</p></div>
              <div className="list-row"><div className="grow"><b>Text size</b><span className="s">Make all text and controls larger.</span></div>
                <div className="seg" role="group" aria-label="Text size">{[['md', 'Normal'], ['lg', 'Large'], ['xl', 'Extra large']].map(([k, l]) => <button key={k} aria-pressed={prefs.text === k} className={prefs.text === k ? 'on' : ''} onClick={() => setPref('text', k)}>{l}</button>)}</div></div>
              <div className="list-row"><div className="grow"><b>Reduce motion</b><span className="s">Turn off animations and moving effects.</span></div><Switch on={prefs.motion} onChange={v => setPref('motion', v)} label="Reduce motion" /></div>
              <div className="list-row"><div className="grow"><b>High contrast</b><span className="s">Darker text and stronger borders.</span></div><Switch on={prefs.contrast} onChange={v => setPref('contrast', v)} label="High contrast" /></div>
              <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>An Urdu interface is planned. Answers can already be requested in Roman Urdu.</p></>}
            {tab === 'Privacy' && <>
              <div className="prof-sec-h"><h3>Privacy &amp; data</h3><p className="muted">You control what is shared and can withdraw consent at any time.</p></div>
              <div className="list-row"><div className="grow"><b>Third-party services</b><span className="s">Your case text is not sent to any outside AI service.</span></div></div>
              <div className="list-row"><div className="grow"><b>Download my data</b><span className="s">A copy of your profile, cases and documents.</span></div><Btn size="sm" icon={Download} disabled={busy} onClick={exportData}>Download</Btn></div></>}
          </div>
        </section>
      </div>
      <Modal open={del} onClose={() => setDel(false)} label="Delete your account">
        <form onSubmit={deleteAccount} noValidate>
          <h3>Delete your account?</h3><p className="muted sub" style={{ marginBottom: 14 }}>You are signed out everywhere, open requests are cancelled and lawyers are told. This cannot be undone.</p>
          <Field label="Your password" error={delErr} required><input className="input" type="password" autoComplete="current-password" value={delPw} onChange={e => { setDelPw(e.target.value); setDelErr('') }} /></Field>
          <div className="m-actions"><Btn type="button" onClick={() => setDel(false)}>Cancel</Btn><Btn variant="danger" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Closing…' : 'Delete account'}</Btn></div>
        </form>
      </Modal>
    </>
  )
}
