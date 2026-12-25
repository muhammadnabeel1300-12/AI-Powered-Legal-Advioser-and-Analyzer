import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { api } from '../lib/api'
import { lawLines } from '../lib/law'

// The sections of one law, with a search inside it (View Laws and the admin's check before verifying)
export function LawText({ path }) {
  const [d, setD] = useState(null); const [err, setErr] = useState(''); const [q, setQ] = useState('')
  useEffect(() => { let on = true; api.get(path).then(r => on && setD(r)).catch(e => on && setErr(e.message)); return () => { on = false } }, [path])
  if (err) return <div className="callout danger" role="alert">{err}</div>
  if (!d) return <p className="muted" role="status">Loading the text…</p>
  const k = q.trim().toLowerCase()
  const list = d.sections.filter(s => !k || s.sectionNo.toLowerCase() === k || `${s.heading} ${s.text}`.toLowerCase().includes(k))
  return <>
    <div className="input-ic" style={{ marginBottom: 10 }}><Search size={16} /><input className="input" placeholder="Search in this law, or type a section number" value={q} onChange={e => setQ(e.target.value)} aria-label="Search in this law" /></div>
    <p className="muted" style={{ fontSize: 12.5, marginBottom: 8 }} aria-live="polite">{list.length} of {d.sections.length} sections</p>
    <div className="law-list" tabIndex={0} role="region" aria-label="Sections">{list.map(s => <details key={s.sectionNo} className="faq" open={list.length <= 2 || undefined}><summary>{s.sectionNo}. {s.heading}{s.page ? <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}> · page {s.page}</span> : null}</summary>
      <div className="law-text">{lawLines(s.text).map((l, i) => <p key={i} style={{ marginLeft: l.in * 18 }}>{l.t}</p>)}</div></details>)}</div>
  </>
}
