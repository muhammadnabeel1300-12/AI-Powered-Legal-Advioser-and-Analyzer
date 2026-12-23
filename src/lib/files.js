import { api } from './api'

export function saveBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export const saveDocument = async (id, name) => saveBlob(await api.blob(`/documents/${id}/download`), name)
export async function openDocument(id) {
  const url = URL.createObjectURL(await api.blob(`/documents/${id}/download`))
  window.open(url, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export function saveCsv(name, head, rows) {
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && !/^[+-]?[\d., ]+$/.test(s)) s = "'" + s   // a spreadsheet must not run a name as a formula
    return `"${s.replace(/"/g, '""')}"` }
  saveBlob(new Blob(['\ufeff' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), name)
}
