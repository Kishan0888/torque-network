/**
 * GET /api/subscriptions/me
 * Server-enforced membership status for the signed-in user.
 *
 * `entitled` / `subscription` keep their original meaning (any membership,
 * newest subscription). `products` reports each membership separately:
 *   { instagram: { available, entitled, subscription }, linkedin: { ... } }
 * LinkedIn is `available: false` until RAZORPAY_LINKEDIN_PLAN_ID is set.
 */
import { handle, json, HttpError, readOptionalJson, preflight } from '../_lib/http.js'
import { razorpay } from '../_lib/razorpay.js'
import { CANCELLABLE_STATUSES } from '../_lib/subscriptionState.js'
import { requireUser, isEntitled } from '../_lib/auth.js'
import { supabaseAdmin } from '../_lib/supabaseAdmin.js'
import { productForPlanId, linkedinPlanIdOrNull, PRODUCTS } from '../_lib/env.js'
import { rowGrantsAccess } from '../_lib/subscriptionState.js'
import { isAdmin, complimentary } from '../_lib/members.js'

const PUBLIC_FIELDS = ['status', 'current_start', 'current_end', 'charge_at', 'ended_at', 'paid_count', 'cancel_at_cycle_end', 'created_at']

export const GET = handle(async (request) => {
  const user = await requireUser(request)
  const linkedinPlanId = linkedinPlanIdOrNull()

  // Both lookups run concurrently.
  const [{ data: rows, error }, entitled, admin, comp] = await Promise.all([
    supabaseAdmin()
      .from('subscriptions')
      .select(['razorpay_plan_id', ...PUBLIC_FIELDS].join(', '))
      .eq('user_id', user.id)
      .neq('status', 'created')
      .order('created_at', { ascending: false }),
    isEntitled(user.id),
    isAdmin(user.id).catch(() => false),
    complimentary(user.id),
  ])
  if (error) throw error

  const publicView = (row) => (row ? Object.fromEntries(PUBLIC_FIELDS.map((k) => [k, row[k]])) : null)

  const products = Object.fromEntries(
    PRODUCTS.map((product) => {
      const mine = rows.filter((r) => productForPlanId(r.razorpay_plan_id, linkedinPlanId) === product)
      return [product, {
        available: product === 'instagram' || Boolean(linkedinPlanId) || Boolean(comp[product]),
        entitled: Boolean(comp[product]) || mine.some((r) => rowGrantsAccess(r)),
        subscription: publicView(mine[0]),
        complimentary: comp[product] || null, // { expires_at } when access is free
      }]
    }),
  )

  return json({ entitled, subscription: publicView(rows[0]), products, is_admin: admin })
})

/**
 * POST /api/subscriptions/me  { action: "delete-account", confirm: "DELETE" }
 * Permanently deletes the signed-in user's account (Google Play requirement).
 * Running Razorpay subscriptions are cancelled first so nobody is charged after
 * deletion; if that fails the account is kept and the user is asked to retry.
 * Profile, posts, engagements, subscriptions and payments rows go with the user
 * (ON DELETE CASCADE); leads keep their row with user_id cleared.
 */
export const POST = handle(async (request) => {
  const user = await requireUser(request)
  const body = await readOptionalJson(request)
  if (body.action !== 'delete-account') throw new HttpError(400, 'Unknown action.')
  if (body.confirm !== 'DELETE') throw new HttpError(400, 'Type DELETE to confirm.')
  if (await isAdmin(user.id).catch(() => false)) throw new HttpError(403, 'Admin accounts can’t be deleted from here.')

  const db = supabaseAdmin()
  const { data: subs, error } = await db
    .from('subscriptions')
    .select('razorpay_subscription_id, status')
    .eq('user_id', user.id)
    .in('status', CANCELLABLE_STATUSES)
  if (error) throw error
  for (const s of subs) {
    try {
      await razorpay.cancelSubscription(s.razorpay_subscription_id, false)
    } catch (err) {
      console.error('[delete-account] cancel failed', s.razorpay_subscription_id, err?.message)
      throw new HttpError(502, 'We couldn’t cancel your membership payment. Please try again in a minute, or contact support.')
    }
  }

  const { error: delError } = await db.auth.admin.deleteUser(user.id)
  if (delError) throw delError
  return json({ deleted: true })
})

// CORS preflight from the Android app.
export const OPTIONS = preflight
