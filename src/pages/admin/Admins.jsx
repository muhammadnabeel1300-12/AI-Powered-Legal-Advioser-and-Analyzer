import { useState } from 'react'
import { Plus, Pencil, Trash2, Info } from 'lucide-react'
import { PageHeader, Btn, Avatar, RowAction, Confirm, Modal, Field, useToast } from '../../components/ui'
import { useAdmin, MODULES, ACTION_LABEL } from '../../components/admins'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const BLANK = { name: '', email: '', role: 'Permissioned Admin', perms: { cases: ['view'], reports: ['view'] } }
const access = a => {
  if (a.role === 'Super Admin') return 'Full access'
  const n = Object.values(a.perms).filter(x => x.length).length
  return `${n} of ${MODULES.length} sections`
}

// Super Admin only (the route is guarded in Shell): add admins, set what each one can do, activate or remove them
export default function AdminManagement() {
  const { admins, me, save, remove, audit, nextId, live } = useAdmin()
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const [form, setForm] = useState(null)        // admin being added or edited
  const [err, setErr] = useState({})
  const [confirm, setConfirm] = useState(null)  // { a, act: 'deactivate' | 'delete' }
  const activeSupers = admins.filter(a => a.role === 'Super Admin' && a.status === 'Active').length
  // the platform must always keep at least one active Super Admin, and nobody can lock themselves out
  const protectedReason = a => a.id === me.id ? 'You cannot change your own account here' : (a.role === 'Super Admin' && a.status === 'Active' && activeSupers === 1 ? 'The platform needs at least one active Super Admin' : '')

  const open = a => { setErr({}); setForm(a ? { ...a, perms: { ...a.perms } } : { ...BLANK, perms: { ...BLANK.perms } }) }
  const toggle = (mod, act) => setForm(f => {
    let list = f.perms[mod] || []
    if (list.includes(act)) list = act === 'view' ? [] : list.filter(x => x !== act)   // no view = no access to the section at all
    else list = act === 'view' ? [...list, 'view'] : [...new Set([...list, act, 'view'])]   // any action needs view
    if (mod === 'settings') list = list.filter(x => x !== 'view')
    return { ...f, perms: { ...f.perms, [mod]: list } }
  })
  const submit = async e => {
    e.preventDefault()
    const er = {}
    if (live && !form.id) { const pw = form.password || ''; if (pw.length < 8 || !/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw) || !/[^A-Za-z0-9]/.test(pw)) er.password = 'Use 8+ characters with upper and lower case letters, a number and a symbol.' }
    if (form.name.trim().length < 3) er.name = 'Enter the full name (at least 3 letters).'
    if (!EMAIL.test(form.email.trim())) er.email = 'Enter an email in the format name@example.com.'
    else if (admins.some(a => a.id !== form.id && a.email.toLowerCase() === form.email.trim().toLowerCase())) er.email = 'An admin with this email already exists.'
    if (form.role === 'Permissioned Admin' && !Object.values(form.perms).some(x => x.length)) er.perms = 'Tick at least one permission, or choose Super Admin.'
    setErr(er)
    if (Object.keys(er).length) return
    const isNew = !form.id
    const a = { ...form, name: form.name.trim(), email: form.email.trim(), perms: form.role === 'Super Admin' ? {} : form.perms,
      id: form.id || nextId(), status: form.status || 'Active', added: form.added || new Date().toISOString().slice(0, 10) }
    const was = admins.find(x => x.id === a.id)
    if (live) {   // saved on the server, which also writes the audit entry
      setBusy(true)
      try { await save(a) } catch (ex) { setBusy(false); setErr(ex.fields?.email ? { email: ex.fields.email } : ex.fields?.password ? { password: ex.fields.password } : { perms: ex.message }); return }
      setBusy(false); toast(isNew ? `${a.name} added. Share the temporary password with them privately.` : `Changes for ${a.name} saved`); setForm(null); return
    }
    save(a); audit(isNew ? 'Added admin' : was && was.status !== a.status ? (a.status === 'Active' ? 'Activated admin' : 'Deactivated admin') : 'Changed admin permissions', `${a.id} · ${a.name} (${a.role})`)
    toast(isNew ? `${a.name} added. They can sign in with the demo password Admin@123.` : `Changes for ${a.name} saved`)
    setForm(null)
  }
  const setStatus = async (a, status) => { try { await save({ ...a, status }) } catch (ex) { toast(ex.message, 'error'); return } audit(status === 'Active' ? 'Activated admin' : 'Deactivated admin', `${a.id} · ${a.name}`); toast(`${a.name} ${status === 'Active' ? 'activated' : 'deactivated'}`) }

  return (
    <>
      <PageHeader title="Admin Management" desc="Add or manage admins.">
        <Btn variant="primary" icon={Plus} onClick={() => open(null)}>Add Admin</Btn>
      </PageHeader>

      <div className="tbl-wrap ref-table">
        <div className="tbl-scroll"><table>
          <thead><tr><th>Name</th><th>Role</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>{admins.map(a => { const lock = protectedReason(a); return (
            <tr key={a.id}>
              <td><div className="cell-user"><Avatar name={a.name} size={36} /><div><b>{a.name}{a.id === me.id && <span className="muted" style={{ fontWeight: 500 }}> (you)</span>}</b><div className="muted" style={{ fontSize: 12 }}>{a.email} · {access(a)}</div></div></div></td>
              <td className={a.role === 'Super Admin' ? 'strong' : ''}>{a.role}</td>
              <td>{a.role === 'Super Admin' && a.status === 'Active' ? <span className="pill-st super">Super</span> : <span className={`pill-st ${a.status === 'Active' ? 'on' : 'off'}`}>{a.status}</span>}</td>
              <td><div className="row-actions" style={{ justifyContent: 'flex-end' }}>
                <RowAction icon={Pencil} tone="ok" label={`Edit ${a.name}`} onClick={() => open(a)} disabled={a.id === me.id} reason="You cannot change your own permissions" />
                <RowAction icon={Trash2} label={`Remove ${a.name}`} tone="danger" onClick={() => setConfirm({ a, act: 'delete' })} disabled={!!lock} reason={lock} />
              </div></td>
            </tr>) })}</tbody>
        </table></div>
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} label={form?.id ? 'Edit admin' : 'Add admin'} wide>
        {form && <form onSubmit={submit} noValidate>
          <h3>{form.id ? `Edit ${form.name}` : 'Add a new admin'}</h3>
          <p className="muted sub" style={{ marginBottom: 14 }}>{form.id ? 'Change the role or what this admin can do. The change applies the next time they open a page.' : 'Enter their details, then choose what they can do.'}</p>
          <div className="row">
            <Field label="Full name" error={err.name} required><input className="input" name="name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} autoComplete="off" /></Field>
            <Field label="Email address" error={err.email} required><input className="input" name="email" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="name@example.com" autoComplete="off" /></Field>
          </div>
          <div className="field"><span className="lbl-like">Role</span>
            <div className="role-pick" role="radiogroup" aria-label="Role">
              {['Permissioned Admin', 'Super Admin'].map(r => { const off = live && r === 'Super Admin' && form.role !== r; return <button key={r} type="button" role="radio" aria-checked={form.role === r} className={form.role === r ? 'on' : ''} disabled={off} title={off ? 'A Super Admin can only be created on the server, not from the web' : undefined} onClick={() => setForm({ ...form, role: r })}>{r}</button> })}
            </div>
          </div>
          {live && !form.id && <Field label="Temporary password" error={err.password} required hint="They sign in with this and should change it. Share it privately, never by group chat."><input className="input" name="password" type="password" value={form.password || ''} onChange={e => setForm({ ...form, password: e.target.value })} autoComplete="new-password" /></Field>}
          {form.id && <div className="field"><span className="lbl-like">Status</span>
            <div className="role-pick" role="radiogroup" aria-label="Status">
              {['Active', 'Inactive'].map(st => { const lock = st === 'Inactive' && protectedReason(form); return <button key={st} type="button" role="radio" aria-checked={(form.status || 'Active') === st} className={(form.status || 'Active') === st ? 'on' : ''} disabled={!!lock} title={lock || undefined} onClick={() => setForm({ ...form, status: st })}>{st}</button> })}
            </div></div>}
          {form.role === 'Super Admin'
            ? <div className="callout info"><Info size={16} /><span>A Super Admin can do everything, including managing other admins. Give this role only to people who run the platform.</span></div>
            : <fieldset className="perm-grid">
                <legend>What can this admin do? <span className="muted">Ticking an action also ticks View.</span></legend>
                {MODULES.map(m => (
                  <div className="perm-row" key={m.key}>
                    <b>{m.label}</b>
                    <div className="perm-acts">{m.actions.map(act => (
                      <label key={act} className="chk"><input type="checkbox" checked={(form.perms[m.key] || []).includes(act)} onChange={() => toggle(m.key, act)} />{ACTION_LABEL[act]}</label>))}</div>
                  </div>))}
                {err.perms && <span className="err" role="alert">{err.perms}</span>}
              </fieldset>}
          <div className="m-actions"><Btn type="button" onClick={() => setForm(null)}>Cancel</Btn><Btn variant="primary" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : form.id ? 'Save changes' : 'Add admin'}</Btn></div>
        </form>}
      </Modal>

      <Confirm open={!!confirm} onClose={() => setConfirm(null)} danger
        title={confirm?.act === 'delete' ? `Remove ${confirm?.a.name}?` : `Deactivate ${confirm?.a.name}?`}
        body={confirm?.act === 'delete' ? 'They will lose access straight away and the account is removed from this list. Their past actions stay in the Audit Log.' : 'They will not be able to sign in until you activate the account again.'}
        confirmLabel={confirm?.act === 'delete' ? 'Remove admin' : 'Deactivate'}
        onConfirm={async () => { const a = confirm.a; if (confirm.act === 'delete') { try { await remove(a.id) } catch (ex) { toast(ex.message, 'error'); return } audit('Removed admin', `${a.id} · ${a.name}`); toast(live ? `${a.name} can no longer sign in (account turned off and kept for the audit log)` : `${a.name} removed`, 'error') } else setStatus(a, 'Inactive') }} />
    </>
  )
}
