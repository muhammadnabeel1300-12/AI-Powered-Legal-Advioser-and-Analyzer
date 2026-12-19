import { useState, useEffect } from 'react'
import { Link, useSearchParams, useLocation } from 'react-router-dom'
import { Bell, CheckCheck, FolderOpen, CalendarDays, FileCheck2, BookOpen, Search, ShieldCheck } from 'lucide-react'
import { PageHeader, Badge, Modal, Btn, Empty, useToast } from '../../components/ui'
import { KB } from '../../data/mock'
import { useApiMode } from '../../components/session'

export function Laws() {
  const [params] = useSearchParams()
  const [q, setQ] = useState(params.get('q') || '')
  const [area, setArea] = useState('All')
  const [open, setOpen] = useState(null)
  const apiMode = useApiMode()   // API mode: no sample library; verified Acts arrive with the RAG ingestion pipeline (planned)
  const list = (apiMode ? [] : KB).filter(k => k.status === 'Verified').filter(k => (area === 'All' || k.area === area) && k.title.toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <PageHeader eyebrow="Legal library" title="View Laws" desc="Verified Pakistani legal sources used by the AI assistant. Property and family law only." />
      <div className="card tight" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
        <div className="input-ic" style={{ flex: 1, minWidth: 220 }}><Search size={16} /><input className="input" placeholder="Search laws by title" value={q} onChange={e => setQ(e.target.value)} aria-label="Search laws" /></div>
        <div role="group" aria-label="Filter by area" style={{ display: 'flex', gap: 8 }}>{['All', 'Property', 'Family'].map(a => <button key={a} aria-pressed={area === a} className={`chip ${area === a ? 'on' : ''}`} onClick={() => setArea(a)}>{a}</button>)}</div>
        <span className="muted" style={{ fontSize: 13 }} aria-live="polite">{list.length} {list.length === 1 ? 'law' : 'laws'} found</span>
      </div>
      {list.length === 0 ? <div className="card">{apiMode ? <Empty kind="doc" title="The law library is being prepared" text="Verified Pakistani property and family laws will appear here after an administrator adds and verifies them." action={<Link to="/user/advisor" className="btn primary">Ask AI Assistant</Link>} />
        : <Empty kind="doc" title="No laws found" text="Try a different search or area." action={<Btn onClick={() => { setQ(''); setArea('All') }}>Clear filters</Btn>} />}</div> :
        <div className="grid g3">{list.map(k => (
          <button key={k.id} className="card hover" style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10 }} onClick={() => setOpen(k)}>
            <span className="si" style={{ width: 44, height: 44, borderRadius: 12, display: 'grid', placeItems: 'center', background: '#DCF2E9', color: '#0B7F57' }}><BookOpen size={20} /></span>
            <b style={{ fontWeight: 600 }}>{k.title}, {k.year}</b>
            <span className="muted" style={{ fontSize: 13 }}>{k.type} · {k.area} law · {k.sections} sections indexed</span>
            <Badge tone="success" icon={ShieldCheck}>Verified source</Badge>
          </button>))}</div>}
      <Modal open={!!open} onClose={() => setOpen(null)} label={open?.title}>
        {open && <>
          <h3>{open.title}, {open.year}</h3>
          <p className="muted" style={{ margin: '6px 0 14px' }}>{open.type} · {open.area} law · {open.sections} sections</p>
          <div className="callout gold" style={{ fontSize: 13 }}><ShieldCheck size={16} color="#0B7F57" /><span>Sample library entry. The full text will be loaded from the official source (pakistancode.gov.pk) after administrator verification.</span></div>
          <div className="m-actions"><Link to="/user/advisor" className="btn primary">Ask about this law</Link><Btn onClick={() => setOpen(null)}>Close</Btn></div>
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
