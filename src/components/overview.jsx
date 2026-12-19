import { useEffect, useState } from 'react'
import { useApiMode } from './session'
import { api } from '../lib/api'

/* Real platform numbers for the admin pages (GET /api/admin/overview). Only used in API mode:
   an empty database gives zeros and empty lists, never sample figures. */
let cache = null
export function useOverview() {
  const apiMode = useApiMode()
  const [data, setData] = useState(cache)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!apiMode) return
    let live = true
    api.get('/admin/overview').then(d => { cache = d; live && setData(d) }).catch(e => live && setError(e.message))
    return () => { live = false }
  }, [apiMode])
  return { apiMode, data, error, loading: apiMode && !data && !error }
}

export const nothing = list => !list?.length || list.every(x => Object.entries(x).every(([k, v]) => k === 'name' || !v))
