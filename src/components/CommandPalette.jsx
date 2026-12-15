import { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, CornerDownLeft, Upload, HelpCircle, BookOpen, MessageSquarePlus, Keyboard } from 'lucide-react'
import { NAV } from '../data/nav'
import { useAdmin } from './admins'

// Global search / quick-jump (Ctrl+K or "/"): recognition rather than recall
export default function CommandPalette({ open, onClose, openHelp, portal = 'user' }) {
  const [q, setQ] = useState(''); const [i, setI] = useState(0)
  const nav = useNavigate(); const input = useRef(); const box = useRef(); const { can } = useAdmin()
  const items = useMemo(() => {
    const pages = NAV[portal].flatMap(g => g.items.filter(it => !it.mod || can(it.mod)).map(it => ({ k: 'Page', label: it.label, icon: it.icon, run: () => nav(`/${portal}/${it.to}`) })))
    const actions = portal !== 'user' ? [{ k: 'Help', label: 'Help & keyboard shortcuts', icon: Keyboard, run: openHelp }] : [
      { k: 'Action', label: 'Start a new AI conversation', kw: 'ask question chat khula divorce custody inheritance tenancy eviction rent', icon: MessageSquarePlus, run: () => nav('/user/advisor') },
      { k: 'Action', label: 'Check a document with the AI assistant', kw: 'upload attach document agreement sections', icon: Upload, run: () => nav('/user/advisor') },
      { k: 'Action', label: 'Find a lawyer and send a request', kw: 'lawyer advocate consultation request', icon: HelpCircle, run: () => nav('/user/lawyers') },
      { k: 'Page', label: 'View Laws', icon: BookOpen, run: () => nav('/user/laws') },
      { k: 'Help', label: 'Help & keyboard shortcuts', icon: Keyboard, run: openHelp },
    ]
    const laws = [['Muslim Family Laws Ordinance, 1961', 'nikah talaq maintenance polygamy family'], ['West Pakistan Family Courts Act, 1964', 'khula custody dower maintenance family court'], ['Dissolution of Muslim Marriages Act, 1939', 'khula divorce dissolution marriage'], ['Transfer of Property Act, 1882', 'property sale lease mortgage gift tenancy rent']]
      .map(([l, kw]) => ({ k: 'Law', label: l, kw, icon: BookOpen, run: () => nav(`/user/laws?q=${encodeURIComponent(l.split(',')[0])}`) }))
    const all = [...pages, ...actions, ...(portal === 'user' ? laws : [])]
    return q ? all.filter(x => (x.label + ' ' + (x.kw || '')).toLowerCase().includes(q.toLowerCase().trim())) : [...pages, ...actions]
  }, [q, portal])
  useEffect(() => { if (open) { setQ(''); setI(0); setTimeout(() => input.current?.focus(), 30) } }, [open])
  useEffect(() => { setI(0) }, [q, portal])
  useEffect(() => { box.current?.querySelector('.cmdk-item.on')?.scrollIntoView({ block: 'nearest' }) }, [i])
  const key = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(items.length - 1, x + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)) }
    if (e.key === 'Enter' && items[i]) { items[i].run(); onClose() }
    if (e.key === 'Escape') onClose()
  }
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="overlay" style={{ alignItems: 'start', paddingTop: '14vh' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={e => e.target === e.currentTarget && onClose()}>
          <motion.div role="dialog" aria-modal="true" aria-label="Search" className="cmdk" initial={{ opacity: 0, y: -12, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: .97 }} transition={{ duration: .16 }}>
            <div className="cmdk-in"><Search size={18} aria-hidden="true" /><input ref={input} value={q} onChange={e => setQ(e.target.value)} onKeyDown={key} placeholder="Search pages, laws or actions…" aria-label="Search pages, laws or actions" role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={items[i] ? `cmdk-${i}` : undefined} /><span className="kbd">esc</span></div>
            <div className="cmdk-list" id="cmdk-list" role="listbox" ref={box}>
              {items.length === 0 && <div className="muted" style={{ padding: 22, textAlign: 'center' }}>No results for “{q}”. Try “khula”, “cases” or “upload”.</div>}
              {items.map((it, n) => (
                <button key={it.label + it.k} id={`cmdk-${n}`} role="option" aria-selected={n === i} className={`cmdk-item ${n === i ? 'on' : ''}`} onMouseEnter={() => setI(n)} onClick={() => { it.run(); onClose() }}>
                  <it.icon size={16} aria-hidden="true" /><span style={{ flex: 1, textAlign: 'left' }}>{it.label}</span><span className="muted" style={{ fontSize: 11.5 }}>{it.k}</span>{n === i && <CornerDownLeft size={14} aria-hidden="true" />}
                </button>))}
            </div>
            <div className="cmdk-foot"><span><span className="kbd">↑↓</span> move</span><span><span className="kbd">↵</span> open</span><span><span className="kbd">esc</span> close</span></div>
          </motion.div>
        </motion.div>)}
    </AnimatePresence>
  )
}
