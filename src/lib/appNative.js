/**
 * Android-app-only startup (loaded by account-main.jsx when IS_APP): status bar colour,
 * hide the splash once React has drawn, and the phone's Back button.
 */
import { App } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { SplashScreen } from '@capacitor/splash-screen'
import { navigate } from './router'

// Screens where Back leaves the app instead of going back a page.
const ROOT_PATHS = ['/dashboard', '/login', '/admin']

// App-wide touch feel: no grey tap flash, no rubber-band bounce, no long-press link popups.
const APP_CSS = `
  html, body { overscroll-behavior-y: none; -webkit-tap-highlight-color: transparent; background: #0B1222; }
  a, button { -webkit-touch-callout: none; touch-action: manipulation; }
  button, .tn-tab, .tn-sheet-item { -webkit-user-select: none; user-select: none; }
`

export async function startNativeApp() {
  const style = document.createElement('style')
  style.textContent = APP_CSS
  document.head.appendChild(style)
  document.documentElement.classList.add('tn-native')
  // Draw under the notch / home indicator; the layouts pad themselves with env(safe-area-inset-*).
  const vp = document.querySelector('meta[name="viewport"]')
  if (vp && !vp.content.includes('viewport-fit')) vp.content += ', viewport-fit=cover'
  StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
  StatusBar.setBackgroundColor({ color: '#0B1222' }).catch(() => {})
  setTimeout(() => SplashScreen.hide().catch(() => {}), 300)

  App.addListener('backButton', ({ canGoBack }) => {
    if (window.history.state?.tnSheet) return window.history.back() // close an open sheet first
    const path = window.location.pathname.replace(/\/+$/, '') || '/'
    if (ROOT_PATHS.includes(path) || !canGoBack) App.exitApp()
    else window.history.back()
  })

  // Opened from the Android share sheet while already running (see MainActivity).
  window.addEventListener('torqueShared', (e) => {
    const { text, platform } = e.detail || {}
    const q = new URLSearchParams({ shared: text || '' })
    if (platform) q.set('platform', platform)
    navigate(`/dashboard/submit?${q}`)
  })
}
