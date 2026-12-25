import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { FileText, Download, RefreshCw, Users, CalendarDays, Banknote, ScrollText, AlertTriangle, CircleHelp, Send, ShieldCheck, History, ListChecks, ExternalLink, ArrowLeft, Quote } from 'lucide-react'
import { PageHeader, Btn, Badge, Empty, PageSkeleton, useToast } from '../../components/ui'
import { useSession } from '../../components/session'
import { api, stamp } from '../../lib/api'
import { saveDocument } from '../../lib/files'
import { readScan } from '../../lib/ocr'
import { DOC_KINDS } from '../../data/constants'

const PICTURE = /^image\//
const page = p => p ? `Page ${p}` : null
const longDate = iso => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
const Cited = ({ x }) => <blockquote className="dq"><Quote size={13} aria-hidden="true" /><span>{x.quote}{x.page && <em> {page(x.page)}</em>}</span></blockquote>
const Block = ({ icon: Icon, title, n, children }) => <section className="card dv-block"><h2><Icon size={17} aria-hidden="true" />{title}{n != null && <small>{n}</small>}</h2>{children}</section>

/* One document of the signed-in person: what it is, its main points, questions about it and who opened it. */
export function DocumentView() {
  const { id } = useParams(); const { user } = useSession(); const toast = useToast()
  const home = user.role === 'lawyer' ? '/lawyer/documents' : '/user/documents'
  const [doc, setDoc] = useState(null); const [a, setA] = useState(null); const [work, setWork] = useState(''); const [err, setErr] = useState(''); const [gone, setGone] = useState(false)
  useEffect(() => {
    let on = true
    Promise.all([api.get(`/documents/${id}`), api.get(`/documents/${id}/analysis`)]).then(([d, r]) => { if (on) { setDoc(d); setA(r) } })
      .catch(e => { if (!on) return; if (e.status === 404) setGone(true); else setErr(e.message) })
    return () => { on = false }
  }, [id])

  const analyse = async kind => {
    setErr(''); setWork('Reading the document…')
    try {
      let r = await api.post(`/documents/${id}/analyse`, kind ? { kind } : {})
      if (r.status === 'no_text' && (PICTURE.test(doc.mimeType) || doc.mimeType === 'application/pdf')) {
        setWork('Reading the text in the picture. This can take a minute…')
        const blob = await api.blob(`/documents/${id}/download`)
        const s = await readScan(new File([blob], doc.fileName, { type: doc.mimeType }), n => setWork(`Reading the text in the picture… ${n}%`)).catch(() => null)
        if (s && s.confidence >= 55) r = await api.post(`/documents/${id}/analyse`, { scanText: s.text, ...(kind ? { kind } : {}) })
      }
      if (r.status === 'no_text') setErr('No clear English text was found. Handwriting, Urdu script, locked files and blurred photos cannot be read. Try a clearer copy.')
      else { setA(r); setDoc({ ...doc, category: r.category }); toast(kind ? 'Document type changed' : 'Analysis ready') }
    } catch (e) { setErr(e.message) }
    setWork('')
  }

  if (gone) return <div className="card"><Empty kind="doc" title="Document not found" text="It may have been deleted." action={<Link className="btn primary" to={home}>Back to documents</Link>} /></div>
  if (!doc || !a) return err ? <div className="callout danger" role="alert"><AlertTriangle size={16} /><span>{err}</span></div> : <PageSkeleton />
  const done = a.status === 'completed'
  return (
    <>
      <Link to={home} className="dv-back"><ArrowLeft size={15} />Documents</Link>
      <PageHeader title={doc.fileName} desc={done ? `Analysed ${stamp(a.analysedAt)}` : 'Not analysed yet'}>
        <Btn icon={Download} onClick={() => saveDocument(id, doc.fileName).catch(e => toast(e.message, 'error'))}>Download</Btn>
        <Btn variant={done ? 'ghost' : 'primary'} icon={done ? RefreshCw : ListChecks} disabled={!!work} onClick={() => analyse()}>{done ? 'Analyse again' : 'Analyse document'}</Btn>
      </PageHeader>
      <div aria-live="polite">{work && <div className="callout" style={{ marginBottom: 14 }}><FileText size={16} /><span>{work}</span></div>}</div>
      {err && <div className="callout danger" role="alert" style={{ marginBottom: 14 }}><AlertTriangle size={16} /><span>{err}</span></div>}
      {!done ? <div className="card"><Empty kind="doc" title="See the main points of this document" text="The type of document, names, dates, amounts, clauses, usual details that are missing, and points to check. The result is private and stored encrypted." /></div> : <>
        <div className="callout gold" style={{ marginBottom: 14 }}><AlertTriangle size={16} color="var(--gold)" /><span>Found automatically with fixed rules. It can miss things or get them wrong, and it is not legal advice. Read the document yourself and ask a lawyer before you sign or act.{a.source === 'scan' && ' The text was read from a picture, so some words may be misread.'}</span></div>
        <div className="grid g-8-4">
          <div className="grid" style={{ alignContent: 'start' }}>
            <Block icon={FileText} title="Summary">
              <p className="dv-sum">{a.summary}</p>
              <label className="dv-kind">Document type
                <select className="input" value={a.kind} disabled={!!work} onChange={e => analyse(e.target.value)}>{Object.entries(DOC_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            </Block>
            <Ask id={id} />
            {a.risks.length > 0 && <Block icon={AlertTriangle} title="Points to check" n={a.risks.length}>{a.risks.map(r => <div key={r.title} className="dv-item"><div><Badge tone={r.level === 'high' ? 'danger' : 'warning'}>{r.level === 'high' ? 'Important' : 'Check'}</Badge> <b>{r.title}</b></div><p>{r.why}</p><Cited x={r} /></div>)}</Block>}
            {a.missing.length > 0 && <Block icon={CircleHelp} title="Not found in the document" n={a.missing.length}><p className="muted" style={{ fontSize: 13 }}>A document of this type usually has these. They may be there in other words.</p><ul className="dv-list">{a.missing.map(m => <li key={m}>{m[0].toUpperCase() + m.slice(1)}</li>)}</ul></Block>}
            <Block icon={ScrollText} title="Clauses" n={a.clauses.length}>{a.clauses.length ? a.clauses.map((c, i) => <div key={i} className="dv-item"><b>{c.label}</b><Cited x={c} /></div>) : <p className="muted">No known clause was found.</p>}</Block>
            <Laws a={a} />
          </div>
          <div className="grid" style={{ alignContent: 'start' }}>
            <Block icon={Users} title="People" n={a.people.length}>{a.people.length ? a.people.map(p => <div key={p.name} className="dv-row"><b>{p.name}</b><span>{[p.role && p.role[0].toUpperCase() + p.role.slice(1), p.relation, page(p.page)].filter(Boolean).join(' · ')}</span></div>) : <p className="muted">No names were found.</p>}</Block>
            <Block icon={CalendarDays} title="Dates" n={a.dates.length}>{a.dates.length ? a.dates.map(d => <div key={d.date} className="dv-row"><b>{longDate(d.date)}</b><span>{d.quote}</span></div>) : <p className="muted">No dates were found.</p>}</Block>
            <Block icon={Banknote} title="Amounts" n={a.amounts.length}>{a.amounts.length ? a.amounts.map(d => <div key={d.amount} className="dv-row"><b>{d.amount}</b><span>{d.quote}</span></div>) : <p className="muted">No amounts were found.</p>}</Block>
            <Opened id={id} />
          </div>
        </div></>}
    </>
  )
}

function Ask({ id }) {
  const [q, setQ] = useState(''); const [list, setList] = useState([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const send = async e => {
    e.preventDefault(); const t = q.trim(); if (t.length < 2 || busy) return
    setBusy(true); setErr('')
    try { const r = await api.post(`/documents/${id}/ask`, { question: t }); setList(l => [{ q: t, ...r }, ...l]); setQ('') } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  return <Block icon={CircleHelp} title="Ask about this document">
    <form onSubmit={send} className="dv-ask"><input className="input" value={q} maxLength={500} onChange={e => setQ(e.target.value)} placeholder="For example: How much is the rent?" aria-label="Your question about this document" /><Btn variant="primary" icon={Send} type="submit" disabled={busy || q.trim().length < 2}>Ask</Btn></form>
    {err && <div role="alert" className="callout danger" style={{ marginBottom: 8 }}>{err}</div>}
    <div aria-live="polite">{list.map((x, i) => <div key={list.length - i} className="dv-item"><b>{x.q}</b>{x.passages.length ? <><p>{x.passages.length === 1 ? 'The document says:' : 'These parts of the document fit best:'}</p>{x.passages.map((p, n) => <Cited key={n} x={p} />)}</> : <p>I did not find an answer to this in the document.</p>}</div>)}</div>
  </Block>
}

function Laws({ a }) {
  return <Block icon={ShieldCheck} title="Laws">
    {a.lawsNamed.length > 0 && <><p className="muted" style={{ fontSize: 13 }}>Named in the document (not checked by us):</p><ul className="dv-list">{a.lawsNamed.map(l => <li key={l.text}>{l.text}{l.page && <span className="muted"> · {page(l.page)}</span>}</li>)}</ul></>}
    {a.laws.length > 0 ? <><p className="muted" style={{ fontSize: 13 }}>Sections on the same subject from the verified library, word for word:</p>
      {a.laws.map(s => <details key={s.sourceId + s.sectionNo} className="faq"><summary>{s.act}, section {s.sectionNo}{s.heading ? `: ${s.heading}` : ''}</summary><p>{s.quote}</p>{s.officialUrl && <a href={s.officialUrl} target="_blank" rel="noreferrer">Official text <ExternalLink size={12} /></a>}</details>)}</>
      : <p className="muted">{a.lawStatus === 'empty' ? 'No verified law is available yet, so no section is shown.' : 'No section of the verified laws clearly matches this document.'}</p>}
  </Block>
}

function Opened({ id }) {
  const [rows, setRows] = useState(null)
  useEffect(() => { let on = true; api.get(`/documents/${id}/history?limit=10`).then(r => on && setRows(r.items)).catch(() => on && setRows([])); return () => { on = false } }, [id])
  return <Block icon={History} title="Who opened it">{!rows ? <p className="muted">Loading…</p> : rows.length === 0 ? <p className="muted">Nothing recorded yet.</p> : rows.map((r, i) => <div key={i} className="dv-row"><b>{r.action}</b><span>{r.by} · {stamp(r.at)}</span></div>)}</Block>
}
