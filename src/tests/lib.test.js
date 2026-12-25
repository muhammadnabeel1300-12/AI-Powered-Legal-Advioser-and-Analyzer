import { describe, it, expect, vi, beforeEach } from 'vitest'
import { checkFile, pwError, nameError, EMAIL, PK_MOBILE, MAX_MB } from '../lib/validate'
import { lawLines, lawName, secWord } from '../lib/law'
import { firstName, sizeLabel, statusLabel, request, setAccessToken, clearAccessToken, setOnSignedOut, api } from '../lib/api'

const file = (name, size = 10) => ({ name, size })
const answer = (status, body) => ({ ok: status < 400, status, json: async () => body })

describe('forms', () => {
  it.each([['', 'Enter a password.'], ['Ab1@', '8 characters'], ['abcdefg1@', 'upper and lower'], ['Abcdefgh@', 'number'], ['Abcdefg1', 'symbol'], ['A1@' + 'a'.repeat(130), 'at most']])('password %s is refused', (p, why) => expect(pwError(p)).toContain(why))
  it('a good password has no error', () => expect(pwError('Good@pass1')).toBe(''))
  it.each(['ali@example.com', 'a.b+c@mail.edu.pk'])('%s is an email', x => expect(EMAIL.test(x)).toBe(true))
  it.each(['ali', 'ali@', 'ali@x', 'a b@x.com'])('%s is not an email', x => expect(EMAIL.test(x)).toBe(false))
  it.each([['03001234567', true], ['+923001234567', true], ['0300-1234567', true], ['1234', false], ['04001234567', false]])('mobile %s: %s', (n, good) => expect(PK_MOBILE.test(n)).toBe(good))
  it('names need three letters', () => { expect(nameError(' A ')).not.toBe(''); expect(nameError('Ali')).toBe('') })
})

describe('files', () => {
  it.each(['a.pdf', 'a.DOCX', 'a.doc', 'a.txt', 'a.jpeg', 'a.png'])('%s is accepted', n => expect(checkFile(file(n))).toBeNull())
  it.each(['a.exe', 'a.pdf.js', 'a', 'a.svg', 'a.html'])('%s is refused', n => expect(checkFile(file(n))).toContain('not supported'))
  it('licence papers must be a PDF or picture', () => { expect(checkFile(file('a.docx'), true)).toContain('not supported'); expect(checkFile(file('a.pdf'), true)).toBeNull() })
  it('the size limit is exact', () => { expect(checkFile(file('a.pdf', MAX_MB * 1048576))).toBeNull(); expect(checkFile(file('a.pdf', MAX_MB * 1048576 + 1))).toContain('larger') })
})

describe('law text', () => {
  const t = '(1) A tenant shall pay rent. (2) If he fails, (a) the landlord may apply; and (b) the Tribunal shall decide. Provided that notice is given.'
  it('only splits the text, no word is lost or changed', () => expect(lawLines(t).map(x => x.t).join(' ')).toBe(t))
  it('clauses are moved in', () => expect(lawLines(t).filter(x => x.in).length).toBe(2))
  it('year is not written twice', () => { expect(lawName({ title: 'Contract Act 1872', year: 1872 })).toBe('Contract Act 1872'); expect(lawName({ title: 'Contract Act', year: 1872 })).toBe('Contract Act, 1872') })
  it('the Constitution has Articles', () => { expect(secWord('Constitution of the Islamic Republic of Pakistan 1973')).toBe('Article'); expect(secWord('Contract Act 1872')).toBe('Section'); expect(secWord()).toBe('Section') })
})

describe('small helpers', () => {
  it('greets by the right name', () => { expect(firstName('Muhammad Ali')).toBe('Ali'); expect(firstName('Adv. Sara Khan')).toBe('Sara'); expect(firstName('Muhammad')).toBe('Muhammad'); expect(firstName('')).toBe('') })
  it('labels', () => { expect(sizeLabel(2 * 1048576)).toBe('2.0 MB'); expect(sizeLabel(1)).toBe('1 KB'); expect(statusLabel('awaiting_review')).toBe('Awaiting Review') })
})

describe('talking to the server', () => {
  beforeEach(async () => { await new Promise(r => setTimeout(r, 5)); clearAccessToken(); setOnSignedOut(() => {}) })      // the last renewal is forgotten a moment later
  it('sends the token and reads the answer', async () => {
    setAccessToken('abc'); const f = vi.stubGlobal('fetch', vi.fn(async () => answer(200, { a: 1 }))) && fetch
    expect(await api.get('/x')).toEqual({ a: 1 }); expect(f.mock.calls[0][1].headers.Authorization).toBe('Bearer abc')
  })
  it('shows the reason the server gives', async () => { vi.stubGlobal('fetch', async () => answer(422, { detail: 'Too short', fields: { name: 'Too short' } })); await expect(request('/x')).rejects.toMatchObject({ status: 422, message: 'Too short', fields: { name: 'Too short' } }) })
  it('explains a missing connection', async () => { vi.stubGlobal('fetch', async () => { throw new TypeError('x') }); await expect(request('/x')).rejects.toMatchObject({ status: 0 }) })
  it('renews an expired login once and repeats the request', async () => {
    let n = 0; vi.stubGlobal('fetch', async u => u.endsWith('/auth/refresh') ? answer(200, { accessToken: 'new' }) : ++n === 1 ? answer(401, {}) : answer(200, { ok: true }))
    expect(await request('/x')).toEqual({ ok: true }); expect(n).toBe(2)
  })
  it('signs out when the login cannot be renewed', async () => { const out = vi.fn(); setOnSignedOut(out); vi.stubGlobal('fetch', async () => answer(401, { detail: 'Log in again' })); await expect(request('/x')).rejects.toMatchObject({ status: 401 }); expect(out).toHaveBeenCalled() })
  it('collects all pages without repeats', async () => { vi.stubGlobal('fetch', async u => answer(200, { pages: 2, items: u.includes('page=1') ? [{ id: 1 }, { id: 2 }] : [{ id: 2 }, { id: 3 }] })); expect((await api.all('/x')).items.map(i => i.id)).toEqual([1, 2, 3]) })
})
