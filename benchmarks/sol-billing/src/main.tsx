import '@fontsource-variable/inter'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

createRoot(document.querySelector<HTMLDivElement>('#root')!).render(<StrictMode><App /></StrictMode>)
