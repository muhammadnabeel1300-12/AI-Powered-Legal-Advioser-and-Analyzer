import { afterEach, describe, it, expect, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Laws } from '../pages/user/Extra'
import { pending } from '../pages/shared/AiChat'

const law = (id, title, legalArea, appliesIn) => ({ id, title, legalArea, appliesIn, year: 2000, type: 'Act', sectionCount: 3, officialUrl: 'https://x.pk/a' })
const LIST = [law('1', 'Rent Act 2000', 'property', 'punjab'), law('2', 'Marriage Act 2000', 'family', 'pakistan'), law('3', 'Sindh Rent Act 2000', 'property', 'sindh')]
const serve = (search = () => ({ items: [] })) => vi.stubGlobal('fetch', vi.fn(async u => ({ ok: true, status: 200, json: async () => u.includes('/laws/search') ? search(u) : { items: LIST, pages: 1 } })))
const show = () => render(<MemoryRouter><Laws /></MemoryRouter>)
afterEach(cleanup)

describe('View Laws', () => {
  it('filters by area and place', async () => {
    serve(); show(); await screen.findByText('Rent Act 2000'); expect(screen.getByText('3 laws found')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Property' })); expect(screen.getByText('2 laws found')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Where the law applies'), { target: { value: 'sindh' } }); expect(screen.getByText('1 law found')).toBeTruthy()
  })
  it('searches inside the laws with the filter and shows the quote', async () => {
    serve(() => ({ items: [{ sourceId: '1', act: 'Rent Act 2000', sectionNo: '7', heading: 'Notice', quote: 'A tenant shall give notice.', page: 4 }] })); show(); await screen.findByText('Rent Act 2000')
    const go = screen.getByRole('button', { name: 'Search inside the laws' }); expect(go.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Search laws'), { target: { value: 'notice' } }); fireEvent.click(screen.getByRole('button', { name: 'Property' })); fireEvent.click(go)
    await screen.findByText('A tenant shall give notice.'); expect(fetch.mock.calls.at(-1)[0]).toContain('q=notice&area=property'); expect(screen.getByText('Section 7')).toBeTruthy()
  })
  it('says when nothing is found and when the server fails', async () => {
    serve(); show(); await screen.findByText('Rent Act 2000'); fireEvent.change(screen.getByLabelText('Search laws'), { target: { value: 'zzz' } }); fireEvent.click(screen.getByRole('button', { name: 'Search inside the laws' }))
    await screen.findByText(/No section matches/)
    cleanup(); vi.stubGlobal('fetch', async () => ({ ok: false, status: 500, json: async () => ({ detail: 'Server is down' }) })); show(); await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Server is down'))
  })
})

describe('AI Legal Chat', () => {
  const u = t => ({ m: { r: 'u', t } }), a = k => ({ m: { r: 'a', k } })
  it('knows which question waits for an answer', () => {
    expect(pending([])).toBe(null); expect(pending([u('Eviction'), a('l')])).toBe(null)
    expect(pending([u('Eviction')])).toEqual({ q: 'Eviction', place: null })
  })
  it('a place answers the question before it, anything else is a new question', () => {
    expect(pending([u('Eviction'), a('p'), u('Lahore')])).toEqual({ q: 'Eviction', place: 'punjab' })
    expect(pending([u('Eviction'), a('p'), u('How do I get khula?')])).toEqual({ q: 'How do I get khula?', place: null })
    expect(pending([u('Eviction'), a('l'), u('Lahore')])).toEqual({ q: 'Lahore', place: null })
  })
})
