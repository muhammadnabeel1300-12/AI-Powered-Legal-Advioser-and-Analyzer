// The same rules the server enforces, so a form can explain a problem before sending
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const PK_MOBILE = /^(\+92|0)3\d{2}[\s-]?\d{7}$/
export const nameError = v => v.trim().length < 3 ? 'Enter your full name (at least 3 letters).' : ''
export const PW_HINT = '8 characters or more, with upper and lower case letters, a number and a symbol.'
export const pwError = p => !p ? 'Enter a password.' : p.length < 8 ? 'Use at least 8 characters.' : p.length > 128 ? 'Use at most 128 characters.'
  : !/[a-z]/.test(p) || !/[A-Z]/.test(p) ? 'Use both upper and lower case letters.' : !/\d/.test(p) ? 'Add at least one number.' : /^[A-Za-z0-9]+$/.test(p) ? 'Add at least one symbol, such as @ or #.' : ''

export const MAX_MB = 4      // the online host accepts requests up to 4.5 MB
// null when the file can be uploaded, otherwise the reason (same formats and size as the server)
export const ACCEPT = '.pdf,.doc,.docx,.txt,.jpg,.jpeg,.png'
export function checkFile(f, scansOnly) {      // scansOnly: licence papers must be a PDF or a picture
  if (scansOnly ? !/\.(pdf|jpe?g|png)$/i.test(f.name) : !/\.(pdf|docx?|txt|jpe?g|png)$/i.test(f.name)) return `“${f.name}” is not supported. Upload a PDF, ${scansOnly ? '' : 'Word, TXT, '}JPG or PNG file.`
  if (f.size > MAX_MB * 1048576) return `“${f.name}” is larger than ${MAX_MB} MB. Compress it or upload fewer pages.`
  return null
}
