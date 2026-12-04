import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import AccountApp from './AccountApp.jsx'
// Android app only (constant at build time, so the website bundle doesn't include it).
if (import.meta.env.VITE_APP_TARGET === 'android') {
  // The app starts at https://localhost/ — open the dashboard (before the first render).
  if (['/', '/index.html'].includes(window.location.pathname)) {
    window.history.replaceState({}, '', '/dashboard' + window.location.search + window.location.hash)
  }
  import('./lib/appNative').then((m) => m.startNativeApp())
}

// Entry for /signup, /login, /account, etc. (served from account.html via
// vercel.json rewrites). If the file itself is requested directly, show /account.
if (window.location.pathname === '/account.html') {
  window.history.replaceState({}, '', '/account' + window.location.search + window.location.hash)
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AccountApp />
  </StrictMode>,
)
