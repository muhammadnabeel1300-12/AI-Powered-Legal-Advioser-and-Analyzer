import { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Upload, FileText, Download, Trash2, ScanSearch, Lock, Info, AlertTriangle } from 'lucide-react'
import { PageHeader, Btn, Badge, Confirm, SearchBox, RowAction, useToast, Empty, PageSkeleton } from '../../components/ui'
import { api, sizeLabel } from '../../lib/api'
import { saveDocument } from '../../lib/files'
import { DOC_KINDS } from '../../data/constants'
import { ACCEPT, checkFile, MAX_MB } from '../../lib/validate'

/* My Documents: the citizen's own files. Private to the citizen; a lawyer sees a file only if the citizen shares it in the private chat. */
const WHERE = { chat: 'Shared in a private chat', ai_analysis: 'Checked in AI chat', verification: 'Verification document', case: 'Attached to a case' }
const fromApi = d => ({ id: d.id, name: d.fileName, size: d.sizeBytes, kind: d.category, at: d.createdAt, date: new Date(d.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
  where: d.sharedWith?.length ? 'Shared in a private chat' : WHERE[d.purpose] || 'Uploaded' })

export function MyDocuments() {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [kind, setKind] = useState('')
  const [err, setErr] = useState('')
  const [del, setDel] = useState(null)
  const input = useRef(); const toast = useToast()
  useEffect(() => {
    api.all('/documents').then(r => setList(r.items.map(fromApi))).catch(e => setErr(e.message)).finally(() => setLoading(false))
  }, [])
  const add = async files => {
    setErr('')
    const ok = []
    for (const f of files) {
      const er = checkFile(f); if (er) { setErr(er); continue }
      setBusy(true)
      try { ok.push(fromApi(await api.upload('/documents', f, { purpose: 'personal' }))) } catch (e) { setErr(`${f.name}: ${e.message}`) }
      setBusy(false)
    }
    if (ok.length) { setList(l => [...ok, ...l]); toast(`${ok.length} file${ok.length > 1 ? 's' : ''} uploaded`) }
    if (input.current) input.current.value = ''
  }
  const remove = async d => {
    try { await api.del(`/documents/${d.id}`) } catch (e) { toast(e.message, 'error'); return }
    setList(l => l.filter(x => x.id !== d.id)); toast('Document deleted'); setDel(null)
  }
  const download = async d => { try { await saveDocument(d.id, d.name) } catch (e) { toast(e.message, 'error') } }
  const has = [...new Set(list.map(d => d.kind).filter(Boolean))]
  const shown = list.filter(d => (!kind || d.kind === kind) && d.name.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <>
      <PageHeader title="My Documents" desc="Manage your files">
        <Btn variant="primary" icon={Upload} onClick={() => input.current?.click()}>Upload document</Btn>
        <input ref={input} type="file" multiple accept={ACCEPT} className="sr-only" aria-label="Choose documents to upload" onChange={e => add([...e.target.files])} />
      </PageHeader>
      <div className="callout" style={{ marginBottom: 16, fontSize: 13 }}><Lock size={16} /><span>Only you can see these files. A lawyer sees a file only when you share it in the private chat of an accepted request.</span></div>
      {err && <div className="callout danger" role="alert" style={{ marginBottom: 16 }}><AlertTriangle size={16} /><span>{err}</span></div>}
      <div className="card">
        <div className="card-head"><h3>{list.length} file{list.length === 1 ? '' : 's'}</h3><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{has.length > 0 && <select className="input" style={{ width: 'auto' }} value={kind} onChange={e => setKind(e.target.value)} aria-label="Document type"><option value="">All types</option>{has.map(k => <option key={k} value={k}>{DOC_KINDS[k]}</option>)}</select>}<SearchBox value={q} onChange={setQ} placeholder="Search files" width={240} /></div></div>
        <label className="drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); add([...e.dataTransfer.files]) }}>
          <Upload size={22} aria-hidden="true" /><span><b>Drag files here</b> or <span className="link-like">choose files</span></span><small>PDF, Word, TXT, JPG or PNG, up to {MAX_MB} MB each</small>
          <input type="file" multiple accept={ACCEPT} className="sr-only" onChange={e => add([...e.target.files])} />
        </label>
        {busy && <p className="muted" role="status" style={{ fontSize: 13 }}>Uploading…</p>}
        {loading ? <PageSkeleton /> : shown.length === 0 ? <Empty kind="folder" title={q || kind ? 'No file matches your search' : 'No documents yet'} text={q || kind ? 'Try another name or type.' : 'Upload a document to keep it in one place.'} /> :
          shown.map(d => (
            <div key={d.id} className="doc-row">
              <span className="ico"><FileText size={18} /></span>
              <div className="grow"><Link to={d.id}><b>{d.name}</b></Link><span>{d.kind ? `${DOC_KINDS[d.kind]} · ` : ''}{sizeLabel(d.size)} · {d.date}</span></div>
              <Badge tone={d.where.startsWith('Shared') ? 'success' : ''}>{d.where}</Badge>
              <div className="row-acts">
                <Link to={d.id} className="ra" aria-label={`Analyse ${d.name}`} title="Main points and questions"><ScanSearch size={16} /></Link>
                <RowAction icon={Download} label={`Download ${d.name}`} onClick={() => download(d)} />
                <RowAction icon={Trash2} tone="danger" label={`Delete ${d.name}`} onClick={() => setDel(d)} />
              </div>
            </div>))}
      </div>
      <p className="muted" style={{ fontSize: 12.5, marginTop: 12, display: 'flex', gap: 6, alignItems: 'center' }}><Info size={14} />Open a file to see its main points, ask questions about it, and see who opened it.</p>
      <Confirm open={!!del} onClose={() => setDel(null)} danger title="Delete this document?" confirmLabel="Delete"
        body={del && `${del.name} will be removed from My Documents. A lawyer you shared it with can no longer open it.`}
        onConfirm={() => remove(del)} />
    </>
  )
}
