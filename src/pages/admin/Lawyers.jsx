import { useState, useEffect } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { Eye, BadgeCheck, XCircle, Ban, Trash2, FileText, GraduationCap, Briefcase, ArrowLeft, FilePlus, Clock, CheckCircle2, AlertTriangle , Pencil } from 'lucide-react'
import { PageHeader, Btn, Avatar, Status, useTable, SearchBox, Th, Pager, RowAction, Confirm, Tabs, useToast, Modal, Field, Badge, PageSkeleton, Empty } from '../../components/ui'
import { LAWYERS } from '../../data/mock'
import { useAdmin, NO_PERM, LimitedNote } from '../../components/admins'
import { useApiMode } from '../../components/session'
import { toCard } from '../../components/directory'
import { api, day, sizeLabel } from '../../lib/api'

// admin list row from the API (all statuses) in the card shape used below
const adminCard = l => ({ ...toCard(l), date: day(l.createdAt), userId: l.userId, email: l.email })

export function AdminLawyers() {
  const apiMode = useApiMode()
  const [rows, setRows] = useState(apiMode ? [] : LAWYERS)
  const [loading, setLoading] = useState(apiMode)
  const [tab, setTab] = useState('All')
  const [confirm, setConfirm] = useState(null)
  const nav = useNavigate(); const toast = useToast(); const { can, audit, decide } = useAdmin()
  useEffect(() => { if (apiMode) api.get('/admin/lawyers?limit=100').then(r => setRows(r.items.map(adminCard))).catch(e => toast(e.message, 'error')).finally(() => setLoading(false)) }, [apiMode])
  // with the API the change is saved first; the list changes only if the server accepted it
  const decideRow = async (l, decision, status, msg) => {
    if (apiMode) { try { await decide(l, decision) } catch (e) { toast(e.message, 'error'); return } }
    else decide(l, decision)
    setRows(r => r.map(x => x.id === l.id ? { ...x, status } : x)); toast(msg)
  }
  const del = async l => {
    if (apiMode) { try { await api.del(`/admin/lawyers/${l.id}`) } catch (e) { toast(e.message, 'error'); return } }
    setRows(r => r.filter(x => x.id !== l.id)); toast('Lawyer deleted', 'error'); audit('Deleted lawyer', l.id)
  }
  const map = { All: null, 'Pending Verification': 'Pending Verification', Verified: 'Verified', Rejected: 'Rejected', Suspended: 'Suspended' }
  const count = k => k === 'All' ? rows.length : rows.filter(r => r.status === k).length
  const filtered = rows.filter(r => !map[tab] || r.status === map[tab])
  const t = useTable(filtered, { searchKeys: ['id', 'name', 'spec'], pageSize: 6 })
  return (
    <>
      <PageHeader eyebrow="People" title="Lawyer Management" desc="Verify credentials before any lawyer appears in the public directory.">
      </PageHeader>
      <Tabs id="lw" value={tab} onChange={setTab} tabs={Object.keys(map).map(k => ({ key: k, label: k === 'Pending Verification' ? 'Pending' : k, count: count(k) }))} />
      <LimitedNote mod="lawyers" />
      <div className="tbl-wrap">
        <div className="tbl-bar"><SearchBox value={t.q} onChange={t.setQ} placeholder="Search lawyers or ID" /></div>
        {loading ? <PageSkeleton /> : <div className="tbl-scroll"><table>
          <thead><tr><Th t={t} k="id">Lawyer ID</Th><Th>Lawyer</Th><Th t={t} k="spec">Specialization</Th><Th t={t} k="exp">Experience</Th><Th>Bar Council</Th><Th t={t} k="status">Verification</Th><Th t={t} k="date">Registered</Th><Th>Actions</Th></tr></thead>
          <tbody>{t.view.map(l => (
            <tr key={l.id}>
              <td className="num" style={{ fontWeight: 700 }}>{l.id}</td>
              <td><div className="cell-user"><Avatar name={l.name} size={34} /><div><b>{l.name}</b><span>{l.city}</span></div></div></td>
              <td>{l.spec}</td><td className="num">{l.exp} yrs</td><td className="muted">{l.bar}</td><td><Status s={l.status} /></td><td className="num">{l.date}</td>
              <td><div className="row-actions">
                <RowAction icon={Eye} label="Review" onClick={() => nav(`/admin/lawyers/${l.id}`)} />
                {l.status === 'Pending Verification' && <RowAction icon={BadgeCheck} label="Approve" tone="ok" onClick={() => { audit('Approved lawyer', `${l.id} · ${l.name}`); decideRow(l, 'Approved', 'Verified', `${l.name} approved and published`) }} disabled={!can('lawyers', 'verify')} reason={NO_PERM} />}
                {l.status !== 'Suspended' && <RowAction icon={Ban} label="Suspend" onClick={() => setConfirm({ l, a: 'suspend' })} disabled={!can('lawyers', 'suspend')} reason={NO_PERM} />}
                <RowAction icon={Trash2} label="Delete" tone="danger" onClick={() => setConfirm({ l, a: 'delete' })} disabled={!can('lawyers', 'delete')} reason={NO_PERM} /></div></td>
            </tr>))}</tbody>
        </table></div>}
        <Pager t={t} />
      </div>
      <Confirm open={!!confirm} onClose={() => setConfirm(null)} danger title={confirm?.a === 'delete' ? 'Delete lawyer account?' : 'Suspend lawyer?'} confirmLabel={confirm?.a === 'delete' ? 'Delete' : 'Suspend'}
        body={confirm?.a === 'delete' ? 'The profile is removed from the directory. Active consultations will be closed and clients notified.' : 'The profile is hidden from the directory and new requests are paused. Existing cases are unaffected.'}
        onConfirm={() => { if (confirm.a === 'delete') del(confirm.l); else { audit('Suspended lawyer', confirm.l.id); decideRow(confirm.l, 'Suspended', 'Suspended', 'Lawyer suspended') } }} />
    </>
  )
}

