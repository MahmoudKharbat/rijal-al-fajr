import '@fontsource-variable/cairo'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App, Guard } from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(<StrictMode><Guard><App /></Guard></StrictMode>)
