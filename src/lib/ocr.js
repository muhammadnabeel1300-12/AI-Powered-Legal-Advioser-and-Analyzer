// Reads printed English text from a photo or a scanned PDF inside the browser. The picture is not sent anywhere for this.
const MAX_PAGES = 5

async function pictures(file) {
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return { list: [file], pages: 1 }
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() })
  const doc = await task.promise
  const list = []
  for (let i = 1; i <= Math.min(doc.numPages, MAX_PAGES); i++) {
    const page = await doc.getPage(i), v0 = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: Math.min(3, 2000 / Math.max(v0.width, v0.height)) })
    const canvas = document.createElement('canvas'); canvas.width = viewport.width; canvas.height = viewport.height
    await page.render({ canvas, viewport }).promise
    list.push(canvas)
  }
  const pages = doc.numPages
  await task.destroy()
  return { list, pages }
}

// { text, confidence 0-100, read, pages }
export async function readScan(file, onProgress) {
  const { list, pages } = await pictures(file)
  const { createWorker } = await import('tesseract.js')
  const at = location.origin + '/ocr'
  let i = 0
  const worker = await createWorker('eng', 1, { workerPath: at + '/worker.min.js', corePath: at, langPath: at, logger: m => m.status === 'recognizing text' && onProgress?.(Math.round((i + m.progress) / list.length * 100)) })
  try {
    let text = '', sum = 0
    for (; i < list.length; i++) { const { data } = await worker.recognize(list[i]); text += data.text + '\f'; sum += data.confidence }
    return { text: text.slice(0, 60000), confidence: sum / list.length, read: list.length, pages }
  } finally { await worker.terminate() }
}