export function LawyerVerification() {
  const apiMode = useApiMode()
  const { id } = useParams()
  const [live, setLive] = useState(null); const [loadErr, setLoadErr] = useState('')
  useEffect(() => { if (apiMode) api.get(`/admin/lawyers/${id}`).then(r => setLive(r)).catch(e => setLoadErr(e.message)) }, [apiMode, id])
  if (apiMode && !live) return loadErr ? <div className="card"><Empty kind="people" title="Lawyer not found" text={loadErr} action={<Link to="/admin/lawyers" className="btn primary">All lawyers</Link>} /></div> : <PageSkeleton />
  return <Verification key={live?.id || id} l={live ? { ...adminCard({ ...live, fullName: live.account?.fullName }), live } : LAWYERS.find(x => x.id === id) || LAWYERS[2]} />
}

function Verification({ l }) {
  const live = l.live
  const [status, setStatus] = useState(l.status)
  const [modal, setModal] = useState(null)
  const [reason, setReason] = useState('')
  const [info, setInfo] = useState({ spec: l.spec, city: l.city, fee: l.fee, langs: l.langs }); const [draft, setDraft] = useState(info)
  const [events, setEvents] = useState([['Application submitted', l.date, true], ['Documents uploaded (3 files)', l.date, true], ['Under admin review', 'Now', status === 'Pending Verification']])
  const toast = useToast(); const { can, audit, decide } = useAdmin(); const gate = (m, a) => can(m, a) ? {} : { disabled: true, title: NO_PERM, 'aria-label': undefined }
  const DECISION = { 'Lawyer approved': 'Approved', 'Application rejected': 'Rejected', 'Additional documents requested': 'Documents requested', 'Lawyer suspended': 'Suspended' }
  const act = async (s, msg) => {
    if (live && DECISION[msg]) { try { await decide(l, DECISION[msg], reason) } catch (e) { toast(e.message, 'error'); return } }
    else if (live) { toast(msg); return }
    setStatus(s); setEvents(e => [...e.filter(x => x[0] !== msg), [msg, 'Just now', true]]); toast(msg); audit(msg, `${l.id} · ${l.name}${reason.trim() ? ` · ${reason.trim()}` : ''}`); if (DECISION[msg] && !live) decide(l, DECISION[msg], reason) }
  const KIND = { bar_licence: 'Bar council licence', cnic_front: 'CNIC copy', cnic_back: 'CNIC (back)', degree: 'Law degree certificate', photo: 'Photo', other: 'Other document' }
  const docs = live ? (live.verifications || []).flatMap(v => v.documents).filter(d => d.file).map(d => [KIND[d.kind] || d.kind, `${d.file.mimeType.split('/')[1].toUpperCase()} · ${sizeLabel(d.file.sizeBytes)}`, 'ok', d.documentId])
    : [['Licence copy', 'PDF · 1.4 MB', 'ok'], ['Law degree certificate', 'PDF · 2.1 MB', 'ok'], ['CNIC copy', 'JPG · 0.9 MB', 'warn']]
  const openDoc = async (n, docId) => {
    if (!docId) return toast(`Opening ${n} (demo)`)
    try { const blob = await api.blob(`/documents/${docId}/download`); window.open(URL.createObjectURL(blob), '_blank', 'noopener') } catch (e) { toast(e.message, 'error') }
  }
  return (
    <>
      <Link to="/admin/lawyers" className="muted" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontWeight: 700, fontSize: 13, marginBottom: 14 }}><ArrowLeft size={14} />All lawyers</Link>
      <div className="card" style={{ display: 'flex', gap: 22, alignItems: 'center', flexWrap: 'wrap', marginBottom: 18, background: 'linear-gradient(120deg,var(--surface),var(--ivory))' }}>
        <Avatar name={l.name} size={78} />
        <div style={{ flex: 1, minWidth: 220 }}><div className="eyebrow">{l.id}</div><h1 className="serif" style={{ fontSize: 30, fontWeight: 600 }}>{l.name}</h1><div className="muted">{info.spec} · {info.city} · {l.exp} years</div><div style={{ marginTop: 8 }}><Status s={status} /></div></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Btn variant="success" icon={BadgeCheck} onClick={() => act('Verified', 'Lawyer approved')} {...gate('lawyers', 'verify')}>Approve</Btn>
          <Btn icon={Pencil} onClick={() => { setDraft(info); setModal('edit') }} {...gate('lawyers', 'verify')}>Edit info</Btn>
          <Btn icon={FilePlus} onClick={() => setModal('docs')} {...gate('lawyers', 'verify')}>Request documents</Btn>
          <Btn variant="danger" icon={XCircle} onClick={() => setModal('reject')} {...gate('lawyers', 'verify')}>Reject</Btn>
          <Btn icon={Ban} onClick={() => act('Suspended', 'Lawyer suspended')} {...gate('lawyers', 'suspend')}>Suspend</Btn>
          <Btn variant="danger" icon={Trash2} onClick={() => setModal('delete')} {...gate('lawyers', 'delete')}>Delete</Btn>
        </div>
      </div>
      <div className="grid g-8-4">
        <div style={{ display: 'grid', gap: 18 }}>
          <div className="card"><h3 style={{ marginBottom: 12 }}>Professional profile</h3>
            <dl className="kv"><dt>Headline</dt><dd>{info.spec} advocate, {info.city}</dd><dt>About</dt><dd style={{ fontWeight: 500 }}>{l.bio}</dd><dt>Languages</dt><dd>{info.langs}</dd><dt>Fee range</dt><dd>{info.fee}</dd></dl></div>
          <div className="grid g2">
            <div className="card"><h3 style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}><GraduationCap size={17} color="var(--gold)" />Education</h3><div className="list-row"><div className="grow"><b>LL.B. (Hons)</b><span className="s">Sample University · 2012</span></div></div><div className="list-row"><div className="grow"><b>Bar-at-Law course</b><span className="s">Sample Institute · 2014</span></div></div></div>
            <div className="card"><h3 style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}><Briefcase size={17} color="var(--gold)" />Experience</h3><div className="list-row"><div className="grow"><b>Independent Advocate</b><span className="s">2018 – Present</span></div></div><div className="list-row"><div className="grow"><b>Associate, Sample Chambers</b><span className="s">2014 – 2018</span></div></div></div>
          </div>
          <div className="card"><h3 style={{ marginBottom: 4 }}>Licence information</h3><div className="card-sub">Compare against the issuing bar council’s official record before approving.</div>
            <dl className="kv"><dt>Issuing council</dt><dd>{l.bar}</dd><dt>Enrolment no.</dt><dd className="num">{l.enrol}</dd><dt>Court level</dt><dd>High Court (sample)</dd></dl>
            <div className="callout warn" style={{ marginTop: 14 }}><AlertTriangle size={17} color="var(--warning)" /><span>Sample data only. Real verification must be checked against official bar records.</span></div></div>
          <div className="card"><h3 style={{ marginBottom: 12 }}>Uploaded credentials</h3>
            {docs.length === 0 && <p className="muted" style={{ fontSize: 13 }}>No documents uploaded yet.</p>}{docs.map(([n, m, s, docId]) => <div className="list-row" key={n + (docId || '')}><span className="ico"><FileText size={16} /></span><div className="grow"><b>{n}</b><span className="s">{m}</span></div>{s === 'ok' ? <Badge tone="success" icon={CheckCircle2}>Legible</Badge> : <Badge tone="warning" icon={AlertTriangle}>Low quality</Badge>}<Btn size="sm" onClick={() => openDoc(n, docId)}>Open</Btn></div>)}</div>
        </div>
        <div className="card" style={{ alignSelf: 'start' }}><h3 style={{ marginBottom: 14 }}>Verification timeline</h3>
          <div className="tl-list">{events.map(([a, d, done], i) => <div key={a} className={`tl-item ${done ? 'done' : ''} ${i === events.length - 1 ? 'now' : ''}`}><div className="pt">{done && <CheckCircle2 size={10} />}</div><b>{a}</b><span>{d}</span></div>)}</div>
          <div className="callout gold" style={{ marginTop: 6 }}><Clock size={16} /><span>Decisions are recorded with your admin identity in the audit log.</span></div></div>
      </div>
      <Modal open={modal === 'edit'} onClose={() => setModal(null)} label="Edit lawyer information">
        <h3>Edit lawyer information</h3><p className="muted sub" style={{ marginBottom: 14 }}>Correct listing details. Credentials can only be changed by the lawyer through re-verification.</p>
        <div className="row"><Field label="Specialization"><select className="select" value={draft.spec} onChange={e => setDraft({ ...draft, spec: e.target.value })}><option>Family Law</option><option>Property Disputes</option></select></Field>
          <Field label="City"><select className="select" value={draft.city} onChange={e => setDraft({ ...draft, city: e.target.value })}>{['Islamabad', 'Rawalpindi', 'Lahore', 'Karachi', 'Peshawar', 'Multan', 'Quetta'].map(c => <option key={c}>{c}</option>)}</select></Field></div>
        <div className="row"><Field label="Fee range"><input className="input" value={draft.fee} onChange={e => setDraft({ ...draft, fee: e.target.value })} /></Field><Field label="Languages"><input className="input" value={draft.langs} onChange={e => setDraft({ ...draft, langs: e.target.value })} /></Field></div>
        <div className="m-actions"><Btn onClick={() => setModal(null)}>Cancel</Btn><Btn variant="primary" disabled={!draft.fee.trim() || !draft.langs.trim()} onClick={() => { setInfo(draft); setModal(null); setEvents(e => [...e, ['Listing details edited by admin', 'Just now', true]]); toast('Lawyer information updated · recorded in the audit log') }}>Save changes</Btn></div>
      </Modal>
      <Modal open={modal === 'reject' || modal === 'docs'} onClose={() => setModal(null)}>
        <h3>{modal === 'reject' ? 'Reject application' : 'Request additional documents'}</h3>
        <p className="muted sub" style={{ marginBottom: 14 }}>{modal === 'reject' ? 'A reason is required and will be sent to the applicant.' : 'Tell the applicant exactly what is missing.'}</p>
        <Field label={modal === 'reject' ? 'Reason' : 'Message'}><textarea className="textarea" value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Licence image is unreadable. Please upload a clearer scan." /></Field>
        <div className="m-actions"><Btn onClick={() => setModal(null)}>Cancel</Btn><Btn variant="primary" disabled={!reason.trim()} onClick={() => { modal === 'reject' ? act('Rejected', 'Application rejected') : act(status, 'Additional documents requested'); setReason(''); setModal(null) }}>{modal === 'reject' ? 'Reject' : 'Send request'}</Btn></div>
      </Modal>
      <Confirm open={modal === 'delete'} onClose={() => setModal(null)} danger title="Delete this lawyer?" body="This permanently removes the profile and credentials. This cannot be undone." confirmLabel="Delete" onConfirm={async () => { if (live) { try { await api.del(`/admin/lawyers/${l.id}`) } catch (e) { toast(e.message, 'error'); return } } toast('Lawyer deleted', 'error') }} />
    </>
  )
}
