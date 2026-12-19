import { useEffect, useState } from 'react'
import { LAWYERS } from '../data/mock'
import { useApiMode } from './session'
import { api } from '../lib/api'

/* Verified lawyers for Find a Lawyer, profiles and AI recommendations.
   API mode: lawyers collection (approved only, from the server). Demo mode: the sample list in mock.js.
   Both are returned in the same card shape the pages already use. */
const STATUS = { approved: 'Verified', pending: 'Pending Verification', documents_requested: 'Pending Verification', rejected: 'Rejected', suspended: 'Suspended' }
export function toCard(l) {
  if (!l) return null
  const fee = l.consultationFee?.amount ?? 0
  return {
    id: l.id, name: l.fullName || 'Lawyer', spec: l.specialization || (l.practiceAreas?.[0] === 'family' ? 'Family Law' : 'Property Disputes'),
    city: l.city, exp: l.experienceYears ?? 0, status: STATUS[l.verificationStatus] || 'Verified', bar: l.barCouncil, enrol: l.enrolmentNo,
    consult: fee, fee: l.feeRange?.min ? `PKR ${l.feeRange.min.toLocaleString('en-PK')}–${l.feeRange.max.toLocaleString('en-PK')}` : `PKR ${fee.toLocaleString('en-PK')}`,
    rating: Math.round((l.ratingAvg || 0) * 10) / 10, reviews: l.reviewCount || 0, langs: (l.languages || []).join(', '),
    bio: l.bio || 'Verified advocate on the platform.', reviewList: l.reviews,
  }
}

const cache = { list: null }
export function useLawyers() {
  const apiMode = useApiMode()
  const [state, setState] = useState(() => apiMode ? { list: cache.list || [], loading: !cache.list, error: null } : { list: LAWYERS, loading: false, error: null })
  useEffect(() => {
    if (!apiMode) return
    let live = true
    api.get('/lawyers?limit=100').then(r => { cache.list = r.items.map(toCard); live && setState({ list: cache.list, loading: false, error: null }) })
      .catch(e => live && setState(s => ({ ...s, loading: false, error: e.message })))
    return () => { live = false }
  }, [apiMode])
  return state
}

export function useLawyer(id) {
  const apiMode = useApiMode()
  const [state, setState] = useState(() => apiMode ? { lawyer: null, loading: true, error: null } : { lawyer: LAWYERS.find(x => x.id === id), loading: false, error: null })
  useEffect(() => {
    if (!apiMode) { setState({ lawyer: LAWYERS.find(x => x.id === id), loading: false, error: null }); return }
    let live = true
    setState({ lawyer: null, loading: true, error: null })
    api.get(`/lawyers/${id}`).then(l => live && setState({ lawyer: toCard(l), loading: false, error: null }))
      .catch(e => live && setState({ lawyer: null, loading: false, error: e.message }))
    return () => { live = false }
  }, [apiMode, id])
  return state
}
