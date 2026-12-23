import { useEffect, useState } from 'react'
import { api } from '../lib/api'

/* Verified lawyers for Find a Lawyer, profiles and AI recommendations.
   From the lawyers collection (approved only, from the server), in the card shape the pages use. */
const STATUS = { approved: 'Verified', pending: 'Pending Verification', documents_requested: 'Pending Verification', rejected: 'Rejected', suspended: 'Suspended' }
export function toCard(l) {
  if (!l) return null
  const fee = l.consultationFee?.amount ?? 0
  return {
    id: l.id, name: l.fullName || 'Lawyer', spec: l.specialization || (l.practiceAreas?.[0] === 'family' ? 'Family Law' : 'Property Disputes'),
    city: l.city, exp: l.experienceYears ?? 0, status: STATUS[l.verificationStatus] || 'Verified', bar: l.barCouncil, enrol: l.enrolmentNo,
    consult: fee, fee: l.feeRange?.min ? `PKR ${l.feeRange.min.toLocaleString('en-PK')}–${l.feeRange.max.toLocaleString('en-PK')}` : `PKR ${fee.toLocaleString('en-PK')}`,
    rating: Math.round((l.ratingAvg || 0) * 10) / 10, reviews: l.reviewCount || 0, langs: (l.languages || []).join(', '),
    bio: l.bio || '', reviewList: l.reviews, areas: l.practiceAreas || [], office: l.officeAddress, availability: l.availability,
    accepting: l.acceptingRequests !== false, verifiedAt: l.verifiedAt, feeRange: !!l.feeRange?.min,
  }
}

const cache = { list: null }
export function useLawyers() {
  const [state, setState] = useState(() => ({ list: cache.list || [], loading: !cache.list, error: null }))
  useEffect(() => {
    let live = true
    api.all('/lawyers').then(r => { cache.list = r.items.map(toCard); live && setState({ list: cache.list, loading: false, error: null }) })
      .catch(e => live && setState(s => ({ ...s, loading: false, error: e.message })))
    return () => { live = false }
  }, [])
  return state
}

export function useLawyer(id) {
  const [state, setState] = useState({ lawyer: null, loading: true, error: null })
  useEffect(() => {
    let live = true
    setState({ lawyer: null, loading: true, error: null })
    api.get(`/lawyers/${id}`).then(l => live && setState({ lawyer: toCard(l), loading: false, error: null }))
      .catch(e => live && setState({ lawyer: null, loading: false, error: e.message }))
    return () => { live = false }
  }, [id])
  return state
}
