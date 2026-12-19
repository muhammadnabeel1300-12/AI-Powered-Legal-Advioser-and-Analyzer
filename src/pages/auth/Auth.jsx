import { useState, useEffect, useRef, useId } from 'react'
import { useNavigate, Link, useParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Mail, Lock, Eye, EyeOff, Phone, ArrowRight, ArrowLeft, Check, ShieldCheck, UserRound, Info, Camera, Upload, FileText, X, AlertTriangle, ChevronDown, Scale } from 'lucide-react'
import { Logo, Btn, Modal, useToast } from '../../components/ui'
import { loadAdmins, setAdminSession, logAdminSignIn, ADMIN_PASSWORD } from '../../components/admins'
import { WelcomeArt, PillarsArt, MailLockArt, ShieldChatArt, LockCheckArt, SuccessArt, SkylineArt } from '../../components/Art'
import { useSession, PORTAL_HOME } from '../../components/session'
import { api } from '../../lib/api'

// API field names -> this page's input names, so a server message appears under the right input
const FIELD = { fullName: 'name', email: 'email', phone: 'phone', password: 'password', enrolmentNo: 'enrol', practiceAreas: 'areas', experienceYears: 'exp', newPassword: 'newpw', acceptTerms: 'terms' }
const apiErrors = e => Object.fromEntries(Object.entries(e.fields || {}).map(([k, v]) => [FIELD[k] || k, v]))
const BAR_API = { 'Khyber Pakhtunkhwa Bar Council': 'KP Bar Council' }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PK_MOBILE = /^(\+92|0)3\d{2}[\s-]?\d{7}$/
const digits = v => v.replace(/\D/g, '').replace(/^92/, '0')
const asPhone = v => { const d = digits(v); return `+92 ${d.slice(1, 4)} ${d.slice(4)}` }   // 0300 1234567 → +92 300 1234567
const DEMO_CODE = '123456'   // prototype: SMS / e-mail service is planned, every code screen accepts this code

// demo accounts: the portal is found from the e-mail or phone number, nobody chooses a role
const DEMO_ACCOUNTS = [
  { label: 'Citizen', email: 'ali@example.com', phone: '03001234567', password: 'Citizen@123', to: '/user/dashboard' },
  { label: 'Lawyer', email: 'sana@example.com', phone: '03211234567', password: 'Lawyer@123', to: '/lawyer/dashboard' },
  { label: 'Super Admin', email: 'admin@example.com', password: ADMIN_PASSWORD },
  { label: 'Permissioned Admin', email: 'maryam@example.com', password: ADMIN_PASSWORD },
]

function useTitle(t) { useEffect(() => { document.title = `${t} · AI Legal Advisor and Analyzer` }, [t]) }

function Brand({ children }) {
  return (
    <div className="auth-top">
      <Link to="/" className="auth-brand" aria-label="AI Legal Advisor and Analyzer, home"><Logo size={44} strokeWidth={1.6} /><b>AI Legal Advisor<br />and Analyzer</b></Link>
      {children}
    </div>
  )
}
/* demo only: one click opens the Admin portal as Super Admin (for showing the project) */
function AdminDemoBtn() {
  const nav = useNavigate(); const toast = useToast(); const { mode, login } = useSession()
  if (mode !== 'demo') return null     // demo prototype only: the real API has no demo accounts and no password-less door
  const go = async () => {
    if (mode === 'api') {   // development database only: signs in with the seeded demo Super Admin
      try { await login('admin@example.com', ADMIN_PASSWORD, false); toast('Demo: signed in as Super Admin'); nav('/admin/dashboard') }
      catch (e) { toast(e.message) }
      return
    }
    const admin = loadAdmins().find(a => a.email.toLowerCase() === 'admin@example.com') || loadAdmins()[0]
    if (!admin) return toast('No admin account found.')
    setAdminSession(admin.id); logAdminSignIn(admin, 'Signed in (demo button)'); toast('Demo: signed in as Super Admin'); nav('/admin/dashboard')
  }
  return <button type="button" className="admin-demo" onClick={go} title="Demo only: opens the Admin portal without a password"><ShieldCheck size={16} aria-hidden="true" />Login as Admin<small>demo</small></button>
}
function AuthPage({ children, cls = '', art }) {
  return (
    <div className="auth">
      <AdminDemoBtn />
      <main className="auth-form"><div className={`auth-box ${cls}`}>{art}{children}</div></main>
    </div>
  )
}

/* one input with an icon inside and the label read by screen readers (the picture shows placeholders only) */
function IconInput({ icon: Icon, label, name, type = 'text', value, onChange, error, autoComplete, inputMode, inputRef }) {
  const id = useId(); const [show, setShow] = useState(false)
  const pw = type === 'password'
  return (
    <div className={`ai-field ${error ? 'has-err' : ''}`}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <div className="ai-input"><Icon size={18} aria-hidden="true" />
        <input id={id} ref={inputRef} name={name} type={pw && show ? 'text' : type} placeholder={label} value={value} autoComplete={autoComplete} inputMode={inputMode}
          aria-invalid={!!error} aria-required="true" aria-describedby={error ? id + '-e' : undefined} onChange={e => onChange(e.target.value)} />
        {pw && <button type="button" className="pw-eye" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>}
      </div>
      {error && <span className="err" id={id + '-e'} role="alert"><AlertTriangle size={13} />{error}</span>}
    </div>
  )
}
const focusFirst = er => document.querySelector(`[name=${Object.keys(er)[0]}]`)?.focus()

