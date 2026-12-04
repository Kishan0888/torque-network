/**
 * Android app build (Capacitor) vs the website.
 *
 * The app is the same React code, built with VITE_APP_TARGET=android (npm run build:app)
 * and served from inside the app at https://localhost. Anything that must reach the real
 * site — the /api functions, links in auth emails, PDFs — uses SITE_URL there.
 * On the website IS_APP is false and every helper here is a no-op.
 */
export const IS_APP = import.meta.env.VITE_APP_TARGET === 'android'
export const SITE_URL = 'https://torquenetwork.in'

/** "/api/…" → "https://torquenetwork.in/api/…" inside the app; unchanged on the website. */
export const apiUrl = (path) => (IS_APP && typeof path === 'string' && path.startsWith('/') ? SITE_URL + path : path)
