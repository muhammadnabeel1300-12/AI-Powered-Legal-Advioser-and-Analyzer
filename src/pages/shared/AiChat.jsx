import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, History, Plus, RotateCcw, ShieldCheck } from 'lucide-react'
import { Btn, Confirm, Drawer, Logo, useToast } from '../../components/ui'
import { api } from '../../lib/api'
import { Answer, HistList, NOTHING, Note, PLACES, ROMAN, SectionText, placeFrom, redraw, sameDay, toServer } from '../user/Advisor'

// AI Legal Chat of the citizen and the lawyer portal. It uses the same assistant (/ai/ask), the same saved
// conversations (ai_sessions, ai_messages) and the same answer cards as "Ask AI Assistant", without its modes.
const PRO = {
  greeting: 'Hello! Describe the matter or name the subject, for example “grounds for eviction” or “maintenance of a wife”. I will find the sections of Pakistani law on it.',
  outside: 'I only cover property and family law in Pakistan, so I cannot help with this question.',
  no_match: 'I could not find a section that clearly matches, and I do not guess. Please add the subject, the relief you want or the name of the Act.',
  empty: 'The law library is still being checked by an administrator, so I cannot quote any law yet. Please try again later.',
}
const LIMIT = 30
const stamp = at => { const d = new Date(at), t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); return sameDay(d, new Date()) ? t : `${d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}, ${t}` }
const row = s => ({ id: s.id, title: s.title, at: new Date(s.updatedAt).getTime(), asked: Math.ceil(s.messageCount / 2) })
const item = x => ({ id: x.id, at: x.createdAt, m: { ...redraw(x), mode: 'chat' } })      // suggested lawyers belong to Agent mode
const isUser = x => x?.m.r === 'u'

// What the last message asks. After "where is the property?" a place answers the question before it.
export function pending(items) {
  const last = items[items.length - 1]
  if (!isUser(last)) return null
  const place = items[items.length - 2]?.m.k === 'p' && last.m.t.length < 60 ? placeFrom(last.m.t) : null
  const first = place && items.slice(0, -2).reverse().find(isUser)
  return first ? { q: first.m.t, place } : { q: last.m.t, place: null }
}

