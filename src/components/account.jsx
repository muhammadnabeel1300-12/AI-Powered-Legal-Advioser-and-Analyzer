import { useState, useEffect } from 'react'
import { Btn, Field, Switch, useToast } from './ui'
import { useSession } from './session'
import { api, setAccessToken } from '../lib/api'
import { pwError, PW_HINT } from '../lib/validate'

/* Account settings used by all three portals, so they behave the same everywhere. */

// Changes the password on the server. Other devices are signed out; this one gets a fresh session.
export function PasswordForm() {
  const empty = { cur: '', nw: '', cf: '' }
  const [pw, setPw] = useState(empty); const [err, setErr] = useState({}); const [busy, setBusy] = useState(false)
  const toast = useToast(); const { user, reload } = useSession(); const first = user?.hasPassword === false      // signed up with Google
  const up = k => e => { setPw({ ...pw, [k]: e.target.value }); setErr({ ...err, [k]: undefined }) }
  const submit = async ev => {
    ev.preventDefault()
    const e = {}; const ne = pwError(pw.nw)
    if (!first && !pw.cur) e.cur = 'Enter your current password.'
    if (ne) e.nw = ne
    if (!pw.cf || pw.cf !== pw.nw) e.cf = 'Both new passwords must match.'
    setErr(e); if (Object.keys(e).length) return
    setBusy(true)
    try {
      setAccessToken((await api.post('/auth/password/change', { currentPassword: pw.cur, newPassword: pw.nw })).accessToken)
      await reload(); setPw(empty); toast(first ? 'Password saved. You can now also log in with your email and password.' : 'Password updated. You were signed out on other devices.')
    } catch (ex) { setErr(ex.fields?.newPassword ? { nw: ex.fields.newPassword } : { [first ? 'nw' : 'cur']: ex.message }) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} noValidate>
      <div className="prof-form">
        {first ? <p className="span2 muted" style={{ fontSize: 13 }}>You sign in with Google and have no password yet. Choose one if you also want to log in with your email.</p> : <div className="span2"><Field label="Current password" error={err.cur} required><input className="input" type="password" autoComplete="current-password" value={pw.cur} onChange={up('cur')} /></Field></div>}
        <Field label="New password" error={err.nw} required hint={PW_HINT}><input className="input" type="password" autoComplete="new-password" value={pw.nw} onChange={up('nw')} /></Field>
        <Field label="Confirm new password" error={err.cf} required><input className="input" type="password" autoComplete="new-password" value={pw.cf} onChange={up('cf')} /></Field>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}><Btn variant="primary" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : first ? 'Save password' : 'Update password'}</Btn></div>
    </form>
  )
}

// Changes the email a person signs in with. Other devices are signed out; this one gets a fresh session.
export function EmailForm() {
  const { user, reload } = useSession(); const toast = useToast()
  const [f, setF] = useState({ email: '', pw: '' }); const [err, setErr] = useState({}); const [busy, setBusy] = useState(false)
  const up = k => e => { setF({ ...f, [k]: e.target.value }); setErr({ ...err, [k]: undefined }) }
  const submit = async ev => {
    ev.preventDefault()
    const e = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = 'Enter an email in the format name@example.com.'
    if (!f.pw) e.pw = 'Enter your current password.'
    setErr(e); if (Object.keys(e).length) return
    setBusy(true)
    try {
      setAccessToken((await api.post('/auth/email/change', { currentPassword: f.pw, newEmail: f.email.trim() })).accessToken)
      await reload(); setF({ email: '', pw: '' }); toast('Email changed. Use the new address the next time you log in.')
    } catch (ex) { setErr(ex.fields?.newEmail ? { email: ex.fields.newEmail } : { [ex.status === 400 ? 'pw' : 'email']: ex.message }) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} noValidate>
      <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>You sign in with <b>{user.email}</b>. Use an address you can open: password reset codes go there.</p>
      <div className="prof-form">
        <Field label="New email" error={err.email} required><input className="input" type="email" autoComplete="email" value={f.email} onChange={up('email')} /></Field>
        <Field label="Password to confirm" error={err.pw} required><input className="input" type="password" autoComplete="current-password" value={f.pw} onChange={up('pw')} /></Field>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}><Btn variant="primary" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : 'Change email'}</Btn></div>
    </form>
  )
}

