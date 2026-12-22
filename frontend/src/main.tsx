import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from '@/App'
import '@/styles/base.css'
import '@/styles/screens.css'
import '@/styles/account.css'

const root = document.getElementById('root')
if (!root) throw new Error('Нет корневого элемента')
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