function strength(p) { let s = 0; if (p.length >= 8) s++; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^A-Za-z0-9]/.test(p)) s++; return s }
const pwError = p => !p ? 'Enter a password.' : p.length < 8 ? 'Use at least 8 characters.' : strength(p) < 3 ? 'Add a capital letter, a number or a symbol to make it stronger.' : ''
const idError = v => !v.trim() ? 'Enter your email or phone number.' : (EMAIL.test(v.trim()) || PK_MOBILE.test(v.trim())) ? '' : 'Enter an email (name@example.com) or a mobile number (0300 1234567).'

function Steps({ steps, step }) {
  return (
    <ol className="auth-steps" aria-label={`Step ${Math.min(step, steps.length)} of ${steps.length}`}>
      {steps.map((s, i) => (
        <li key={s} className={`step ${i + 1 < step ? 'done' : i + 1 === step ? 'now' : ''}`} aria-current={i + 1 === step ? 'step' : undefined}>
          <span className="n">{i + 1 < step ? <Check size={14} /> : i + 1}</span><span className="l">{s}</span>
        </li>))}
    </ol>
  )
}

function Terms({ checked, onChange, error }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="terms">
      <label className="check-row"><input type="checkbox" name="terms" checked={checked} onChange={e => onChange(e.target.checked)} aria-invalid={!!error} aria-describedby={error ? 'terms-e' : undefined} />
        <span>I agree to <button type="button" className="link" onClick={() => setOpen(true)}>Terms and Privacy Policy</button></span></label>
      {error && <span className="err" id="terms-e" role="alert"><AlertTriangle size={13} />{error}</span>}
      <Modal open={open} onClose={() => setOpen(false)} label="Terms and Privacy Policy">
        <h3>Terms and Privacy Policy</h3>
        <ul className="muted" style={{ fontSize: 13.5, lineHeight: 1.6, paddingLeft: 18, margin: '10px 0 0' }}>
          <li>This platform gives legal information about Pakistani property and family law. It is not legal advice.</li>
          <li>A lawyer sees your case only after you agree, and you can stop sharing at any time.</li>
          <li>Documents are shared only inside the private chat of an accepted request.</li>
          <li>You can ask us to delete your account and data.</li>
        </ul>
        <div className="m-actions"><Btn variant="primary" onClick={() => setOpen(false)} data-autofocus>Close</Btn></div>
      </Modal>
    </div>
  )
}

/* ---------- 1. Welcome ---------- */
export function Welcome() {
  useTitle('Welcome')
  return (
    <AuthPage cls="welcome">
      <Brand>
        <div className="lang"><label htmlFor="lang" className="sr-only">Language</label>
          <select id="lang" defaultValue="en"><option value="en">English</option><option value="ur" disabled>اردو (planned)</option></select><ChevronDown size={14} aria-hidden="true" /></div>
      </Brand>
      <div className="welcome-grid">
        <div>
          <h1 className="welcome-title">Legal Help<br />Made Simple.</h1>
          <p className="welcome-text">Get trusted legal guidance and connect with verified lawyers in Pakistan.</p>
        </div>
        <div className="welcome-art"><WelcomeArt /></div>
      </div>
      <div className="welcome-actions">
        <Link to="/register" className="btn primary pill lg">Create Account <ArrowRight size={17} /></Link>
        <Link to="/login" className="btn ghost pill lg">Login</Link>
      </div>
      <p className="welcome-safe"><ShieldCheck size={17} aria-hidden="true" />Your data is secure and private</p>
    </AuthPage>
  )
}

