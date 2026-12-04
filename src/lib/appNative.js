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

export async function startNativeApp() {
  StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
  StatusBar.setBackgroundColor({ color: '#0B1222' }).catch(() => {})
  setTimeout(() => SplashScreen.hide().catch(() => {}), 300)

  App.addListener('backButton', ({ canGoBack }) => {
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
