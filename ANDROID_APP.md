# Torque Network — Android & iPhone app

The app is the member dashboard (the same React code as `torquenetwork.in/dashboard`)
packaged with [Capacitor](https://capacitorjs.com) 8.6.1. It uses the same Supabase
database and the same `/api` functions on `https://torquenetwork.in`, so members, posts,
analytics and free access are shared with the website.

| | |
|---|---|
| App id (Play Store package) | `in.torquenetwork.app` — can't change after the first Play upload |
| App name | Torque Network |
| Min Android | 7.0 (API 24) · target API 36 |
| Web build | `npm run build:app` → `dist-app/` (settings in `.env.app`, public values only) |

## What's different from the website

- Opens on the dashboard (no landing page, no checkout).
- **No purchases in the app** (Google Play billing rules): plan, renew and checkout buttons
  are hidden. Members buy on the website and sign in to the app with the same email.
- Email + password sign-in only (Google/LinkedIn block sign-in inside app web views).
  LinkedIn members paste their profile URL in setup instead of "Sign in with LinkedIn".
- Email links (confirm, reset password) open the website, then the member signs in to the app.
- **Share → Torque Network** from Instagram/LinkedIn opens *Submit your Post* with the link filled in.
- Phone Back button goes back a page; on the dashboard home it closes the app.
- Playbook PDFs open in the phone's browser/PDF viewer.
- Account → **Delete account** (Play requirement; also on the website).

The API allows cross-origin calls only from the app's origin (`https://localhost`),
see `api/_lib/http.js`.

## Updating the app after web changes

```bash
npm ci
npm run app:sync      # builds dist-app and copies it into android/
```

Then in Android Studio: open the `android/` folder, Run ▶ on a phone, or
Build → Generate Signed App Bundle for Play. Raise `versionCode` (and `versionName`)
in `android/app/build.gradle` for every Play upload.

## Release signing

Create an upload key once (Android Studio: Build → Generate Signed App Bundle → Create new),
keep the `.jks` file and passwords somewhere safe (losing them blocks future updates),
and never commit them — `*.jks`, `*.keystore` and `keystore.properties` are git-ignored.

## App-only UI

The app build uses its own layout (website untouched — `npm run build` output is identical):
`src/dashboard/AppShell.jsx` + `app.css` (bottom tab bar, More sheet, pull-to-refresh) and
`src/auth/AppAuthShell.jsx` (full-screen login, Account with back button). Both are loaded
only when `VITE_APP_TARGET=android` and are excluded from the website's Tailwind scan
(`@source not` in `src/index.css`).

## iPhone

`ios/` is the Xcode project (Swift Package Manager). Build on a Mac with Xcode:
`npm run app:sync` then `npx cap sync ios`, open `ios/App/App.xcodeproj`.