/* ---------- 2. Login ---------- */
export function Login() {
  useTitle('Login')
  const { role } = useParams()   // /login/lawyer etc. opens the demo list
  const [f, setF] = useState({ email: '', password: '' })
  const [remember, setRemember] = useState(false)
  const [err, setErr] = useState({})
  const [formErr, setFormErr] = useState('')
  const [busy, setBusy] = useState(false)
  const nav = useNavigate(); const toast = useToast(); const session = useSession()
  const set = k => v => { setF(x => ({ ...x, [k]: v })); setErr(e => ({ ...e, [k]: undefined })); setFormErr('') }
  const fail = msg => { setBusy(false); setFormErr(msg) }
  const submit = async e => {
    e.preventDefault()
    const er = {}; const ie = idError(f.email); if (ie) er.email = ie
    if (!f.password) er.password = 'Enter your password.'
    setErr(er); if (Object.keys(er).length) return focusFirst(er)
    setBusy(true)
    if (session.mode === 'api') {   // real sign-in: the portal comes from the account's role
      try {
        const u = await session.login(f.email.trim(), f.password, remember)
        toast(`Welcome back, ${u.fullName.replace(/^Adv\. /, '').split(' ')[0]}`); nav(PORTAL_HOME[u.portal])
      } catch (ex) { fail(ex.message) }
      return
    }
    setTimeout(() => {
      const id = f.email.trim().toLowerCase(); const phone = PK_MOBILE.test(id) ? digits(id) : null
      const wrong = 'The email, phone number or password is not correct. Check them and try again.'
      const admin = !phone && loadAdmins().find(x => x.email.toLowerCase() === id)   // any admin from Admin Management
      if (admin) {
        if (f.password !== ADMIN_PASSWORD) return fail(wrong)
        if (admin.status !== 'Active') return fail('This admin account is turned off. Ask the Super Admin to turn it on.')
        setAdminSession(admin.id); logAdminSignIn(admin); toast(`Welcome back, ${admin.name.split(' ')[0]}`); nav('/admin/dashboard'); return
      }
      const acc = DEMO_ACCOUNTS.find(d => d.to && (phone ? d.phone === phone : d.email === id))
      if (!acc || f.password !== acc.password) return fail(wrong)
      toast('Welcome back, you are signed in'); nav(acc.to)
    }, 500)
  }
  const social = p => toast(`${p} sign-in is planned for the back end. Please use your email or phone for now.`)
  return (
    <AuthPage cls="login" art={<div className="login-art"><PillarsArt /></div>}>
      <Brand />
      <div className="login-card">
        <div className="auth-head"><h1 className="auth-title">Welcome Back!</h1><p className="sub">Login to continue your journey</p></div>
        <AnimatePresence>{formErr && <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="callout danger" role="alert" style={{ marginBottom: 14 }}><Info size={16} /><span>{formErr}</span></motion.div>}</AnimatePresence>
        <form onSubmit={submit} noValidate>
          <IconInput icon={Mail} label="Email or Phone Number" name="email" autoComplete="username" value={f.email} onChange={set('email')} error={err.email} />
          <IconInput icon={Lock} label="Password" name="password" type="password" autoComplete="current-password" value={f.password} onChange={set('password')} error={err.password} />
          <div className="login-row">
            <label className="check-row"><input type="checkbox" name="remember" checked={remember} onChange={e => setRemember(e.target.checked)} /><span>Remember Me</span></label>
            <Link to="/forgot-password" className="link">Forgot Password?</Link>
          </div>
          <Btn variant="primary" size="lg" className="block" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Logging in…' : 'Login'}</Btn>
        </form>
        <div className="or" aria-hidden="true"><span>OR</span></div>
        <button type="button" className="social" onClick={() => social('Google')}><GoogleMark />Continue with Google</button>
        <button type="button" className="social" onClick={() => social('Microsoft')}><MicrosoftMark />Continue with Microsoft</button>
        <p className="auth-foot">Don’t have an account? <Link to="/register" className="link">Create Account</Link></p>
      </div>
      {session.mode === 'demo' && <details className="demo-list" open={!!role}>
        <summary>Try a demo account</summary>
        {DEMO_ACCOUNTS.map(d => (
          <div className="demo-row" key={d.email}>
            <span><b>{d.label}</b><small>{d.email} · {d.password}</small></span>
            <Btn size="sm" type="button" aria-label={`Fill in ${d.label}`} onClick={() => { setF({ email: d.email, password: d.password }); setErr({}); setFormErr('') }}>Fill in</Btn>
          </div>))}
      </details>}
    </AuthPage>
  )
}
const GoogleMark = () => <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.8 6C12.3 13.6 17.6 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" /><path fill="#FBBC05" d="M10.4 28.8c-.5-1.5-.8-3.1-.8-4.8s.3-3.3.8-4.8l-7.8-6C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l7.8-6z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.4 0-11.7-4.1-13.6-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z" /></svg>
const MicrosoftMark = () => <svg width="17" height="17" viewBox="0 0 22 22" aria-hidden="true"><rect width="10" height="10" fill="#F25022" /><rect x="12" width="10" height="10" fill="#7FBA00" /><rect y="12" width="10" height="10" fill="#00A4EF" /><rect x="12" y="12" width="10" height="10" fill="#FFB900" /></svg>

