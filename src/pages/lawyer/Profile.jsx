import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Star, Scale, MapPin, Pencil, BadgeCheck } from 'lucide-react'
import { Btn, Modal, Avatar, Badge, useToast, PageSkeleton } from '../../components/ui'
import { LAWYERS } from '../../data/mock'
import { DEMO_LAWYER } from '../../components/consults'
import { useSession } from '../../components/session'
import { api } from '../../lib/api'

// My Profile (lawyer): photo, name, area, rating, About Me, experience and location (reference picture)
const KEY = 'ala-lawyer-profile'
export function LawyerProfile() {
  const { user, mode } = useSession()
  const [live, setLive] = useState(null)
  useEffect(() => { if (user) api.get('/lawyers/me').then(setLive).catch(() => {}) }, [user])
  const demo = LAWYERS.find(x => x.name === DEMO_LAWYER) || LAWYERS[0]
  const l = live ? { name: user.fullName, rating: live.ratingAvg, reviews: live.reviewCount, status: live.verificationStatus } : demo
  useEffect(() => { if (live) setP({ title: live.specialization || 'Lawyer', about: live.bio || 'Add a short introduction for clients.', exp: `${live.experienceYears}+ Years`, city: `${live.city}, Pakistan` }) }, [live])
  const start = mode === 'api' ? { title: '', about: '', exp: '', city: '' } : (() => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } })() || {
    title: 'Family Lawyer', about: 'Experienced lawyer in family and property cases.', exp: `${l.exp}+ Years`, city: `${l.city}, Pakistan` }
  const [p, setP] = useState(start)
  const [edit, setEdit] = useState(null)
  const [err, setErr] = useState({})
  const toast = useToast()
  const save = async () => {
    const e = {}
    if (!edit.title.trim()) e.title = 'Enter your practice title.'
    if (edit.about.trim().length < 20) e.about = 'Write at least 20 characters about yourself.'
    setErr(e); if (Object.keys(e).length) return
    if (live) {   // bio, experience and city are saved to the lawyers collection
      const years = parseInt(edit.exp, 10); const city = edit.city.split(',')[0].trim()
      try { setLive(await api.patch('/lawyers/me', { bio: edit.about.trim(), ...(Number.isFinite(years) ? { experienceYears: years } : {}), ...(city.length >= 2 ? { city } : {}) })) }
      catch (ex) { setErr({ about: ex.message }); return }
    }
    setP(edit); try { localStorage.setItem(KEY, JSON.stringify(edit)) } catch { /* ignore */ }
    setEdit(null); toast('Profile saved')
  }
  const F = ({ k, label, area }) => (
    <div className={`field ${err[k] ? 'has-err' : ''}`}><label htmlFor={`pf-${k}`}>{label}</label>
      {area ? <textarea id={`pf-${k}`} className="textarea" rows={4} value={edit[k]} onChange={e => setEdit({ ...edit, [k]: e.target.value })} />
        : <input id={`pf-${k}`} className="input" value={edit[k]} onChange={e => setEdit({ ...edit, [k]: e.target.value })} />}
      {err[k] && <span className="err" role="alert">{err[k]}</span>}</div>)
  if (mode === 'api' && !live) return <PageSkeleton />   // never show the sample lawyer while the real profile loads
  return (
    <>
      <h1 className="sr-only">My Profile</h1>
      <section className="card prof-head">
        <div className="prof-photo"><Avatar name={l.name.replace('Adv. ', '')} size={116} /></div>
        <div className="grow">
          <h2>{l.name.replace('Adv. ', '')}</h2>
          <div className="prof-title">{p.title}</div>
          <div className="prof-rate"><Star size={17} fill="#F2B01E" color="#F2B01E" aria-hidden="true" /><b>{l.reviews ? Math.round(l.rating * 10) / 10 : '—'}</b><Link to="/lawyer/reviews" className="muted">({l.reviews} reviews)</Link></div>
          {!live || live.verificationStatus === 'approved' ? <Badge tone="success" icon={BadgeCheck}>Verified by admin</Badge> : <Badge tone="warning">Waiting for admin verification</Badge>}
        </div>
        <Btn variant="primary" icon={Pencil} onClick={() => { setErr({}); setEdit(p) }}>Edit Profile</Btn>
      </section>
      <section className="card prof-about">
        <h3>About Me</h3>
        <p>{p.about}</p>
        <div className="prof-facts">
          <div className="fact"><span className="fi"><Scale size={24} /></span><div><small>Experience</small><b>{p.exp}</b></div></div>
          <div className="fact"><span className="fi"><MapPin size={24} /></span><div><small>Location</small><b>{p.city}</b></div></div>
        </div>
      </section>
      <Modal open={!!edit} onClose={() => setEdit(null)} label="Edit profile">
        {edit && <><h3 style={{ marginBottom: 12 }}>Edit Profile</h3>
          {F({ k: 'title', label: 'Practice title' })}{F({ k: 'about', label: 'About me', area: true })}{F({ k: 'exp', label: 'Experience' })}{F({ k: 'city', label: 'Location' })}
          <div className="m-actions"><Btn onClick={() => setEdit(null)}>Cancel</Btn><Btn variant="primary" onClick={save}>Save</Btn></div></>}
      </Modal>
    </>
  )
}
