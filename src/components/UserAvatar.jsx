import { useEffect, useState } from 'react'

/* Avatar for the signed-in citizen. Shows the photo chosen on the Profile page (saved on this device),
   otherwise a generic illustrated drawing (not a photo of a real person). */
const EVT = 'ala-photo'
const keyOf = userId => `ala-photo-${userId}`          // per account: another person on this computer never sees it
export const readPhoto = userId => { try { return localStorage.getItem(keyOf(userId)) } catch { return null } }
// false when the browser could not store it
export function savePhoto(userId, dataUrl) {
  try { dataUrl ? localStorage.setItem(keyOf(userId), dataUrl) : localStorage.removeItem(keyOf(userId)) } catch { return false }
  window.dispatchEvent(new Event(EVT)); return true
}

export default function UserAvatar({ userId, size = 40 }) {
  const [photo, setPhoto] = useState(() => readPhoto(userId))
  useEffect(() => { const h = () => setPhoto(readPhoto(userId)); h(); window.addEventListener(EVT, h); return () => window.removeEventListener(EVT, h) }, [userId])
  if (photo) return <img src={photo} alt="" width={size} height={size} style={{ borderRadius: '50%', objectFit: 'cover', flexShrink: 0, width: size, height: size }} />
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" style={{ borderRadius: '50%', flexShrink: 0 }}>
      <circle cx="20" cy="20" r="20" fill="#DCE8E5" />
      <path d="M6 40c1-8 7-12 14-12s13 4 14 12z" fill="#2F4858" />
      <path d="M16 27h8l-4 6z" fill="#F5F5F5" />
      <rect x="17" y="22" width="6" height="6" rx="2" fill="#C98F68" />
      <ellipse cx="20" cy="17" rx="7" ry="8" fill="#D9A07A" />
      <path d="M12.6 15c0-6 3.5-8.6 7.6-8.6 4.4 0 7.4 2.6 7.2 8.2-1.2-2.4-3.4-3.6-7.4-3.6-3.6 0-5.8 1.4-7.4 4z" fill="#2B2420" />
      <path d="M14.5 20.5c1 3.6 3 5 5.5 5s4.5-1.4 5.5-5c-1.4 1-3.2 1.4-5.5 1.4s-4.1-.4-5.5-1.4z" fill="#3A2E28" />
    </svg>
  )
}