/* ---------- code screen (6 boxes) used by sign up and forgot password ---------- */
function OtpInput({ onChange, invalid, describedBy }) {
  const refs = useRef([])
  const [d6, setD6] = useState(() => Array(6).fill(''))   // kept by position, so a gap never shifts later digits
  useEffect(() => { onChange(d6.join('')) }, [d6])
  const put = (i, v) => setD6(prev => { const a = [...prev]; a[i] = v; return a })
  return (
    <div className="otp" role="group" aria-label="6-digit code">
      {d6.map((d, i) => (
        <input key={i} ref={el => (refs.current[i] = el)} className="otp-box" inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1}`} aria-invalid={invalid || undefined} aria-describedby={describedBy} value={d}
          onChange={e => {
            const v = e.target.value.replace(/\D/g, '')
            if (v.length > 1 && !d) {   // autofill or a fast paste put several digits in one box: spread them from here
              const chunk = v.slice(0, 6 - i).split('')
              setD6(prev => { const a = [...prev]; chunk.forEach((c, k) => { a[i + k] = c }); return a })
              refs.current[Math.min(i + chunk.length, 5)]?.focus(); return
            }
            const one = v.slice(-1); put(i, one); if (one && i < 5) refs.current[i + 1]?.focus()
          }}
          onKeyDown={e => { if (e.key === 'Backspace' && !d && i > 0) { put(i - 1, ''); refs.current[i - 1]?.focus() } }}
          onPaste={e => { const v = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6); if (v) { e.preventDefault(); setD6([...v.split(''), ...Array(6).fill('')].slice(0, 6)); refs.current[Math.min(v.length, 5)]?.focus() } }} />))}
    </div>
  )
}

/* verify / resend: with the API, async functions that check the code on the server (devCode is shown only in development) */
function VerifyCode({ to, onVerified, onChange, verify, resend, devCode }) {
  const [code, setCode] = useState('')
  const [round, setRound] = useState(0)   // a new code empties the boxes
  const [err, setErr] = useState('')
  const [left, setLeft] = useState(45)
  const [busy, setBusy] = useState(false)
  const [hint, setHint] = useState(devCode)
  const toast = useToast()
  useEffect(() => { if (left <= 0) return; const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t) }, [left])
  const submit = async e => {
    e.preventDefault()
    if (code.length < 6) { setErr('Enter all 6 digits of the code.'); return }
    if (verify) {
      setBusy(true)
      try { await verify(code); onVerified(code) } catch (ex) { setErr(ex.message) } finally { setBusy(false) }
      return
    }
    if (code !== DEMO_CODE) { setErr('That code is not correct. Check the message and try again.'); return }
    onVerified(code)
  }
  const again = async () => {
    setLeft(45); setRound(r => r + 1)
    if (resend) { try { const r = await resend(); if (r?.devCode) setHint(r.devCode) } catch (ex) { toast(ex.message); return } }
    toast('A new code is on its way')
  }
  const shown = PK_MOBILE.test(to.trim()) ? asPhone(to) : to.trim()
  return (
    <form onSubmit={submit} noValidate className="auth-center">
      <div className="auth-ill"><ShieldChatArt /></div>
      <h1 className="auth-title">Verify Your Account</h1>
      <p className="sub">Enter the 6-digit code sent to<br /><b className="to">{shown}</b></p>
      <OtpInput key={round} onChange={v => { setCode(v); setErr('') }} invalid={!!err} describedBy={err ? 'otp-e' : 'otp-h'} />
      {err ? <span className="err" id="otp-e" role="alert" style={{ justifyContent: 'center' }}><AlertTriangle size={13} />{err}</span>
        : <span className="hint" id="otp-h">{verify ? (hint ? <>Development: your code is {hint}. E-mail/SMS delivery is planned.</> : 'Check your messages for the code.') : <>Demo: the code is {DEMO_CODE}.</>}</span>}
      <p className="otp-resend">{left > 0 ? <>Resend Code in <span className="num">00:{String(left).padStart(2, '0')}</span></>
        : <button type="button" className="link" onClick={again}>Resend Code</button>}</p>
      <Btn variant="primary" size="lg" className="block" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Checking…' : 'Verify'}</Btn>
      {onChange && <button type="button" className="link auth-sub-link" onClick={onChange}>Change Email / Phone</button>}
    </form>
  )
}

function Done({ title, text, button = 'Go to Login' }) {
  const nav = useNavigate()
  return (
    <div className="auth-center done" role="status">
      <div className="auth-ill"><SuccessArt /></div>
      <h1 className="auth-title">{title}</h1>
      <p className="sub">{text}</p>
      <Btn variant="primary" size="lg" className="go" onClick={() => nav('/login')}>{button}</Btn>
    </div>
  )
}

/* switch between citizen and lawyer sign up (shown on the first step only, so no typed data is lost) */
function RoleSwitch({ role }) {
  const opts = [['citizen', '/register', UserRound, 'Citizen'], ['lawyer', '/register/lawyer', Scale, 'Lawyer']]
  return (
    <nav className="role-switch" aria-label="Choose account type">
      {opts.map(([k, to, Icon, l]) => <Link key={k} to={to} replace className={role === k ? 'on' : ''} aria-current={role === k ? 'page' : undefined}><Icon size={16} aria-hidden="true" />{l}</Link>)}
    </nav>
  )
}

/* ---------- 3. Citizen sign up (Account → Complete, no verification step) ---------- */
function CitizenSignUp() {
  const [step, setStep] = useState(1)
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', confirm: '', terms: false })
  const [err, setErr] = useState({})
  const [busy, setBusy] = useState(false)
  const { mode } = useSession()
  const set = k => v => { setF(x => ({ ...x, [k]: v })); setErr(e => ({ ...e, [k]: undefined })) }
  const submit = async e => {
    e.preventDefault()
    const er = {}
    if (f.name.trim().length < 3) er.name = 'Enter your full name (at least 3 letters).'
    if (!EMAIL.test(f.email.trim())) er.email = 'Enter an email in the format name@example.com.'
    if (!PK_MOBILE.test(f.phone.trim())) er.phone = 'Enter a Pakistani mobile number, for example 0300 1234567.'
    const pe = pwError(f.password); if (pe) er.password = pe
    if (!f.confirm || f.confirm !== f.password) er.confirm = 'Both passwords must match.'
    if (!f.terms) er.terms = 'Please accept the Terms and Privacy Policy.'
    setErr(er); if (Object.keys(er).length) return focusFirst(er)
    if (mode === 'api') {
      setBusy(true)
      try { await api.post('/auth/register/citizen', { fullName: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), password: f.password, acceptTerms: f.terms }) }
      catch (ex) { const fe = apiErrors(ex); setErr(Object.keys(fe).length ? fe : { email: ex.message }); setBusy(false); return focusFirst(Object.keys(fe).length ? fe : { email: 1 }) }
      setBusy(false)
    }
    setStep(2)
  }
  return (
    <AuthPage cls="signup">
      <Brand />
      {step === 1 && <RoleSwitch role="citizen" />}
      <Steps steps={['Account', 'Complete']} step={step} />
      {step === 1 && <form onSubmit={submit} noValidate className="signup-card">
        <div className="auth-head"><h1 className="auth-title">Create Your Account</h1><p className="sub">Join to get legal help easily</p></div>
        <IconInput icon={UserRound} label="Full Name" name="name" autoComplete="name" value={f.name} onChange={set('name')} error={err.name} />
        <IconInput icon={Mail} label="Email Address" name="email" type="email" autoComplete="email" value={f.email} onChange={set('email')} error={err.email} />
        <IconInput icon={Phone} label="Mobile Number" name="phone" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} error={err.phone} />
        <IconInput icon={Lock} label="Password" name="password" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} error={err.password} />
        <IconInput icon={Lock} label="Confirm Password" name="confirm" type="password" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} error={err.confirm} />
        <Terms checked={f.terms} onChange={set('terms')} error={err.terms} />
        <Btn variant="primary" size="lg" className="block" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Creating your account…' : 'Create My Account'}</Btn>
        <p className="auth-foot">Already have an account? <Link to="/login" className="link">Login</Link></p>
        <p className="auth-foot small">Are you a lawyer? <Link to="/register/lawyer" className="link">Register as a lawyer</Link></p>
      </form>}
      {step === 2 && <Done title="Your account is ready" text="Your account has been created. You can now login to ask the AI assistant or find a lawyer." />}
    </AuthPage>
  )
}

/* ---------- 4/5. Lawyer registration (Personal → Professional → Documents → Review) ---------- */
const BARS = ['Islamabad Bar Council', 'Punjab Bar Council', 'Sindh Bar Council', 'Khyber Pakhtunkhwa Bar Council', 'Balochistan Bar Council']
const CITIES = ['Islamabad', 'Rawalpindi', 'Lahore', 'Karachi', 'Peshawar', 'Quetta', 'Multan', 'Faisalabad']
const DOC_TYPES = [['licence', 'Bar council licence', true], ['cnic', 'CNIC (front and back)', true], ['degree', 'Law degree (LLB)', false]]
const MAX_MB = 5
const sizeOf = b => b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

function LawyerSignUp() {
  const [step, setStep] = useState(1)   // 1-4 form steps, 5 code, 6 done
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', confirm: '', photo: null, bar: BARS[0], enrol: '', areas: [], exp: '', city: CITIES[0], terms: false })
  const [docs, setDocs] = useState({})   // key → { name, size, pct, file }
  const [err, setErr] = useState({})
  const [busy, setBusy] = useState(false)
  const [devCode, setDevCode] = useState(null)
  const nav = useNavigate(); const toast = useToast(); const session = useSession()
  const set = k => v => { setF(x => ({ ...x, [k]: v })); setErr(e => ({ ...e, [k]: undefined })) }
  const STEP_OF = { name: 1, email: 1, phone: 1, password: 1, enrol: 2, areas: 2, exp: 2, terms: 4 }
  // API: create the account (pending code), then after the code: sign in once, upload the licence files for the admin, sign out
  const register = async () => {
    setBusy(true)
    try {
      const r = await api.post('/auth/register/lawyer', {
        fullName: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), password: f.password, acceptTerms: f.terms,
        barCouncil: BAR_API[f.bar] || f.bar, enrolmentNo: f.enrol.trim(), experienceYears: +f.exp, city: f.city,
        practiceAreas: f.areas.map(a => a.startsWith('Property') ? 'property' : 'family') })
      setDevCode(r.verification?.devCode || null); setStep(5)
    } catch (ex) {
      const fe = apiErrors(ex); const first = Object.keys(fe)[0]
      if (first) { setErr(fe); setStep(STEP_OF[first] || 1) } else toast(ex.message)
    } finally { setBusy(false) }
  }
  const afterCode = async () => {
    try {
      await session.login(f.email.trim(), f.password, false)
      const kinds = { licence: 'bar_licence', cnic: 'cnic_front', degree: 'degree' }
      const uploaded = []
      for (const [k, d] of Object.entries(docs)) if (d.file) uploaded.push({ kind: kinds[k] || 'other', documentId: (await api.upload('/documents', d.file, { purpose: 'verification' })).id })
      if (uploaded.length) await api.post('/lawyers/me/verification', { documents: uploaded })
      await session.logout()
    } catch (ex) { toast(`Your account is verified, but the documents could not be sent: ${ex.message} You can upload them after you log in.`) }
    setStep(6)
  }
  const check = () => {
    const e = {}
    if (step === 1) {
      if (f.name.trim().length < 3) e.name = 'Enter your full name (at least 3 letters).'
      if (!EMAIL.test(f.email.trim())) e.email = 'Enter an email in the format name@example.com.'
      if (!PK_MOBILE.test(f.phone.trim())) e.phone = 'Enter a Pakistani mobile number, for example 0321 1234567.'
      const pe = pwError(f.password); if (pe) e.password = pe
      if (!f.confirm || f.confirm !== f.password) e.confirm = 'Both passwords must match.'
    }
    if (step === 2) {
      if (f.enrol.trim().length < 4) e.enrol = 'Enter your enrolment number from your licence.'
      if (!f.areas.length) e.areas = 'Choose at least one practice area.'
      if (!/^\d{1,2}$/.test(f.exp)) e.exp = 'Enter your years of experience as a number.'
    }
    if (step === 3) DOC_TYPES.forEach(([k, l, req]) => { if (req && !(docs[k]?.pct === 100)) e[k] = `Choose a file for: ${l}.` })
    if (step === 4 && !f.terms) e.terms = 'Please accept the Terms and Privacy Policy.'
    return e
  }
  const next = ev => {
    ev.preventDefault()
    const e = check(); setErr(e)
    if (Object.keys(e).length) return focusFirst(e)
    if (step === 4 && session.mode === 'api') return register()
    setStep(step + 1)
  }
  const pick = (k, file) => {
    if (!file) return
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) { setErr(e => ({ ...e, [k]: 'Use a PDF, JPG or PNG file.' })); return }
    if (file.size > MAX_MB * 1048576) { setErr(e => ({ ...e, [k]: `The file is larger than ${MAX_MB} MB. Choose a smaller file.` })); return }
    setErr(e => ({ ...e, [k]: undefined }))
    setDocs(d => ({ ...d, [k]: { name: file.name, size: file.size, pct: 10, file } }))
    let p = 10; const t = setInterval(() => { p = Math.min(100, p + 30); setDocs(d => d[k] ? { ...d, [k]: { ...d[k], pct: p } } : d); if (p >= 100) clearInterval(t) }, 180)
  }
  const pickPhoto = file => { if (file && /\.(jpe?g|png)$/i.test(file.name)) set('photo')(URL.createObjectURL(file)) }
  const back = () => { setErr({}); step === 1 ? nav('/register') : setStep(step - 1) }
  const toggleArea = a => set('areas')(f.areas.includes(a) ? f.areas.filter(x => x !== a) : [...f.areas, a])
  return (
    <AuthPage cls="signup lawyer">
      <Brand />
      {step === 1 && <RoleSwitch role="lawyer" />}
      {step <= 4 && <Steps steps={['Personal', 'Professional', 'Documents', 'Review']} step={step} />}
      {step <= 4 && <form onSubmit={next} noValidate>
        <div className="auth-head left"><h1 className="auth-title">Lawyer Registration</h1><p className="sub">Join as a verified lawyer</p></div>

        {step === 1 && <div className="reg-grid">
          <div className="photo-pick">
            <label className="photo-circle" aria-label="Add photo (optional)">
              {f.photo ? <img src={f.photo} alt="" /> : <UserRound size={64} strokeWidth={1.4} aria-hidden="true" />}
              <span className="photo-cam" aria-hidden="true"><Camera size={15} /></span>
              <input type="file" accept=".jpg,.jpeg,.png" className="sr-only" onChange={e => pickPhoto(e.target.files[0])} />
            </label>
            <b>Add Photo</b>
          </div>
          <div>
            <IconInput icon={UserRound} label="Full Name" name="name" autoComplete="name" value={f.name} onChange={set('name')} error={err.name} />
            <IconInput icon={Mail} label="Email Address" name="email" type="email" autoComplete="email" value={f.email} onChange={set('email')} error={err.email} />
            <IconInput icon={Phone} label="Mobile Number" name="phone" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} error={err.phone} />
            <IconInput icon={Lock} label="Password" name="password" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} error={err.password} />
            <IconInput icon={Lock} label="Confirm Password" name="confirm" type="password" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} error={err.confirm} />
          </div>
        </div>}

        {step === 2 && <div className="reg-fields">
          <div className="field"><label htmlFor="bar" className="req-l">Bar Council</label><select id="bar" className="select" name="bar" value={f.bar} onChange={e => set('bar')(e.target.value)}>{BARS.map(c => <option key={c}>{c}</option>)}</select></div>
          <div className={`field ${err.enrol ? 'has-err' : ''}`}><label htmlFor="enrol" className="req-l">Enrolment Number</label><input id="enrol" className="input" name="enrol" value={f.enrol} placeholder="e.g. ICT-2014-1188" aria-invalid={!!err.enrol} aria-describedby={err.enrol ? 'enrol-e' : undefined} onChange={e => set('enrol')(e.target.value)} />{err.enrol && <span className="err" id="enrol-e" role="alert"><AlertTriangle size={13} />{err.enrol}</span>}</div>
          <fieldset className={`field ${err.areas ? 'has-err' : ''}`}><legend className="lbl-like req-l">Practice Area</legend>
            <div className="area-pick">{['Property law', 'Family law'].map(a => <label key={a} className={`area-opt ${f.areas.includes(a) ? 'on' : ''}`}><input type="checkbox" name="areas" checked={f.areas.includes(a)} onChange={() => toggleArea(a)} />{a}</label>)}</div>
            {err.areas && <span className="err" role="alert"><AlertTriangle size={13} />{err.areas}</span>}</fieldset>
          <div className="reg-two">
            <div className={`field ${err.exp ? 'has-err' : ''}`}><label htmlFor="exp" className="req-l">Years of Experience</label><input id="exp" className="input" name="exp" inputMode="numeric" value={f.exp} aria-invalid={!!err.exp} aria-describedby={err.exp ? 'exp-e' : undefined} onChange={e => set('exp')(e.target.value)} />{err.exp && <span className="err" id="exp-e" role="alert"><AlertTriangle size={13} />{err.exp}</span>}</div>
            <div className="field"><label htmlFor="city">City</label><select id="city" className="select" name="city" value={f.city} onChange={e => set('city')(e.target.value)}>{CITIES.map(c => <option key={c}>{c}</option>)}</select></div>
          </div>
        </div>}

        {step === 3 && <div className="doc-list">
          <p className="muted" style={{ fontSize: 13, margin: '0 0 4px' }}>PDF, JPG or PNG, up to {MAX_MB} MB each. Only administrators see these files.</p>
          {DOC_TYPES.map(([k, l, req]) => { const d = docs[k]; return (
            <div key={k} className={`doc-up ${err[k] ? 'has-err' : ''}`}>
              <span className="ico"><FileText size={18} /></span>
              <div className="grow"><b>{l}{req ? <span className="req-star" aria-hidden="true"> *</span> : <span className="muted"> (optional)</span>}</b>
                <span className="s">{d ? `${d.name} · ${sizeOf(d.size)} · ${d.pct < 100 ? `Uploading ${d.pct}%` : 'Uploaded'}` : 'No file chosen'}</span>
                {d && d.pct < 100 && <div className="up-bar" role="progressbar" aria-label={`${l} upload`} aria-valuenow={d.pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${d.pct}%` }} /></div>}
                {err[k] && <span className="err" role="alert"><AlertTriangle size={13} />{err[k]}</span>}</div>
              {d ? <button type="button" className="ra danger" aria-label={`Remove ${l}`} title="Remove" onClick={() => setDocs(x => { const y = { ...x }; delete y[k]; return y })}><X size={16} /></button>
                : <label className="btn ghost sm"><Upload size={14} />Choose file<input type="file" name={k} accept=".pdf,.jpg,.jpeg,.png" className="sr-only" onChange={e => pick(k, e.target.files[0])} /></label>}
            </div>) })}
        </div>}

        {step === 4 && <div className="review">
          <dl className="kv">
            <dt>Full name</dt><dd>{f.name}</dd><dt>Email</dt><dd>{f.email}</dd><dt>Mobile</dt><dd>{f.phone}</dd>
            <dt>Bar council</dt><dd>{f.bar}</dd><dt>Enrolment number</dt><dd>{f.enrol}</dd><dt>Practice area</dt><dd>{f.areas.join(', ')}</dd>
            <dt>Experience</dt><dd>{f.exp} years · {f.city}</dd><dt>Documents</dt><dd>{Object.values(docs).map(d => d.name).join(', ')}</dd>
          </dl>
          <p className="muted" style={{ fontSize: 13 }}>An administrator checks your licence before your profile is shown to citizens, usually within 2 working days.</p>
          <Terms checked={f.terms} onChange={set('terms')} error={err.terms} />
        </div>}

        <div className="auth-actions">
          <Btn type="button" size="lg" className="pill" onClick={back}>Back</Btn>
          <Btn variant="primary" size="lg" className="pill" type="submit" disabled={busy} aria-busy={busy}>{step === 4 ? (busy ? 'Submitting…' : 'Submit Application') : <>Next Step <ArrowRight size={16} /></>}</Btn>
        </div>
        {step === 1 && <p className="auth-foot">Already have an account? <Link to="/login" className="link">Login</Link></p>}
      </form>}
      {step === 5 && (session.mode === 'api'
        ? <VerifyCode to={f.phone} devCode={devCode} verify={code => api.post('/auth/verify', { identifier: f.email.trim(), code })}
            resend={() => api.post('/auth/verify/resend', { identifier: f.email.trim() })} onVerified={afterCode} />
        : <VerifyCode to={f.phone} onVerified={() => setStep(6)} onChange={() => setStep(1)} />)}
      {step === 6 && <Done title="Application Submitted!" text="Your mobile number is verified. An administrator will check your licence. You can login now; your profile goes public after approval." />}
    </AuthPage>
  )
}

