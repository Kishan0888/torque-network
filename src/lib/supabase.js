import { createClient } from '@supabase/supabase-js'
import { IS_APP, SITE_URL } from './appTarget'

/**
 * Browser Supabase client. Uses ONLY the public URL and publishable (anon)
 * key; every table is protected by Row Level Security. Privileged keys live
 * exclusively in the /api serverless functions.
 */
const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabaseConfigured = Boolean(url && publishableKey)

export const supabase = supabaseConfigured
  ? createClient(url, publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // Implicit flow: email links work even when opened on a different
        // device/browser than the one used to sign up.
        flowType: 'implicit',
      },
    })
  : null

// In the Android app the page origin is https://localhost, which can't receive email
// links (confirm email, reset password), so those always point at the real website.
export function siteUrl(path = '') {
  return `${IS_APP ? SITE_URL : window.location.origin}${path}`
}
