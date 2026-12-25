import { useEffect, useState } from 'react'
import { Upload, FileSearch, Save } from 'lucide-react'
import { Btn, Field, Badge, useToast } from '../../components/ui'
import { api } from '../../lib/api'

const day = iso => new Date(iso).toISOString().slice(0, 10)
const few = l => l.slice(0, 12).join(', ') + (l.length > 12 ? ` and ${l.length - 12} more` : '')

// Adds or replaces the text of a law: choose the official file, look at the sections found, then save.
export function UploadText({ law, onSaved, onClose }) {
  const [file, setFile] = useState(null); const [d, setD] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState('')
  const [date, setDate] = useState(''); const [reason, setReason] = useState('')
  const toast = useToast()
  const pick = e => { const f = e.target.files[0]; setD(null); setErr(f && f.size > 4 * 1024 * 1024 ? 'The file is larger than 4 MB.' : ''); setFile(f && f.size <= 4 * 1024 * 1024 ? f : null) }
  const go = async save => {
    setBusy(save ? 'save' : 'read'); setErr('')
    try {
      const r = await api.upload(`/admin/kb/sources/${law.id}/text`, file, { save, textDate: date || null, reason: reason.trim() || null })
      if (save) { toast(`Version ${r.version} of ${law.title} is saved. Read it, then mark it verified.`); onSaved() } else setD(r)
    } catch (e) { setErr(e.message) } finally { setBusy('') }
  }
  return <>
    <h3>Text of {law.title}</h3>
    <p className="muted sub" style={{ marginBottom: 14 }}>Use the official file (PDF, Word, TXT or JSON, up to 4 MB). Nothing is stored until you save.</p>
    <Field label="Official file" required><input className="input" type="file" accept=".pdf,.docx,.doc,.txt,.json" onChange={pick} /></Field>
    <div className="row"><Field label="Date printed on the text" hint="Leave empty if there is none"><input className="input" type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
      <Field label="Reason for the change"><input className="input" value={reason} maxLength={300} onChange={e => setReason(e.target.value)} placeholder="e.g. Amendment Act 2026" /></Field></div>
    {err && <div className="callout danger" role="alert" style={{ marginBottom: 12 }}>{err}</div>}
    {d && <div role="status">
      <p style={{ marginBottom: 8 }}><b>{d.sectionCount} sections found.</b> {law.sectionCount > 0 && <>Compared with the present text: {d.changes.added.length} new, {d.changes.changed.length} changed, {d.changes.removed.length} no longer there.</>}</p>
      {law.sectionCount > 0 && d.changes.removed.length > 0 && <p className="muted" style={{ fontSize: 13, marginBottom: 8 }}>No longer there: {few(d.changes.removed)}</p>}
      {d.notes.map(n => <div key={n} className="callout gold" style={{ fontSize: 13, marginBottom: 8 }}>{n}</div>)}
      <div className="law-list" tabIndex={0} role="region" aria-label="Sections found" style={{ maxHeight: '32vh', marginBottom: 12 }}>{d.sections.map(s => <p key={s.sectionNo} style={{ margin: '8px 0', fontSize: 13.5 }}><b>{s.sectionNo}. {s.heading || 'No heading'}</b><br /><span className="muted">{s.start}{s.length > 160 ? '…' : ''}</span></p>)}</div>
      <p className="muted" style={{ fontSize: 13 }}>After saving, citizens do not see this law until it is marked verified again.</p>
    </div>}
    <div className="m-actions"><Btn onClick={onClose}>Cancel</Btn>
      {d ? <Btn variant="primary" icon={Save} disabled={!!busy} aria-busy={!!busy} onClick={() => go(true)}>{busy ? 'Saving…' : 'Save this text'}</Btn>
        : <Btn variant="primary" icon={FileSearch} disabled={!file || !!busy} aria-busy={!!busy} onClick={() => go(false)}>{busy ? 'Reading…' : 'Read the file'}</Btn>}</div>
  </>
}

// Where the text comes from, the laws that amended it, and the texts it had before
export function LawHistory({ law }) {
  const [v, setV] = useState(null); const [err, setErr] = useState(''); const [open, setOpen] = useState(null)
  useEffect(() => { api.get(`/admin/kb/sources/${law.id}/versions`).then(setV).catch(e => setErr(e.message)) }, [law.id])
  const show = no => { setErr(''); api.get(`/admin/kb/sources/${law.id}/versions/${no}`).then(setOpen).catch(e => setErr(e.message)) }
  return <details className="faq" style={{ marginBottom: 10 }}><summary>Source, amendments and versions</summary>
    <div style={{ padding: '4px 0 12px', fontSize: 13.5 }}>
      {law.note && <p style={{ marginBottom: 8 }}>{law.note}</p>}
      <p style={{ marginBottom: 8 }}><b>Date of the text:</b> {law.textDate || 'not recorded'} · <b>Version here:</b> {v?.current || 1}</p>
      {law.amendments?.length > 0 && <><b>Amending laws named in the footnotes ({law.amendments.length}, not a complete list)</b>
        <ul style={{ margin: '6px 0 10px 18px', maxHeight: 150, overflowY: 'auto' }} tabIndex={0}>{[...law.amendments].reverse().map((a, i) => <li key={i}>{a.law}, {a.year}</li>)}</ul></>}
      {err && <div className="callout danger" role="alert">{err}</div>}
      {v?.items.length > 0 && <><b>Earlier texts</b>{v.items.map(x => <p key={x.version} style={{ margin: '6px 0' }}>Version {x.version}, {x.sectionCount} sections, replaced on {day(x.replacedAt)}{x.reason ? `: ${x.reason}` : ''} {x.wasVerified && <Badge tone="info">Was verified</Badge>} <Btn size="sm" onClick={() => show(x.version)} aria-label={`Show version ${x.version}`}>Show</Btn></p>)}</>}
      {open && <div style={{ marginTop: 8 }}><p><b>Version {open.version}.</b> Changed after it: {few(open.changes.changed) || 'none'}. Added: {few(open.changes.added) || 'none'}. Removed: {few(open.changes.removed) || 'none'}.</p>
        <div className="law-list" tabIndex={0} role="region" aria-label={`Text of version ${open.version}`} style={{ maxHeight: '30vh' }}>{open.sections.map(s => <details key={s.sectionNo} className="faq"><summary>{s.sectionNo}. {s.heading}</summary><div className="law-text"><p>{s.text}</p></div></details>)}</div></div>}
    </div></details>
}
export const UploadIcon = Upload
