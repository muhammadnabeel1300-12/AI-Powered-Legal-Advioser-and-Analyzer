import { useState, useEffect } from 'react'
import { Link, useSearchParams, useLocation } from 'react-router-dom'
import { BookOpen, Search, ShieldCheck, ExternalLink } from 'lucide-react'
import { PageHeader, Badge, Modal, Btn, Empty, PageSkeleton } from '../../components/ui'
import { api } from '../../lib/api'
import { lawName } from '../../lib/law'
import { LawText } from '../../components/LawText'

export function Laws() {
  const [params] = useSearchParams()
  const [q, setQ] = useState(params.get('q') || '')
  const [area, setArea] = useState('All')
  const [open, setOpen] = useState(null)
  const [all, setAll] = useState(null); const [err, setErr] = useState('')
  useEffect(() => { api.all('/laws').then(r => setAll(r.items.map(k => ({ ...k, area: k.legalArea === 'family' ? 'Family' : 'Property' })))).catch(e => { setErr(e.message); setAll([]) }) }, [])
  const list = (all || []).filter(k => (area === 'All' || k.area === area) && k.title.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <>
      <PageHeader eyebrow="Legal library" title="View Laws" desc="Pakistani legal sources checked by an administrator. Property and family law only." />
      {err && <div className="callout danger" role="alert" style={{ marginBottom: 16 }}>{err}</div>}
      <div className="card tight" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
        <div className="input-ic" style={{ flex: 1, minWidth: 220 }}><Search size={16} /><input className="input" placeholder="Search laws by title" value={q} onChange={e => setQ(e.target.value)} aria-label="Search laws" /></div>
        <div role="group" aria-label="Filter by area" style={{ display: 'flex', gap: 8 }}>{['All', 'Property', 'Family'].map(a => <button key={a} aria-pressed={area === a} className={`chip ${area === a ? 'on' : ''}`} onClick={() => setArea(a)}>{a}</button>)}</div>
        <span className="muted" style={{ fontSize: 13 }} aria-live="polite">{list.length} {list.length === 1 ? 'law' : 'laws'} found</span>
      </div>
      {!all ? <PageSkeleton /> : list.length === 0 ? <div className="card">{all.length === 0 ? <Empty kind="doc" title="The law library is being prepared" text="Verified Pakistani property and family laws will appear here after an administrator adds and verifies them." action={<Link to="/user/advisor" className="btn primary">Ask AI Assistant</Link>} />
        : <Empty kind="doc" title="No laws found" text="Try a different search or area." action={<Btn onClick={() => { setQ(''); setArea('All') }}>Clear filters</Btn>} />}</div> :
        <div className="grid g3">{list.map(k => (
          <button key={k.id} className="card hover" style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10 }} onClick={() => setOpen(k)}>
            <span className="si" style={{ width: 44, height: 44, borderRadius: 12, display: 'grid', placeItems: 'center', background: '#DCF2E9', color: '#0B7F57' }}><BookOpen size={20} /></span>
            <b style={{ fontWeight: 600 }}>{lawName(k)}</b>
            <span className="muted" style={{ fontSize: 13 }}>{k.type} · {k.area} law{k.sectionCount ? ` · ${k.sectionCount} sections` : ''}</span>
            <Badge tone="success" icon={ShieldCheck}>Verified source</Badge>
          </button>))}</div>}
      <Modal open={!!open} onClose={() => setOpen(null)} label={open?.title} wide>
        {open && <>
          <h3>{lawName(open)}</h3>
          <p className="muted" style={{ margin: '6px 0 14px' }}>{open.type} · {open.area} law</p>
          {open.sectionCount > 0 ? <LawText path={`/laws/${open.id}/sections`} /> : <div className="callout gold" style={{ fontSize: 13 }}><ShieldCheck size={16} color="#0B7F57" /><span>Read the full text on the official website. The link was checked by an administrator.</span></div>}
          <div className="m-actions"><a href={open.officialUrl} target="_blank" rel="noopener noreferrer" className="btn primary"><ExternalLink size={16} />Open official text</a><Btn onClick={() => setOpen(null)}>Close</Btn></div>
        </>}
      </Modal>
    </>
  )
}

// helps users recover: a clear message and ways back instead of a blank screen
export function NotFound() {
  const portal = useLocation().pathname.split('/')[1] || 'user'
  useEffect(() => { document.title = 'Page not found · AI Legal Advisor and Analyzer' }, [])
  return (
    <div className="card" style={{ maxWidth: 620, margin: '40px auto', textAlign: 'center', padding: 40 }}>
      <Empty kind="doc" title="We could not find that page" text="The link may be old or mistyped. Use the menu on the left, or go back to your dashboard." action={<div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}><Link to={`/${portal}/dashboard`} className="btn primary">Go to dashboard</Link>{portal === 'user' && <Link to="/user/advisor" className="btn">Ask AI Assistant</Link>}</div>} />
    </div>
  )
}
