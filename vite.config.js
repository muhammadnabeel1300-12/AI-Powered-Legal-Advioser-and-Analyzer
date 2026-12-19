import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// /api goes to the FastAPI + MongoDB backend (backend/, port 8000). Same origin for the browser, so the
// httpOnly refresh cookie works and no secret is ever bundled into the front end.
const API = process.env.VITE_API_TARGET || 'http://127.0.0.1:8000'
const proxy = { '/api': { target: API, changeOrigin: false } }
export default defineConfig({ plugins: [react()], server: { port: 5173, proxy }, preview: { proxy } })