export function Register() {
  const { role } = useParams()
  useTitle(role === 'lawyer' ? 'Lawyer Registration' : 'Create Your Account')
  return role === 'lawyer' ? <LawyerSignUp /> : <CitizenSignUp />
}

/* ---------- 6-8. Forgot password → Verify → Set new password → Success ---------- */
export function Forgot() {
  useTitle('Forgot Password')
  const [stage, setStage] = useState('id')
  const [id, setId] = useState(''); const [err, setErr] = useState({})
  const [pw, setPw] = useState({ a: '', b: '' })
  const [code, setCode] = useState(''); const [devCode, setDevCode] = useState(null); const [busy, setBusy] = useState(false)
  const { mode } = useSession(); const live = mode === 'api'
  const ref = useRef()
  const ask = () => api.post('/auth/password/forgot', { identifier: id.trim() })
  const send = async e => {
    e.preventDefault(); const ie = idError(id); if (ie) { setErr({ id: ie }); ref.current?.focus(); return } setErr({})
    if (live) { setBusy(true); try { setDevCode((await ask()).devCode || null) } catch (ex) { setBusy(false); setErr({ id: ex.message }); return } setBusy(false) }
    setStage('code')
  }
  const reset = async e => {
    e.preventDefault()
    const er = {}; const pe = pwError(pw.a); if (pe) er.newpw = pe
    if (!pw.b || pw.b !== pw.a) er.confirmpw = 'Both passwords must match.'
    setErr(er); if (Object.keys(er).length) return focusFirst(er)
    if (live) {
      setBusy(true)
      try { await api.post('/auth/password/reset', { identifier: id.trim(), code, newPassword: pw.a }) }
      catch (ex) { setBusy(false); const fe = apiErrors(ex); setErr(Object.keys(fe).length ? fe : { newpw: ex.message }); return }
      setBusy(false)
    }
    setStage('done')
  }
  return (
    <AuthPage cls={`forgot ${stage === 'done' ? 'with-skyline' : ''}`}>
      <Brand />
      {stage === 'id' && <form onSubmit={send} noValidate className="auth-center">
        <div className="auth-ill"><MailLockArt /></div>
        <h1 className="auth-title">Forgot Password?</h1>
        <p className="sub">Enter your email or mobile number and we’ll send you a reset link.</p>
        <IconInput icon={Mail} label="Email or Phone Number" name="email" autoComplete="username" value={id} onChange={v => { setId(v); setErr({}) }} error={err.id} inputRef={ref} />
        <Btn variant="primary" size="lg" className="block" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Sending…' : 'Send Reset Link'}</Btn>
        <Link to="/login" className="link auth-sub-link"><ArrowLeft size={15} />Back to Login</Link>
      </form>}
      {stage === 'code' && (live
        ? <VerifyCode to={id} devCode={devCode} verify={c => api.post('/auth/password/verify-code', { identifier: id.trim(), code: c })} resend={ask}
            onVerified={c => { setCode(c); setStage('reset') }} onChange={() => setStage('id')} />
        : <VerifyCode to={id} onVerified={() => setStage('reset')} onChange={() => setStage('id')} />)}
      {stage === 'reset' && <form onSubmit={reset} noValidate className="auth-center">
        <div className="auth-ill"><LockCheckArt /></div>
        <h1 className="auth-title">Set New Password</h1>
        <p className="sub">Create a strong password</p>
        <IconInput icon={Lock} label="New Password" name="newpw" type="password" autoComplete="new-password" value={pw.a} onChange={v => { setPw({ ...pw, a: v }); setErr({}) }} error={err.newpw} />
        <IconInput icon={Lock} label="Confirm Password" name="confirmpw" type="password" autoComplete="new-password" value={pw.b} onChange={v => { setPw({ ...pw, b: v }); setErr({}) }} error={err.confirmpw} />
        <Btn variant="primary" size="lg" className="block" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : 'Reset Password'}</Btn>
        <button type="button" className="link auth-sub-link" onClick={() => setStage('code')}><ArrowLeft size={15} />Back</button>
      </form>}
      {stage === 'done' && <><Done title="Password Reset Successful!" text={<>Your password has been reset successfully.<br />You can now login to your account.</>} /><div className="skyline"><SkylineArt /></div></>}
    </AuthPage>
  )
}
