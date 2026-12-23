import { useState, useEffect } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { Eye, BadgeCheck, XCircle, Ban, Trash2, FileText, ArrowLeft, FilePlus, Clock, CheckCircle2, AlertTriangle, Pencil, RotateCcw } from 'lucide-react'
import { PageHeader, Btn, Avatar, Status, useTable, SearchBox, Th, Pager, RowAction, Confirm, Tabs, useToast, Modal, Field, PageSkeleton, Empty } from '../../components/ui'
import { useAdmin, NO_PERM, LimitedNote } from '../../components/admins'
import { toCard } from '../../components/directory'
import { api, day, sizeLabel, stamp } from '../../lib/api'
import { openDocument } from '../../lib/files'

// admin list row from the API (all statuses) in the card shape used below
const adminCard = l => ({ ...toCard(l), date: day(l.createdAt), userId: l.userId, email: l.email })

export function AdminLawyers() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('All')
  const [confirm, setConfirm] = useState(null)
  const nav = useNavigate(); const toast = useToast(); const { can, decide } = useAdmin()
  useEffect(() => { api.all('/admin/lawyers').then(r => setRows(r.items.map(adminCard))).catch(e => toast(e.message, 'error')).finally(() => setLoading(false)) }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  // with the API the change is saved first; the list changes only if the server accepted it
  const decideRow = async (l, decision, status, msg) => {
    try { await decide(l, decision) } catch (e) { toast(e.message, 'error'); return }
    setRows(r => r.map(x => x.id === l.id ? { ...x, status } : x)); toast(msg)
  }
  const del = async l => {
    try { await api.del(`/admin/lawyers/${l.id}`) } catch (e) { toast(e.message, 'error'); return }
    setRows(r => r.filter(x => x.id !== l.id)); toast('Lawyer account closed')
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
          <tbody>{t.view.length === 0 && <tr><td colSpan={8}><Empty kind="people" title="No lawyers here" text="Applications appear here when a lawyer registers." /></td></tr>}{t.view.map(l => (
            <tr key={l.id}>
              <td className="num" style={{ fontWeight: 700 }}>{l.id}</td>
              <td><div className="cell-user"><Avatar name={l.name} size={34} /><div><b>{l.name}</b><span>{l.city}</span></div></div></td>
              <td>{l.spec}</td><td className="num">{l.exp} yrs</td><td className="muted">{l.bar}</td><td><Status s={l.status} /></td><td className="num">{l.date}</td>
              <td><div className="row-actions">
                <RowAction icon={Eye} label="Review" onClick={() => nav(`/admin/lawyers/${l.id}`)} />
                {l.status === 'Pending Verification' && <RowAction icon={BadgeCheck} label="Approve" tone="ok" onClick={() => { decideRow(l, 'Approved', 'Verified', `${l.name} approved and published`) }} disabled={!can('lawyers', 'verify')} reason={NO_PERM} />}
                {l.status === 'Suspended' && <RowAction icon={RotateCcw} label="Reinstate" tone="ok" onClick={() => decideRow(l, 'Reinstated', 'Verified', `${l.name} is listed again`)} disabled={!can('lawyers', 'suspend')} reason={NO_PERM} />}
                {l.status === 'Verified' && <RowAction icon={Ban} label="Suspend" onClick={() => setConfirm({ l, a: 'suspend' })} disabled={!can('lawyers', 'suspend')} reason={NO_PERM} />}
                <RowAction icon={Trash2} label="Delete" tone="danger" onClick={() => setConfirm({ l, a: 'delete' })} disabled={!can('lawyers', 'delete')} reason={NO_PERM} /></div></td>
            </tr>))}</tbody>
        </table></div>}
        <Pager t={t} />
      </div>
      <Confirm open={!!confirm} onClose={() => setConfirm(null)} danger title={confirm?.a === 'delete' ? 'Delete lawyer account?' : 'Suspend lawyer?'} confirmLabel={confirm?.a === 'delete' ? 'Delete' : 'Suspend'}
        body={confirm?.a === 'delete' ? 'The profile is removed from the directory. Active consultations will be closed and clients notified.' : 'The profile is hidden from the directory and new requests are paused. Existing cases are unaffected.'}
        onConfirm={() => { if (confirm.a === 'delete') del(confirm.l); else decideRow(confirm.l, 'Suspended', 'Suspended', 'Lawyer suspended') }} />
    </>
  )
}

export function LawyerVerification() {
  const { id } = useParams()
  const [live, setLive] = useState(null); const [err, setErr] = useState('')
  const load = () => api.get(`/admin/lawyers/${id}`).then(setLive).catch(e => setErr(e.message))
  useEffect(() => { setLive(null); setErr(''); load() }, [id])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!live) return err ? <div className="card"><Empty kind="people" title="Lawyer not found" text={err} action={<Link to="/admin/lawyers" className="btn primary">All lawyers</Link>} /></div> : <PageSkeleton />
  return <Verification l={{ ...adminCard({ ...live, fullName: live.account?.fullName }), email: live.account?.email, live }} reload={load} />
}

