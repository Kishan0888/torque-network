import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// `npm run build:app` (vite --mode app, settings in .env.app) builds only the account/dashboard
// app into dist-app/ for the Android project; scripts/prepare-app.mjs makes account.html its index.
export default defineConfig(({ mode }) => {
  const isApp = mode === 'app'
  return {
    plugins: [react(), tailwindcss()],
    // The app doesn't ship the website's public/ media (videos, landing pages): prepare-app copies the few files it needs.
    publicDir: isApp ? false : 'public',
    build: isApp
      ? { outDir: 'dist-app', rolldownOptions: { input: { account: 'account.html' } } }
      : {
          rolldownOptions: {
            // index.html = landing page; account.html = lightweight account/checkout pages.
            input: { main: 'index.html', account: 'account.html' },
          },
        },
  }
})