// Two-factor login: password plus a code from an authenticator app
export function TwoFactor() {
  const { user, reload } = useSession(); const toast = useToast()
  const [step, setStep] = useState('idle')      // idle | password | scan | codes | off
  const [v, setV] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const [setup, setSetup] = useState(null); const [qr, setQr] = useState(''); const [codes, setCodes] = useState([])
  useEffect(() => { if (setup) import('qrcode').then(m => m.default.toDataURL(setup.uri, { margin: 1, width: 200 })).then(setQr).catch(() => setQr('')) }, [setup])
  const go = s => { setStep(s); setV(''); setErr('') }
  const submit = async e => {
    e.preventDefault(); setErr('')
    if (!v.trim()) { setErr(step === 'scan' ? 'Enter the 6 digits from your app.' : 'Enter your password.'); return }
    setBusy(true)
    try {
      if (step === 'password') { setSetup(await api.post('/auth/2fa/setup', { password: v })); go('scan') }
      else if (step === 'scan') { setCodes((await api.post('/auth/2fa/enable', { code: v.trim() })).recoveryCodes); go('codes') }
      else { await api.post('/auth/2fa/disable', { password: v }); await reload(); go('idle'); toast('Two-factor login turned off') }
    } catch (ex) { setErr(ex.message) } finally { setBusy(false) }
  }
  if (step === 'codes') return (
    <div role="status">
      <p style={{ fontSize: 13.5, marginBottom: 10 }}>Two-factor login is on. Save these recovery codes now, they are shown only once. Each one lets you log in one time without your phone.</p>
      <ul className="recovery-codes">{codes.map(c => <li key={c}><code>{c}</code></li>)}</ul>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <Btn onClick={() => navigator.clipboard.writeText(codes.join('\n')).then(() => toast('Recovery codes copied'), () => toast('Copying is blocked. Please write the codes down.', 'error'))}>Copy codes</Btn>
        <Btn variant="primary" onClick={async () => { await reload(); setSetup(null); setCodes([]); go('idle') }}>I saved them</Btn>
      </div>
    </div>)
  if (step === 'idle') return (
    <div className="list-row"><div className="grow"><b>Two-factor login {user.twoFactor ? 'is on' : 'is off'}</b><span className="s">{user.twoFactor ? 'A code from your phone is needed at every login.' : 'Asks for a code from an app on your phone, so a stolen password is not enough.'}</span></div>
      <Btn variant={user.twoFactor ? 'ghost' : 'primary'} onClick={() => go(user.twoFactor ? 'off' : 'password')}>{user.twoFactor ? 'Turn off' : 'Turn on'}</Btn></div>)
  return (
    <form onSubmit={submit} noValidate>
      {step === 'scan' && <div className="two-factor-scan">
        {qr && <img src={qr} width="180" height="180" alt="QR code for your authenticator app" />}
        <div><p style={{ fontSize: 13.5 }}>Open an authenticator app, such as Google Authenticator, and scan the picture. If you cannot scan it, type this key:</p><p><code className="key">{setup.key}</code></p></div>
      </div>}
      <Field label={step === 'scan' ? 'Code from the app' : 'Your password'} error={err} required>
        <input className="input" style={{ maxWidth: 320 }} type={step === 'scan' ? 'text' : 'password'} inputMode={step === 'scan' ? 'numeric' : undefined} autoComplete={step === 'scan' ? 'one-time-code' : 'current-password'} value={v} onChange={e => { setV(e.target.value); setErr('') }} /></Field>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}><Btn type="button" onClick={() => go('idle')}>Cancel</Btn>
        <Btn variant={step === 'off' ? 'danger' : 'primary'} type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Please wait…' : step === 'off' ? 'Turn off' : step === 'scan' ? 'Confirm' : 'Continue'}</Btn></div>
    </form>
  )
}

const PREFS = {
  user: [['lawyer_responses', 'Lawyer replies', 'When a lawyer accepts, declines or writes to you'], ['case_updates', 'Case updates', 'When the status of your case changes'], ['documents', 'Documents', 'When a document is shared with you']],
  lawyer: [['requests', 'New consultation requests', 'When a citizen asks for a consultation or a meeting'], ['case_updates', 'Case updates', 'When a client changes a case'], ['documents', 'Client messages and documents', 'When a client writes or shares a file'], ['verification', 'Verification', 'Decisions about your licence']],
  admin: [['verification', 'Lawyer applications', 'When a lawyer applies or sends documents']],
}
// What the signed-in person wants to be told about. Saved in their account at once.
export function NotificationPrefs({ portal }) {
  const { user, reload } = useSession(); const toast = useToast()
  const [muted, setMuted] = useState(user.mutedCategories || [])
  const set = async (k, label, on) => {
    const before = muted; const next = on ? muted.filter(x => x !== k) : [...muted, k]
    setMuted(next)
    try { await api.patch('/users/me', { mutedCategories: next }); await reload(); toast(`${label} ${on ? 'turned on' : 'turned off'}`) }
    catch (e) { setMuted(before); toast(e.message, 'error') }
  }
  return <>
    {PREFS[portal].map(([k, a, b]) => <div className="list-row" key={k}><div className="grow"><b>{a}</b><span className="s">{b}</span></div><Switch on={!muted.includes(k)} onChange={v => set(k, a, v)} label={a} /></div>)}
    <p className="muted" style={{ fontSize: 12.5, marginTop: 10 }}>These control the notifications inside the app. Security and account notices are always shown. Email delivery is planned.</p>
  </>
}

export const lastSignIn = u => u?.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not recorded yet'
