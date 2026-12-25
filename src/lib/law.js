// Splits the text of a section at its sub-sections and clauses, only for display. No word is changed.
export function lawLines(text) {
  return text.split(/(?<=[.;:–—,\]]|\band|\bor)\s+(?=[\[“]{0,2}\((?:\d{1,2}[A-Z]?|[a-z]{1,4})\)\s)|\s+(?=(?:Provided (?:further |also )?that|Explanation)\b)/).filter(Boolean)
    .map(t => ({ t, in: /^[\[“]{0,2}\([a-z]{1,4}\)/.test(t) ? 1 : 0 }))
}
export const AREA_NAME = { property: 'Property', family: 'Family', general: 'General' }
// the Constitution and the Qanun-e-Shahadat have Articles, other laws have sections
export const secWord = act => /^(Constitution|Qanun)/.test(act || '') ? 'Article' : 'Section'
// "Punjab Rented Premises Act 2009" already names its year; older entries may not
export const lawName = k => k.title.includes(String(k.year)) ? k.title : `${k.title}, ${k.year}`
