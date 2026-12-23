import { useEffect, useState } from 'react'
import { api } from '../lib/api'

/* Real platform numbers for the admin pages (GET /api/admin/overview). An empty database gives zeros and empty lists. */
export function useOverview() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    api.get('/admin/overview').then(d => live && setData(d)).catch(e => live && setError(e.message))
    return () => { live = false }
  }, [])
  return { data, error, loading: !data && !error }
}
