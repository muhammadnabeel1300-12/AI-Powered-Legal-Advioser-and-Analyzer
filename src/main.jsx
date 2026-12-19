import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import App from './App'
import { ToastProvider, readPrefs, applyPrefs } from './components/ui'
import { SessionProvider } from './components/session'
applyPrefs(readPrefs())
import '@fontsource/poppins/400.css'
import '@fontsource/poppins/500.css'
import '@fontsource/poppins/600.css'
import '@fontsource/poppins/700.css'
import './styles/index.css'
import './styles/additions.css'

createRoot(document.getElementById('root')).render(
  <MotionConfig reducedMotion="user">
    <ToastProvider>
      <SessionProvider><BrowserRouter><App /></BrowserRouter></SessionProvider>
    </ToastProvider>
  </MotionConfig>
)
