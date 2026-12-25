import { useState, useEffect } from 'react'
import { Link, useSearchParams, useLocation } from 'react-router-dom'
import { BookOpen, Search, ShieldCheck, ExternalLink } from 'lucide-react'
import { PageHeader, Badge, Modal, Btn, Empty, PageSkeleton } from '../../components/ui'
import { api } from '../../lib/api'
import { lawName, AREA_NAME, secWord } from '../../lib/law'
import { LawText } from '../../components/LawText'

export function Laws() {
  const [params] = useSearchParams()
  const [q, setQ] = useState(params.get('q') || '')
  const [area, setArea] = useState('All')
  const [open, setOpen] = useState(null)
  const [place, setPlace] = useState(''); const [found, setFound] = useState(null); const [busy, setBusy] = useState(false)
  const inText = async e => {   // the server looks in the text of every verified law, by words and by meaning
    e?.preventDefault(); if (q.trim().length < 2) return
    setBusy(true); setErr('')
    const p = new URLSearchParams({ q: q.trim().slice(0, 300), ...(area !== 'All' ? { area: area.toLowerCase() } : {}), ...(place ? { place } : {}) })
    try { setFound((await api.get(`/laws/search?${p}`)).items) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const [all, setAll] = useState(null); const [err, setErr] = useState('')
  useEffect(() => { api.all('/laws').then(r => setAll(r.items.map(k => ({ ...k, area: AREA_NAME[k.legalArea] })))).catch(e => { setErr(e.message); setAll([]) }) }, [])
  const list = (all || []).filter(k => (area === 'All' || k.area === area) && (!place || [place, 'pakistan', 'punjab_version'].includes(k.appliesIn || 'pakistan')) && k.title.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <>
      <PageHeader eyebrow="Legal library" title="View Laws" desc="Pakistani legal sources checked by an administrator." />
      {err && <div className="callout danger" role="alert" style={{ marginBottom: 16 }}>{err}</div>}
      <form className="card tight" onSubmit={inText} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
        <div className="input-ic" style={{ flex: 1, minWidth: 220 }}><Search size={16} /><input className="input" placeholder="Title of a law, or words from its text" value={q} onChange={e => { setQ(e.target.value); setFound(null) }} aria-label="Search laws" /></div>
        <div role="group" aria-label="Filter by area" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{['All', 'Property', 'Family', 'General'].map(a => <button type="button" key={a} aria-pressed={area === a} className={`chip ${area === a ? 'on' : ''}`} onClick={() => { setArea(a); setFound(null) }}>{a}</button>)}</div>
        <select className="select" style={{ width: 'auto' }} aria-label="Where the law applies" value={place} onChange={e => { setPlace(e.target.value); setFound(null) }}><option value="">All of Pakistan</option><option value="punjab">Punjab</option><option value="islamabad">Islamabad</option><option value="sindh">Sindh</option><option value="kp">Khyber Pakhtunkhwa</option><option value="balochistan">Balochistan</option></select>
        <Btn type="submit" icon={Search} disabled={busy || q.trim().length < 2} aria-busy={busy}>{busy ? 'Searching…' : 'Search inside the laws'}</Btn>
        <span className="muted" style={{ fontSize: 13 }} aria-live="polite">{found ? `${found.length} sections found` : `${list.length} ${list.length === 1 ? 'law' : 'laws'} found`}</span>
      </form>
      {found && <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', marginBottom: 10 }}><h2 style={{ fontSize: 17 }}>In the text of the laws</h2><Btn size="sm" onClick={() => setFound(null)}>Close results</Btn></div>
        {found.length === 0 ? <p className="muted">No section matches. Try other words or another filter.</p> : <div className="res-list">{found.map(x => <div key={x.sourceId + x.sectionNo} className="res-card">
          <div className="res-top"><span className="sec-no">{secWord(x.act)} {x.sectionNo}</span><b>{x.heading || x.act}</b></div>
          <div className="muted" style={{ fontSize: 12.5, margin: '2px 0 8px' }}>{x.act}{x.page ? ` · page ${x.page}` : ''}</div>
          <blockquote className="law-quote">{x.quote}</blockquote>
          <Btn size="sm" icon={BookOpen} onClick={() => setOpen(all.find(k => k.id === x.sourceId) || null)} aria-label={`Open ${x.act}`}>Open the law</Btn></div>)}</div>}
      </div>}
      {!all ? <PageSkeleton /> : list.length === 0 ? <div className="card">{all.length === 0 ? <Empty kind="doc" title="The law library is being prepared" text="Verified Pakistani property and family laws will appear here after an administrator adds and verifies them." action={<Link to="/user/advisor" className="btn primary">Ask AI Assistant</Link>} />
        : <Empty kind="doc" title="No laws found" text="No title matches. Press “Search inside the laws” to look in the text, or clear the filters." action={<Btn onClick={() => { setQ(''); setArea('All'); setPlace('') }}>Clear filters</Btn>} />}</div> :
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
          <p className="muted" style={{ margin: '6px 0 14px' }}>{open.type} · {open.area} law{open.textDate ? ` · text of ${open.textDate}` : ''}</p>
          {open.note && <div className="callout gold" style={{ fontSize: 13, marginBottom: 12 }}><ShieldCheck size={16} color="#0B7F57" /><span>{open.note}</span></div>}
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
