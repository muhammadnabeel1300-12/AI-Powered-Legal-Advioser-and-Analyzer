import { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Upload, FileText, Download, Trash2, Bot, Lock, Info, AlertTriangle } from 'lucide-react'
import { PageHeader, Btn, Badge, Confirm, SearchBox, RowAction, useToast, Empty, PageSkeleton } from '../../components/ui'
import { useApiMode } from '../../components/session'
import { api } from '../../lib/api'

/* My Documents: the citizen's own files. Private to the citizen; a lawyer sees a file only if the citizen shares it in the private chat. */
const KEY = 'ala-my-docs'
const SEED = [
  { id: 'MD-1', name: 'Rent_Agreement_2024.pdf', size: 1258291, date: '02 Nov 2026', where: 'Checked in AI chat' },
  { id: 'MD-2', name: 'Eviction_Notice_Photo.jpg', size: 2936012, date: '04 Nov 2026', where: 'Shared in chat with Adv. Daniyal Qureshi' },
  { id: 'MD-3', name: 'Nikah_Nama_Scan.pdf', size: 3565158, date: '28 Oct 2026', where: 'Uploaded' },
  { id: 'MD-4', name: 'Rent_Receipts_Q3.pdf', size: 838860, date: '20 Oct 2026', where: 'Uploaded' },
]
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || SEED } catch { return SEED } }
const save = l => { try { localStorage.setItem(KEY, JSON.stringify(l)) } catch { /* storage unavailable */ } }
const MAX_MB = 5
const sizeOf = b => b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`
const today = () => new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

const WHERE = { chat: 'Shared in a private chat', ai_analysis: 'Checked in AI chat', verification: 'Verification document', case: 'Attached to a case' }
const fromApi = d => ({ id: d.id, name: d.fileName, size: d.sizeBytes, date: new Date(d.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
  where: d.sharedWith?.length ? 'Shared in a private chat' : WHERE[d.purpose] || 'Uploaded' })

export function MyDocuments() {
  const apiMode = useApiMode()
  const [list, setList] = useState(() => apiMode ? [] : load())
  const [loading, setLoading] = useState(apiMode)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  const [del, setDel] = useState(null)
  const input = useRef(); const toast = useToast()
  useEffect(() => {
    if (!apiMode) return
    api.get('/documents?limit=100').then(r => setList(r.items.map(fromApi))).catch(e => setErr(e.message)).finally(() => setLoading(false))
  }, [apiMode])
  const set = l => { setList(l); if (!apiMode) save(l) }
  const add = async files => {
    setErr('')
    const ok = []
    for (const f of files) {
      if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) { setErr(`${f.name}: use a PDF, JPG or PNG file.`); continue }
      if (f.size > MAX_MB * 1048576) { setErr(`${f.name} is larger than ${MAX_MB} MB. Choose a smaller file.`); continue }
      if (apiMode) {
        setBusy(true)
        try { ok.push(fromApi(await api.upload('/documents', f, { purpose: 'personal' }))) } catch (e) { setErr(`${f.name}: ${e.message}`) }
        setBusy(false)
      } else ok.push({ id: 'MD-' + Date.now() + ok.length, name: f.name, size: f.size, date: today(), where: 'Uploaded' })
    }
    if (ok.length) { setList(l => { const n = [...ok, ...l]; if (!apiMode) save(n); return n }); toast(`${ok.length} file${ok.length > 1 ? 's' : ''} uploaded`) }
    if (input.current) input.current.value = ''
  }
  const remove = async d => {
    if (apiMode) { try { await api.del(`/documents/${d.id}`) } catch (e) { toast(e.message, 'error'); return } }
    set(list.filter(x => x.id !== d.id)); toast('Document deleted'); setDel(null)
  }
  const download = async d => {
    if (apiMode) {
      try { const blob = await api.blob(`/documents/${d.id}/download`); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = d.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
      catch (e) { toast(e.message, 'error') }
      return
    }
    const blob = new Blob([`${d.name}\n\nSample file from the prototype. Real files will be kept in secure storage when the back end is built.`], { type: 'text/plain' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = d.name.replace(/\.\w+$/, '') + '.txt'; a.click(); URL.revokeObjectURL(a.href) }
  const shown = list.filter(d => d.name.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <>
      <PageHeader title="My Documents" desc="Manage your files">
        <Btn variant="primary" icon={Upload} onClick={() => input.current?.click()}>Upload document</Btn>
        <input ref={input} type="file" multiple accept=".pdf,.jpg,.jpeg,.png" className="sr-only" aria-label="Choose documents to upload" onChange={e => add([...e.target.files])} />
      </PageHeader>
      <div className="callout" style={{ marginBottom: 16, fontSize: 13 }}><Lock size={16} /><span>Only you can see these files. A lawyer sees a file only when you share it in the private chat of an accepted request.</span></div>
      {err && <div className="callout danger" role="alert" style={{ marginBottom: 16 }}><AlertTriangle size={16} /><span>{err}</span></div>}
      <div className="card">
        <div className="card-head"><h3>{list.length} file{list.length === 1 ? '' : 's'}</h3><SearchBox value={q} onChange={setQ} placeholder="Search files" width={240} /></div>
        <label className="drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); add([...e.dataTransfer.files]) }}>
          <Upload size={22} aria-hidden="true" /><span><b>Drag files here</b> or <span className="link-like">choose files</span></span><small>PDF, JPG or PNG, up to {MAX_MB} MB each</small>
          <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png" className="sr-only" onChange={e => add([...e.target.files])} />
        </label>
        {busy && <p className="muted" role="status" style={{ fontSize: 13 }}>Uploading…</p>}
        {loading ? <PageSkeleton /> : shown.length === 0 ? <Empty kind="folder" title={q ? 'No file matches your search' : 'No documents yet'} text={q ? 'Try another name.' : 'Upload a document to keep it in one place.'} /> :
          shown.map(d => (
            <div key={d.id} className="doc-row">
              <span className="ico"><FileText size={18} /></span>
              <div className="grow"><b>{d.name}</b><span>{sizeOf(d.size)} · {d.date}</span></div>
              <Badge tone={d.where.startsWith('Shared') ? 'success' : ''}>{d.where}</Badge>
              <div className="row-acts">
                <Link to="/user/advisor" className="ra" aria-label={`Check ${d.name} in AI chat`} title="Check in AI chat"><Bot size={16} /></Link>
                <RowAction icon={Download} label={`Download ${d.name}`} onClick={() => download(d)} />
                <RowAction icon={Trash2} tone="danger" label={`Delete ${d.name}`} onClick={() => setDel(d)} />
              </div>
            </div>))}
      </div>
      <p className="muted" style={{ fontSize: 12.5, marginTop: 12, display: 'flex', gap: 6, alignItems: 'center' }}><Info size={14} />To see which law sections apply to a document, attach it in AI Chat.</p>
      <Confirm open={!!del} onClose={() => setDel(null)} danger title="Delete this document?" confirmLabel="Delete"
        body={del && `${del.name} will be removed from My Documents. Copies already shared in a lawyer chat stay in that chat.`}
        onConfirm={() => remove(del)} />
    </>
  )
}
