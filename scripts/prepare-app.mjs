// After `vite build --mode app`: make the dashboard page the app's start page and copy the
// few static files it uses. Run via `npm run build:app`.
import { copyFileSync, existsSync, renameSync } from 'node:fs'

const out = 'dist-app'
if (!existsSync(`${out}/account.html`)) throw new Error('dist-app/account.html missing — run `vite build --mode app` first.')
renameSync(`${out}/account.html`, `${out}/index.html`)
for (const f of ['logo-sm.png', 'favicon.ico', 'favicon-16.png', 'favicon-32.png', 'apple-touch-icon.png']) {
  if (existsSync(`public/${f}`)) copyFileSync(`public/${f}`, `${out}/${f}`)
}
console.log('dist-app ready for Capacitor (index.html = member dashboard).')