const DECIDED = { approved: 'Approved', rejected: 'Rejected', documents_requested: 'More documents requested', suspended: 'Suspended', reinstated: 'Reinstated' }
const CITIES = ['Islamabad', 'Rawalpindi', 'Lahore', 'Karachi', 'Peshawar', 'Multan', 'Quetta']
function Verification({ l, reload }) {
  const live = l.live, status = l.status, raw = live.verificationStatus
  const [modal, setModal] = useState(null)
  const [reason, setReason] = useState(''); const [err, setErr] = useState('')
  const [draft, setDraft] = useState({ spec: '', city: '', fee: '', langs: '' })
  const toast = useToast(); const nav = useNavigate(); const { can, decide } = useAdmin()
  const gate = (a, from) => !can('lawyers', a) ? { disabled: true, title: NO_PERM } : from && !from.includes(raw) ? { disabled: true, title: `Not possible while the lawyer is ${status.toLowerCase()}` } : {}
  const act = async (decision, msg, why = '') => { try { await decide(l, decision, why); toast(msg); await reload() } catch (e) { toast(e.message, 'error') } }
  const events = [['Application submitted', live.createdAt], ...(live.verifications || []).flatMap(v => v.decisions || []).map(d => [`${DECIDED[d.decision] || d.decision}${d.reason ? ` · ${d.reason}` : ''}`, d.at])].sort((a, b) => a[1].localeCompare(b[1]))
  const saveInfo = async () => {
    const languages = draft.langs.split(',').map(x => x.trim()).filter(Boolean)
    if (!/^\d+$/.test(draft.fee)) return setErr('Enter the fee in rupees, numbers only.')
    if (!languages.length) return setErr('Enter at least one language.')
    try { await api.patch(`/admin/lawyers/${l.id}`, { specialization: draft.spec.trim(), city: draft.city, consultationFee: Number(draft.fee), languages }); await reload(); setModal(null); toast('Lawyer information updated and recorded in the audit log') } catch (e) { setErr(Object.values(e.fields || {})[0] || e.message) }
  }
  const KIND = { bar_licence: 'Bar council licence', cnic_front: 'CNIC copy', cnic_back: 'CNIC (back)', degree: 'Law degree certificate', photo: 'Photo', other: 'Other document' }
  const docs = (live.verifications || []).flatMap(v => v.documents).filter(d => d.file).map(d => [KIND[d.kind] || d.kind, `${d.file.mimeType.split('/')[1].toUpperCase()} · ${sizeLabel(d.file.sizeBytes)}`, d.documentId])
  const openDoc = async docId => { try { await openDocument(docId) } catch (e) { toast(e.message, 'error') } }
  return (
    <>
      <Link to="/admin/lawyers" className="muted" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontWeight: 700, fontSize: 13, marginBottom: 14 }}><ArrowLeft size={14} />All lawyers</Link>
      <div className="card" style={{ display: 'flex', gap: 22, alignItems: 'center', flexWrap: 'wrap', marginBottom: 18, background: 'linear-gradient(120deg,var(--surface),var(--ivory))' }}>
        <Avatar name={l.name} size={78} />
        <div style={{ flex: 1, minWidth: 220 }}><div className="eyebrow">{l.id}</div><h1 className="serif" style={{ fontSize: 30, fontWeight: 600 }}>{l.name}</h1><div className="muted">{l.spec} · {l.city} · {l.exp} years</div><div style={{ marginTop: 8 }}><Status s={status} /></div></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Btn variant="success" icon={BadgeCheck} onClick={() => act('Approved', 'Lawyer approved')} {...gate('verify', ['pending', 'documents_requested', 'rejected'])}>Approve</Btn>
          <Btn icon={Pencil} onClick={() => { setErr(''); setDraft({ spec: l.spec, city: l.city, fee: String(l.consult), langs: l.langs }); setModal('edit') }} {...gate('verify')}>Edit info</Btn>
          <Btn icon={FilePlus} onClick={() => { setReason(''); setModal('docs') }} {...gate('verify', ['pending', 'rejected'])}>Request documents</Btn>
          <Btn variant="danger" icon={XCircle} onClick={() => { setReason(''); setModal('reject') }} {...gate('verify', ['pending', 'documents_requested'])}>Reject</Btn>
          {raw === 'suspended' ? <Btn icon={RotateCcw} onClick={() => act('Reinstated', 'Lawyer reinstated')} {...gate('suspend')}>Reinstate</Btn>
            : <Btn icon={Ban} onClick={() => { setReason(''); setModal('suspend') }} {...gate('suspend', ['approved'])}>Suspend</Btn>}
          <Btn variant="danger" icon={Trash2} onClick={() => setModal('delete')} {...gate('delete')}>Delete</Btn>
        </div>
      </div>
      <div className="grid g-8-4">
        <div style={{ display: 'grid', gap: 18 }}>
          <div className="card"><h3 style={{ marginBottom: 12 }}>Professional profile</h3>
            <dl className="kv"><dt>Headline</dt><dd>{l.spec}, {l.city}</dd><dt>About</dt><dd style={{ fontWeight: 500 }}>{l.bio || 'Not written yet'}</dd><dt>Languages</dt><dd>{l.langs || '—'}</dd><dt>Consultation fee</dt><dd>{l.fee}</dd><dt>Email</dt><dd>{l.email}</dd><dt>Mobile</dt><dd>{live.account?.phone || '—'}</dd></dl></div>
          <div className="card"><h3 style={{ marginBottom: 4 }}>Licence information</h3><div className="card-sub">Compare against the issuing bar council’s official record before approving.</div>
            <dl className="kv"><dt>Issuing council</dt><dd>{l.bar}</dd><dt>Enrolment no.</dt><dd className="num">{l.enrol}</dd></dl>
            <div className="callout warn" style={{ marginTop: 14 }}><AlertTriangle size={17} color="var(--warning)" /><span>Check the name and number against the bar council’s own records. This system does not check them for you.</span></div></div>
          <div className="card"><h3 style={{ marginBottom: 12 }}>Uploaded credentials</h3>
            {docs.length === 0 && <p className="muted" style={{ fontSize: 13 }}>No documents uploaded yet.</p>}{docs.map(([n, m, docId]) => <div className="list-row" key={n + (docId || '')}><span className="ico"><FileText size={16} /></span><div className="grow"><b>{n}</b><span className="s">{m}</span></div><Btn size="sm" onClick={() => openDoc(docId)}>Open</Btn></div>)}</div>
        </div>
        <div className="card" style={{ alignSelf: 'start' }}><h3 style={{ marginBottom: 14 }}>Verification timeline</h3>
          <div className="tl-list">{events.map(([a, d], i) => <div key={a + d} className={`tl-item done ${i === events.length - 1 ? 'now' : ''}`}><div className="pt"><CheckCircle2 size={10} /></div><b>{a}</b><span>{stamp(d)}</span></div>)}</div>
          <div className="callout gold" style={{ marginTop: 6 }}><Clock size={16} /><span>Decisions are recorded with your admin identity in the audit log.</span></div></div>
      </div>
      <Modal open={modal === 'edit'} onClose={() => setModal(null)} label="Edit lawyer information">
        <h3>Edit lawyer information</h3><p className="muted sub" style={{ marginBottom: 14 }}>Correct listing details. Credentials can only be changed by the lawyer through re-verification.</p>
        <div className="row"><Field label="Specialization"><input className="input" value={draft.spec} maxLength={80} onChange={e => setDraft({ ...draft, spec: e.target.value })} /></Field>
          <Field label="City"><select className="select" value={draft.city} onChange={e => setDraft({ ...draft, city: e.target.value })}>{[...new Set([l.city, ...CITIES])].map(c => <option key={c}>{c}</option>)}</select></Field></div>
        <div className="row"><Field label="Consultation fee (Rs)"><input className="input" inputMode="numeric" value={draft.fee} onChange={e => setDraft({ ...draft, fee: e.target.value })} /></Field><Field label="Languages" hint="Separate with commas"><input className="input" value={draft.langs} onChange={e => setDraft({ ...draft, langs: e.target.value })} /></Field></div>
        {err && <div className="callout danger" role="alert">{err}</div>}
        <div className="m-actions"><Btn onClick={() => setModal(null)}>Cancel</Btn><Btn variant="primary" disabled={draft.spec.trim().length < 2} onClick={saveInfo}>Save changes</Btn></div>
      </Modal>
      <Modal open={['reject', 'docs', 'suspend'].includes(modal)} onClose={() => setModal(null)}>
        <h3>{modal === 'reject' ? 'Reject application' : modal === 'suspend' ? 'Suspend this lawyer' : 'Request additional documents'}</h3>
        <p className="muted sub" style={{ marginBottom: 14 }}>{modal !== 'docs' ? 'A reason is required and will be sent to the lawyer.' : 'Tell the applicant exactly what is missing.'}</p>
        <Field label={modal !== 'docs' ? 'Reason' : 'Message'}><textarea className="textarea" value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Licence image is unreadable. Please upload a clearer scan." /></Field>
        <div className="m-actions"><Btn onClick={() => setModal(null)}>Cancel</Btn><Btn variant="primary" disabled={!reason.trim()} onClick={() => { act(...({ reject: ['Rejected', 'Application rejected'], suspend: ['Suspended', 'Lawyer suspended'], docs: ['Documents requested', 'Additional documents requested'] })[modal], reason); setModal(null) }}>{modal === 'reject' ? 'Reject' : modal === 'suspend' ? 'Suspend' : 'Send request'}</Btn></div>
      </Modal>
      <Confirm open={modal === 'delete'} onClose={() => setModal(null)} danger title="Delete this lawyer?" body="The account is closed and removed from the directory. Records are kept for the audit log. This cannot be undone." confirmLabel="Delete" onConfirm={async () => { try { await api.del(`/admin/lawyers/${l.id}`) } catch (e) { toast(e.message, 'error'); return } toast('Lawyer account closed'); nav('/admin/lawyers') }} />
    </>
  )
}
