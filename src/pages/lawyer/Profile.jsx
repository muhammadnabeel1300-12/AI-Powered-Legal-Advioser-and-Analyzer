import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Star, Scale, MapPin, Pencil, BadgeCheck } from 'lucide-react'
import { Btn, Modal, Avatar, Badge, useToast, PageSkeleton } from '../../components/ui'
import { useSession } from '../../components/session'
import { api } from '../../lib/api'

// My Profile (lawyer): photo, name, area, rating, About Me, experience and location (reference picture)
export function LawyerProfile() {
  const { user } = useSession()
  const [l, setL] = useState(null); const [loadErr, setLoadErr] = useState('')
  useEffect(() => { api.get('/lawyers/me').then(setL).catch(e => setLoadErr(e.message)) }, [])
  const [edit, setEdit] = useState(null)
  const [err, setErr] = useState({})
  const toast = useToast()
  const save = async () => {
    const e = {}
    if (!edit.title.trim()) e.title = 'Enter your practice title.'
    if (edit.about.trim().length < 20) e.about = 'Write at least 20 characters about yourself.'
    if (!/^\d{1,2}$/.test(edit.exp.trim())) e.exp = 'Enter the number of years, for example 8.'
    if (edit.city.trim().length < 2) e.city = 'Enter your city.'
    setErr(e); if (Object.keys(e).length) return
    try { setL(await api.patch('/lawyers/me', { specialization: edit.title.trim(), bio: edit.about.trim(), experienceYears: Number(edit.exp), city: edit.city.trim() })) }
    catch (ex) { const x = ex.fields || {}; setErr({ title: x.specialization, about: x.bio || (Object.keys(x).length ? undefined : ex.message), exp: x.experienceYears, city: x.city }); return }
    setEdit(null); toast('Profile saved')
  }
  const F = ({ k, label, area }) => (
    <div className={`field ${err[k] ? 'has-err' : ''}`}><label htmlFor={`pf-${k}`}>{label}</label>
      {area ? <textarea id={`pf-${k}`} className="textarea" rows={4} value={edit[k]} onChange={e => setEdit({ ...edit, [k]: e.target.value })} />
        : <input id={`pf-${k}`} className="input" value={edit[k]} onChange={e => setEdit({ ...edit, [k]: e.target.value })} />}
      {err[k] && <span className="err" role="alert">{err[k]}</span>}</div>)
  if (!l) return loadErr ? <div className="callout danger" role="alert">{loadErr}</div> : <PageSkeleton />
  const name = user.fullName.replace('Adv. ', ''), approved = l.verificationStatus === 'approved'
  const STATE = { rejected: 'Application not approved', suspended: 'Suspended by an administrator', documents_requested: 'More documents requested' }
  return (
    <>
      <h1 className="sr-only">My Profile</h1>
      <section className="card prof-head">
        <div className="prof-photo"><Avatar name={name} size={116} /></div>
        <div className="grow">
          <h2>{name}</h2>
          <div className="prof-title">{l.specialization || 'Lawyer'}</div>
          <div className="prof-rate"><Star size={17} fill="#F2B01E" color="#F2B01E" aria-hidden="true" /><b>{l.reviewCount ? Math.round(l.ratingAvg * 10) / 10 : '—'}</b><Link to="/lawyer/reviews" className="muted">({l.reviewCount || 0} reviews)</Link></div>
          {approved ? <Badge tone="success" icon={BadgeCheck}>Verified by admin</Badge> : <Badge tone="warning">{STATE[l.verificationStatus] || 'Waiting for admin verification'}</Badge>}
        </div>
        <Btn variant="primary" icon={Pencil} onClick={() => { setErr({}); setEdit({ title: l.specialization || '', about: l.bio || '', exp: String(l.experienceYears ?? ''), city: l.city || '' }) }}>Edit Profile</Btn>
      </section>
      <section className="card prof-about">
        <h3>About Me</h3>
        <p>{l.bio || 'Add a short introduction for clients.'}</p>
        <div className="prof-facts">
          <div className="fact"><span className="fi"><Scale size={24} /></span><div><small>Experience</small><b>{l.experienceYears} years</b></div></div>
          <div className="fact"><span className="fi"><MapPin size={24} /></span><div><small>Location</small><b>{l.city}, Pakistan</b></div></div>
        </div>
      </section>
      <Modal open={!!edit} onClose={() => setEdit(null)} label="Edit profile">
        {edit && <><h3 style={{ marginBottom: 12 }}>Edit Profile</h3>
          {F({ k: 'title', label: 'Specialization' })}{F({ k: 'about', label: 'About me', area: true })}{F({ k: 'exp', label: 'Experience (years)' })}{F({ k: 'city', label: 'City' })}
          <div className="m-actions"><Btn onClick={() => setEdit(null)}>Cancel</Btn><Btn variant="primary" onClick={save}>Save</Btn></div></>}
      </Modal>
    </>
  )
}
