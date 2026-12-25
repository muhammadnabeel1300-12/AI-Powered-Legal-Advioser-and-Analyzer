import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

// /api goes to the FastAPI + MongoDB backend (backend/, port 8000). Same origin for the browser, so the
// httpOnly refresh cookie works and no secret is ever bundled into the front end.
const API = process.env.VITE_API_TARGET || 'http://127.0.0.1:8000'
const proxy = { '/api': { target: API, changeOrigin: false } }
// The text reader for scans (OCR) is served from this site, not from another company, and only when it is needed.
const M = 'node_modules/'
const OCR = Object.fromEntries([['worker.min.js', M + 'tesseract.js/dist/worker.min.js'], ['eng.traineddata.gz', M + '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'],
  ...['', '-simd', '-relaxedsimd'].map(v => [`tesseract-core${v}-lstm.wasm.js`, `${M}tesseract.js-core/tesseract-core${v}-lstm.wasm.js`])])
const ocrFiles = {
  name: 'ocr-files',
  configureServer: s => { s.middlewares.use('/ocr', (req, res, next) => { const f = OCR[req.url.slice(1).split('?')[0]]; if (!f) return next(); res.setHeader('Content-Type', f.endsWith('.js') ? 'text/javascript' : 'application/gzip'); res.end(readFileSync(f)) }) },
  generateBundle() { for (const [n, f] of Object.entries(OCR)) this.emitFile({ type: 'asset', fileName: 'ocr/' + n, source: readFileSync(f) }) },
}
// `npm run preview` sends the same security headers as the live site, so a page they would break is seen before publishing
const headers = Object.fromEntries((JSON.parse(readFileSync('vercel.json')).headers || []).find(h => h.source === '/(.*)')?.headers.filter(h => h.key !== 'Strict-Transport-Security').map(h => [h.key, h.value]) || [])
export default defineConfig({ plugins: [react(), ocrFiles], server: { port: 5173, proxy }, preview: { proxy, headers }, test: { environment: 'jsdom', include: ['src/tests/**/*.test.{js,jsx}'] } })