export default function AiChat({ title, intro, examples, pro = false }) {
  const [params, setParams] = useSearchParams(); const sid = params.get('c')
  const [convs, setConvs] = useState([]); const [total, setTotal] = useState(0); const [listErr, setListErr] = useState('')
  const [items, setItems] = useState([]); const [place, setPlace] = useState(null)
  const [state, setState] = useState(sid ? 'loading' : 'idle')      // idle | loading | sending | asking | missing | error
  const [text, setText] = useState(''); const [work, setWork] = useState(''); const [problem, setProblem] = useState('')
  const [src, setSrc] = useState(null); const [hist, setHist] = useState(false); const [del, setDel] = useState(null)
  const open = useRef(null)            // the conversation whose messages are on the page
  const busy = state === 'sending' || state === 'asking'
  const box = useRef(null); const input = useRef(null); const toast = useToast(); const nav = useNavigate()

  const loadList = useCallback((page = 1) => api.get(`/ai/sessions?limit=${LIMIT}&page=${page}`).then(r => {
    setListErr(''); setTotal(r.total); setConvs(c => page === 1 ? r.items.map(row) : [...c, ...r.items.map(row).filter(x => !c.some(y => y.id === x.id))])
  }).catch(e => setListErr(e.message)), [])
  useEffect(() => { loadList() }, [loadList])

  const load = useCallback(id => {
    setState('loading'); setProblem('')
    return api.get(`/ai/sessions/${id}`).then(s => { if (open.current !== id) return; setItems(s.messages.map(item)); setPlace(s.uiState?.place || null); setState('idle') })
      .catch(e => { if (open.current !== id) return; setItems([]); setProblem(e.message); setState([404, 422].includes(e.status) ? 'missing' : 'error') })
  }, [])
  // the address holds the open conversation, so reload, Back and Forward work
  useEffect(() => {
    if (sid === open.current) return
    open.current = sid
    if (sid) load(sid)
    else { setItems([]); setPlace(null); setProblem(''); setState('idle') }
  }, [sid, load])

  useEffect(() => {      // a long answer opens at its question, not at its end
    const b = box.current; if (!b) return
    const mine = b.querySelectorAll('.msg-u'), last = items[items.length - 1]
    const top = last?.m.secs && mine.length ? b.scrollTop + mine[mine.length - 1].getBoundingClientRect().top - b.getBoundingClientRect().top - 12 : b.scrollHeight
    b.scrollTo({ top, behavior: 'smooth' })
  }, [items, state])

  const add = (id, x) => { if (open.current === id) setItems(l => [...l, x]) }
  const say = async (id, m) => {
    m = { r: 'a', mode: 'chat', ...m }
    try { add(id, item(await api.post(`/ai/sessions/${id}/messages`, toServer(m)))) }
    catch (e) { add(id, { id: 'x' + Date.now(), at: new Date().toISOString(), m }); toast(`This answer could not be saved: ${e.message}`, 'error') }
  }
  // finds the answer to the last question of a conversation and saves it there
  const answer = async (id, list, known) => {
    const { q, place: chosen } = pending(list); const where = chosen || known
    setProblem(''); setState('asking'); setWork('Searching the verified laws…')
    try {
      const res = await api.post('/ai/ask', { question: q.slice(0, 2000), place: where || null })
      const here = res.place || where || null
      let phase = 'idle', area
      if (res.status === 'found' && !here && res.area !== 'general') {
        phase = 'place'; await say(id, { k: 'p', t: pro ? 'Which province is the matter in? Some laws are different in each province.' : 'Where is the property, or where do you live? Some laws are different in each province.' })
      } else if (res.status === 'found') {
        let words
        if (res.canExplain) {
          if (open.current === id) setWork('Writing it in simple words…')
          words = await api.post('/ai/explain', { question: q.slice(0, 2000), sections: res.sections.map(x => ({ sourceId: x.sourceId, sectionNo: x.sectionNo })), language: ROMAN.test(q) ? 'ur' : 'en' }).then(x => x.sentences, () => [])
        }
        area = res.area === 'general' ? undefined : res.area
        await say(id, { k: 'l', ...(words?.length ? { words } : {}), secs: res.sections, steps: res.steps, area: res.area, place: here, urgent: res.urgent })
      } else await say(id, { k: 'n', t: (pro ? PRO : NOTHING)[res.status], urgent: res.urgent })
      if (open.current === id) setPlace(here)
      // the same small state "Ask AI Assistant" keeps, so a conversation can be continued on either page
      api.patch(`/ai/sessions/${id}`, { ...(area ? { legalArea: area } : {}), uiState: { area: area || null, first: q, place: here, phase } }).catch(() => {}).then(() => loadList())
    } catch (e) { if (open.current === id) setProblem(`I could not search the laws just now. ${e.message}`) }
    if (open.current === id) setState('idle')
  }
  const send = async raw => {
    const q = raw.trim(); if (!q || state !== 'idle') return
    setState('sending'); setWork('Sending…'); setProblem('')
    let id = open.current, x
    try {
      if (!id) {
        id = (await api.post('/ai/sessions', { mode: 'chat' })).id
        if (open.current !== null) return setState('idle')      // another conversation was opened meanwhile
        open.current = id; setParams({ c: id }, { replace: true })
      }
      x = item(await api.post(`/ai/sessions/${id}/messages`, toServer({ r: 'u', t: q })))
    } catch (e) { setState('idle'); setText(q); toast(`Your message was not sent. ${e.message}`, 'error'); return }
    add(id, x); setText(''); loadList()
    await answer(id, [...items, x], place)
    input.current?.focus()
  }
  const wait = () => busy && (toast('Please wait for the current answer to finish', 'info'), true)
  const newChat = () => { if (wait()) return; setHist(false); setText(''); setParams({}); input.current?.focus() }
  const openConv = c => { if (c.id !== sid && wait()) return; setHist(false); if (c.id !== sid) { setText(''); setParams({ c: c.id }) } }
  const rename = (id, t) => { setConvs(l => l.map(c => c.id === id ? { ...c, title: t } : c)); api.patch(`/ai/sessions/${id}`, { title: t }).catch(e => { toast(e.message, 'error'); loadList() }) }
  const remove = async c => {
    if (c.id === sid && wait()) return
    try { await api.del(`/ai/sessions/${c.id}`) } catch (e) { return toast(e.message, 'error') }
    toast('Conversation deleted', 'info'); if (c.id === open.current) setParams({}); loadList()
  }

  const last = items[items.length - 1], asksPlace = last?.m.k === 'p' && state === 'idle', unanswered = state === 'idle' && isUser(last)
  const side = <>
    <Btn variant="primary" className="block" icon={Plus} onClick={newChat} style={{ marginBottom: 14 }}>New Chat</Btn>
    {listErr ? <div className="callout danger" role="alert" style={{ fontSize: 13 }}><span>{listErr} <button className="link-btn" onClick={() => loadList()}>Try again</button></span></div>
      : <HistList convs={convs} activeId={sid} onOpen={openConv} onRename={rename} onDelete={setDel} />}
    {convs.length < total && <Btn size="sm" className="block" onClick={() => loadList(Math.floor(convs.length / LIMIT) + 1)}>Show older conversations</Btn>}
  </>
  return (
    <div className="chat-shell ai-chat">
      <aside className="chat-hist" aria-label="Chat history"><h2 className="ai-chat-h">Chat history</h2>{side}</aside>
      <section className="chat-main">
        <header className="mode-bar ai-chat-bar">
          <button className="btn ghost sm hist-btn" onClick={() => setHist(true)} aria-label="Open chat history"><History size={15} /><span>History</span></button>
          <h1>{(sid && convs.find(c => c.id === sid)?.title) || title}</h1>
          <Btn size="sm" icon={Plus} onClick={newChat} className="ai-chat-new" aria-label="New Chat"><span>New Chat</span></Btn>
        </header>
        <div className="chat-scroll" ref={box} role="log" aria-live="polite" aria-label="Conversation with the AI assistant">
          {state === 'loading' ? <p className="muted" role="status">Opening the conversation…</p>
            : state === 'missing' || state === 'error' ? <div className="ai-chat-empty"><h2>{state === 'missing' ? 'This conversation is not in your account' : 'The conversation could not be opened'}</h2><p className="muted">{state === 'missing' ? 'It may have been deleted. Your own conversations are in the chat history.' : problem}</p>{state === 'error' ? <Btn icon={RotateCcw} onClick={() => load(sid)}>Try again</Btn> : <Btn variant="primary" icon={Plus} onClick={newChat}>New Chat</Btn>}</div>
              : items.length === 0 && !busy ? <div className="ai-chat-empty"><Logo size={52} /><h2>{intro}</h2><p className="muted">Answers quote official Acts word for word. Your conversations are saved and only you can open them.</p>
                <div className="ai-chips">{examples.map(x => <button key={x} className="ai-chip" onClick={() => send(x)}>{x}</button>)}</div></div>
                : items.map((x, i) => isUser(x) ? <div key={x.id} className="ai-chat-mine"><div className="msg-u">{x.m.t}{x.m.file && <small> ({x.m.file})</small>}</div><time dateTime={x.at}>{stamp(x.at)}</time></div>
                  : <div key={x.id} className="ai-chat-reply">
                    {x.m.secs ? <Answer m={x.m} pro={pro} onSrc={setSrc} nav={nav} toast={toast} onVote={helpful => api.post(`/ai/messages/${x.id}/feedback`, { helpful }).catch(e => toast(e.message, 'error'))} />
                      : <Note m={x.m}>{asksPlace && i === items.length - 1 && <div className="ai-chat-places">{PLACES.map(([k, l]) => <button key={k} className="chip" onClick={() => send(l)}>{l}</button>)}</div>}</Note>}
                    <time dateTime={x.at}>{stamp(x.at)}</time></div>)}
          {busy && <div className="msg-a" role="status"><div className="who"><Logo size={22} />AI Legal Assistant</div><div className="ans-block ans-sum" style={{ display: 'inline-block' }}><span className="typing" aria-hidden="true"><i /><i /><i /></span><span className="muted" style={{ fontSize: 12, marginLeft: 8 }}>{work}</span></div></div>}
          {unanswered && <div className="callout gold" role="alert"><span style={{ flex: 1 }}>{problem || 'This question has no answer yet.'}</span><Btn size="sm" icon={RotateCcw} onClick={() => answer(sid, items, place)}>Try again</Btn></div>}
        </div>
        <div className="composer">
          <div className="comp-box">
            <textarea ref={input} rows={1} maxLength={2000} value={text} disabled={state === 'missing' || state === 'error'} placeholder={asksPlace ? 'Type the province or city…' : pro ? 'Describe the matter…' : 'Describe your problem…'} aria-label="Message"
              onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text) } }} />
            <button type="button" className="send-round" onClick={() => send(text)} disabled={!text.trim() || state !== 'idle'} aria-label="Send"><ArrowRight size={20} /></button>
          </div>
          <div className="lock" style={{ marginTop: 8 }}><ShieldCheck size={13} />Legal information only. {pro ? 'Check the official text before you rely on it.' : 'It does not replace advice from a qualified lawyer.'}</div>
        </div>
      </section>
      <Drawer open={!!src} onClose={() => setSrc(null)} title="Section of the law">{src && <SectionText key={src.sourceId + src.sectionNo} x={src} />}</Drawer>
      <Drawer open={hist} onClose={() => setHist(false)} title="Chat history">{side}</Drawer>
      <Confirm open={!!del} onClose={() => setDel(null)} danger title="Delete this conversation?" body={`“${del?.title}” and its answers will be removed from your account. This cannot be undone.`} confirmLabel="Delete" onConfirm={() => remove(del)} />
    </div>
  )
}
