/**
 * /api/admin?action=…  — team admin panel. Every action requires a verified
 * user listed in public.admins.
 *
 * GET  posts      ?status=pending|approved|rejected&platform=
 * POST review     { id, status: approved|rejected, note, featured }
 * GET  resources
 * POST resource   { id?, platform, title, youtube_url, duration, sort_order, published }
 * POST resource-delete { id }
 * GET  guides     ?platform=&domain=
 * POST guide      { id?, platform, domain, month: "YYYY-MM", theme, weeks[], also_inside, pdf_url, published }
 * POST guide-delete { id }
 * GET  members
 * GET  leads      ?status=
 * POST lead-status { id, status }
 * GET  free-access                 — complimentary access list + whether each person has signed up
 * POST free-access-add    { emails: "a@x.com, b@y.com…", product, expires_at?: "YYYY-MM-DD", note? }
 * POST free-access-update { email, product, expires_at: "YYYY-MM-DD" | null }
 * POST free-access-remove { email, product }
 * GET  analytics  ?period=all|30|7      — per member & platform: posts uploaded, engaged, not engaged, engagement received
 */
import { handle, json, HttpError, readOptionalJson, preflight } from './_lib/http.js'
import { requireUser } from './_lib/auth.js'
import { supabaseAdmin } from './_lib/supabaseAdmin.js'
import { requireAdmin, entitlements } from './_lib/members.js'
import { DOMAINS, PLATFORMS, youtubeId } from '../shared/memberConfig.js'

const db = () => supabaseAdmin()
const str = (v, max) => {
  const s = String(v ?? '').trim()
  return s ? s.slice(0, max) : null
}
const UUID = /^[0-9a-f-]{36}$/i

async function posts(url) {
  const status = url.searchParams.get('status') || 'pending'
  if (!['pending', 'approved', 'rejected'].includes(status)) throw new HttpError(400, 'Unknown status.')
  let q = db().from('member_posts').select('*').eq('status', status)
  const platform = url.searchParams.get('platform')
  if (PLATFORMS.includes(platform)) q = q.eq('platform', platform)
  q = status === 'pending' ? q.order('created_at', { ascending: true }) : q.order('reviewed_at', { ascending: false })
  const { data, error } = await q.limit(200)
  if (error) throw error
  const ids = [...new Set(data.map((p) => p.user_id))]
  const { data: profiles } = ids.length ? await db().from('profiles').select('id, full_name').in('id', ids) : { data: [] }
  const names = Object.fromEntries((profiles || []).map((p) => [p.id, p.full_name]))
  return { posts: data.map((p) => ({ ...p, author: names[p.user_id] || null })) }
}

async function review(admin, body) {
  if (!UUID.test(body.id || '')) throw new HttpError(400, 'Missing post.')
  const patch = {}
  if (body.status !== undefined) {
    if (!['approved', 'rejected', 'pending'].includes(body.status)) throw new HttpError(400, 'Unknown status.')
    patch.status = body.status
    patch.reviewed_by = body.status === 'pending' ? null : admin.id
    patch.reviewed_at = body.status === 'pending' ? null : new Date().toISOString()
    if (body.status === 'rejected' && !str(body.note, 300)) throw new HttpError(400, 'Add a short note so the member knows what to change.')
  }
  if (body.note !== undefined) patch.moderator_note = str(body.note, 300)
  if (body.featured !== undefined) patch.featured = Boolean(body.featured)
  const { data, error } = await db().from('member_posts').update(patch).eq('id', body.id).select('*').single()
  if (error) throw error
  return { post: data }
}

async function resources() {
  const { data, error } = await db().from('resources').select('*').order('platform').order('sort_order').order('created_at')
  if (error) throw error
  return { resources: data }
}

async function saveResource(body) {
  const row = {
    platform: ['all', ...PLATFORMS].includes(body.platform) ? body.platform : 'all',
    title: str(body.title, 120),
    youtube_url: str(body.youtube_url, 300),
    duration: str(body.duration, 10),
    sort_order: Number.isFinite(Number(body.sort_order)) ? Math.trunc(Number(body.sort_order)) : 0,
    published: body.published !== false,
  }
  if (!row.title) throw new HttpError(400, 'Add a title.')
  // PDF worksheets (pdf_file, shipped with the site) keep their file; only title/order/visibility change here.
  let isPdf = false
  if (body.id) {
    const { data: existing, error: e0 } = await db().from('resources').select('pdf_file').eq('id', body.id).maybeSingle()
    if (e0) throw e0
    isPdf = Boolean(existing?.pdf_file)
  }
  if (isPdf) delete row.youtube_url
  else if (!youtubeId(row.youtube_url)) throw new HttpError(400, 'Paste a YouTube video link (youtube.com/watch?v=… or youtu.be/…).')
  const q = body.id
    ? db().from('resources').update(row).eq('id', body.id)
    : db().from('resources').insert(row)
  const { data, error } = await q.select('*').single()
  if (error) throw error
  return { resource: data }
}

async function deleteRow(table, id) {
  if (!UUID.test(id || '')) throw new HttpError(400, 'Missing id.')
  const { error } = await db().from(table).delete().eq('id', id)
  if (error) throw error
  return { deleted: true }
}

async function guides(url) {
  let q = db().from('monthly_guides').select('*')
  const platform = url.searchParams.get('platform')
  const domain = url.searchParams.get('domain')
  if (PLATFORMS.includes(platform)) q = q.eq('platform', platform)
  if (domain) q = q.eq('domain', domain)
  const { data, error } = await q.order('month', { ascending: false }).order('domain').limit(300)
  if (error) throw error
  return { guides: data }
}

async function saveGuide(body) {
  if (!PLATFORMS.includes(body.platform)) throw new HttpError(400, 'Choose a platform.')
  if (!Object.keys(DOMAINS[body.platform]).includes(body.domain)) throw new HttpError(400, 'Choose a domain.')
  if (!/^\d{4}-\d{2}$/.test(body.month || '')) throw new HttpError(400, 'Choose a month.')
  const weeks = (Array.isArray(body.weeks) ? body.weeks : [])
    .map((w, i) => ({ week: str(w.week, 20) || `Week ${i + 1}`, focus: str(w.focus, 60), suggested: str(w.suggested, 200) }))
    .filter((w) => w.focus || w.suggested)
    .slice(0, 6)
  const pdf = str(body.pdf_url, 500)
  if (pdf && !/^https:\/\//i.test(pdf)) throw new HttpError(400, 'The PDF link must start with https://')
  const row = {
    platform: body.platform, domain: body.domain, month: `${body.month}-01`,
    theme: str(body.theme, 200), weeks, also_inside: str(body.also_inside, 300), pdf_url: pdf, published: Boolean(body.published),
  }
  const q = body.id
    ? db().from('monthly_guides').update(row).eq('id', body.id)
    : db().from('monthly_guides').upsert(row, { onConflict: 'platform,domain,month' })
  const { data, error } = await q.select('*').single()
  if (error) throw error
  return { guide: data }
}

async function members() {
  const [profiles, plats, mem, users] = await Promise.all([
    db().from('profiles').select('id, full_name, phone, created_at').order('created_at', { ascending: false }).limit(500),
    db().from('member_platforms').select('user_id, platform, domain, role_title, profile_url, connected_name, onboarded_at'),
    db().from('member_profiles').select('user_id, whatsapp_joined_at'),
    db().auth.admin.listUsers({ perPage: 1000 }),
  ])
  for (const r of [profiles, plats, mem]) if (r.error) throw r.error
  const emails = Object.fromEntries((users.data?.users || []).map((u) => [u.id, u.email]))
  const platsBy = {}
  for (const p of plats.data) (platsBy[p.user_id] ||= []).push(p)
  const memBy = Object.fromEntries(mem.data.map((m) => [m.user_id, m]))
  const rows = await Promise.all(profiles.data.map(async (p) => {
    const ent = await entitlements(p.id)
    return {
      id: p.id, name: p.full_name, email: emails[p.id] || null, phone: p.phone, joined: p.created_at,
      linkedin: ent.linkedin, instagram: ent.instagram, free: ent.complimentary || {},
      platforms: platsBy[p.id] || [], whatsapp_joined_at: memBy[p.id]?.whatsapp_joined_at || null,
    }
  }))
  return { members: rows }
}

// ── Analytics ──────────────────────────────────────────────────────────────
/** Read every row of a table in pages (Supabase returns at most 1,000 per request). */
async function readAll(table, columns, order = ['id']) {
  const PAGE = 1000
  const rows = []
  for (let from = 0; from < 200000; from += PAGE) {
    let q = db().from(table).select(columns)
    for (const col of order) q = q.order(col) // a unique ordering keeps pages from overlapping
    const { data, error } = await q.range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE) break
  }
  return rows
}

/**
 * One row per member per platform they belong to (or have activity on):
 *   uploaded     posts they submitted in the period (any status; approved shown separately)
 *   engaged      peers' posts they marked as engaged in the period
 *   not_engaged  peers' posts approved in the period, after they joined, that they haven't engaged with
 *   received     engagements other members gave their posts in the period (+ how many different people)
 */
async function analytics(url) {
  const period = ['7', '30'].includes(url.searchParams.get('period')) ? Number(url.searchParams.get('period')) : null
  const since = period ? new Date(Date.now() - period * 86400000).toISOString() : null
  const inPeriod = (t) => !since || (t && t >= since)

  const [profiles, users, plats, posts, engs] = await Promise.all([
    readAll('profiles', 'id, full_name, created_at'),
    db().auth.admin.listUsers({ perPage: 1000 }),
    readAll('member_platforms', 'user_id, platform, domain, onboarded_at', ['user_id', 'platform']),
    readAll('member_posts', 'id, user_id, platform, status, created_at, reviewed_at'),
    readAll('post_engagements', 'post_id, user_id, created_at', ['post_id', 'user_id']),
  ])
  if (users.error) throw users.error
  const emails = Object.fromEntries((users.data?.users || []).map((u) => [u.id, u.email]))
  const setup = Object.fromEntries(plats.map((p) => [`${p.user_id}:${p.platform}`, p]))
  const postById = Object.fromEntries(posts.map((p) => [p.id, p]))
  const approved = posts.filter((p) => p.status === 'approved')
  const engagedBy = {} // user → Set(post ids), all time (an old engagement still counts as engaged)
  for (const e of engs) (engagedBy[e.user_id] ||= new Set()).add(e.post_id)

  const ents = await Promise.all(profiles.map((p) => entitlements(p.id).then((e) => [p.id, e])))
  const entBy = Object.fromEntries(ents)

  const rows = []
  for (const prof of profiles) {
    const ent = entBy[prof.id] || {}
    for (const platform of PLATFORMS) {
      const mine = posts.filter((p) => p.user_id === prof.id && p.platform === platform)
      const myEngs = engs.filter((e) => e.user_id === prof.id && postById[e.post_id]?.platform === platform)
      const member = Boolean(ent[platform])
      if (!member && !mine.length && !myEngs.length && !setup[`${prof.id}:${platform}`]) continue

      const joined = prof.created_at
      const done = engagedBy[prof.id] || new Set()
      const peers = approved.filter((p) => p.platform === platform && p.user_id !== prof.id && inPeriod(p.reviewed_at) && (!joined || p.reviewed_at >= joined))
      const myIds = new Set(mine.map((p) => p.id))
      const received = engs.filter((e) => myIds.has(e.post_id) && e.user_id !== prof.id && inPeriod(e.created_at))
      const lastEng = myEngs.reduce((m, e) => (e.created_at > m ? e.created_at : m), '')

      rows.push({
        user_id: prof.id,
        name: prof.full_name || null,
        email: emails[prof.id] || null,
        platform,
        domain: setup[`${prof.id}:${platform}`]?.domain || null,
        access: member ? (ent.complimentary?.[platform] ? 'free' : 'paid') : 'none',
        joined,
        uploaded: mine.filter((p) => inPeriod(p.created_at)).length,
        uploaded_approved: mine.filter((p) => p.status === 'approved' && inPeriod(p.created_at)).length,
        engaged: myEngs.filter((e) => inPeriod(e.created_at)).length,
        not_engaged: peers.filter((p) => !done.has(p.id)).length,
        received: received.length,
        received_from: new Set(received.map((e) => e.user_id)).size,
        last_engaged_at: lastEng || null,
      })
    }
  }
  return { period: period ? String(period) : 'all', rows }
}

// ── Free (complimentary) access ────────────────────────────────────────────
const EMAIL = /^[^\s@,;<>]{1,64}@[^\s@,;<>]{1,190}\.[^\s@,;<>]{2,}$/

/** Pull every email address out of pasted text / CSV (exported for tests). */
export function parseEmails(text) {
  const found = String(text || '').toLowerCase().match(/[^\s@,;<>"'()]+@[^\s@,;<>"'()]+\.[^\s@,;<>"'()]{2,}/g) || []
  return [...new Set(found.map((e) => e.replace(/[.]+$/, '')).filter((e) => EMAIL.test(e)))]
}

function endOfDayIST(date) {
  if (date == null || date === '') return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Choose a valid end date.')
  return new Date(`${date}T23:59:59+05:30`).toISOString()
}

async function usersByEmail() {
  const out = {}
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await db().auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    const users = data?.users || []
    for (const u of users) if (u.email) out[u.email.toLowerCase()] = u
    if (users.length < 1000) break
  }
  return out
}

// Supabase returns at most 1,000 rows per request, so read the list in pages.
async function allFreeAccessRows() {
  const PAGE = 1000
  const rows = []
  for (let from = 0; from < 50000; from += PAGE) {
    const { data, error } = await db().from('complimentary_access').select('*')
      .order('created_at', { ascending: false }).order('email').order('product')
      .range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE) break
  }
  return rows
}

async function freeAccess() {
  const [data, users] = await Promise.all([allFreeAccessRows(), usersByEmail()])
  const now = new Date().toISOString()
  return {
    access: data.map((r) => {
      const u = users[r.email]
      return {
        ...r,
        expired: Boolean(r.expires_at && r.expires_at <= now),
        account: u ? (u.email_confirmed_at ? 'active' : 'unconfirmed') : 'not_signed_up',
        last_sign_in_at: u?.last_sign_in_at || null,
      }
    }),
  }
}

async function freeAccessAdd(admin, body) {
  if (!PLATFORMS.includes(body.product)) throw new HttpError(400, 'Choose a product.')
  const emails = parseEmails(body.emails)
  if (!emails.length) throw new HttpError(400, 'Paste at least one email address.')
  if (emails.length > 2000) throw new HttpError(400, 'Add at most 2,000 emails at a time.')
  const expires_at = endOfDayIST(body.expires_at)
  const rows = emails.map((email) => ({ email, product: body.product, expires_at, note: str(body.note, 200), source: 'admin', created_by: admin.id }))
  const { error } = await db().from('complimentary_access').upsert(rows, { onConflict: 'email,product' })
  if (error) throw error
  return { added: emails.length }
}

async function freeAccessUpdate(body) {
  if (!PLATFORMS.includes(body.product)) throw new HttpError(400, 'Choose a product.')
  const email = parseEmails(body.email)[0]
  if (!email) throw new HttpError(400, 'Missing email.')
  const { data, error } = await db().from('complimentary_access').update({ expires_at: endOfDayIST(body.expires_at) })
    .eq('email', email).eq('product', body.product).select('*').single()
  if (error) throw error
  return { row: data }
}

async function freeAccessRemove(body) {
  if (!PLATFORMS.includes(body.product)) throw new HttpError(400, 'Choose a product.')
  const email = parseEmails(body.email)[0]
  if (!email) throw new HttpError(400, 'Missing email.')
  const { error } = await db().from('complimentary_access').delete().eq('email', email).eq('product', body.product)
  if (error) throw error
  return { removed: true }
}

const LEAD_STATUSES = ['new', 'contacted', 'converted', 'not_interested']
async function leads(url) {
  let q = db().from('leads').select('*').order('created_at', { ascending: false }).limit(1000)
  const status = url.searchParams.get('status')
  if (LEAD_STATUSES.includes(status)) q = q.eq('status', status)
  const { data, error } = await q
  if (error) throw error
  return { leads: data }
}
async function leadStatus(body) {
  if (!UUID.test(body.id || '')) throw new HttpError(400, 'Missing lead.')
  if (!LEAD_STATUSES.includes(body.status)) throw new HttpError(400, 'Unknown status.')
  const { data, error } = await db().from('leads').update({ status: body.status }).eq('id', body.id).select('*').single()
  if (error) throw error
  return { lead: data }
}

export const GET = handle(async (request) => {
  const user = await requireUser(request)
  await requireAdmin(user.id)
  const url = new URL(request.url)
  switch (url.searchParams.get('action')) {
    case 'posts': return json(await posts(url))
    case 'resources': return json(await resources())
    case 'guides': return json(await guides(url))
    case 'members': return json(await members())
    case 'leads': return json(await leads(url))
    case 'free-access': return json(await freeAccess())
    case 'analytics': return json(await analytics(url))
    default: throw new HttpError(404, 'Unknown action.')
  }
})

export const POST = handle(async (request) => {
  const user = await requireUser(request)
  await requireAdmin(user.id)
  const action = new URL(request.url).searchParams.get('action')
  const body = await readOptionalJson(request)
  switch (action) {
    case 'review': return json(await review(user, body))
    case 'resource': return json(await saveResource(body))
    case 'resource-delete': return json(await deleteRow('resources', body.id))
    case 'guide': return json(await saveGuide(body))
    case 'guide-delete': return json(await deleteRow('monthly_guides', body.id))
    case 'lead-status': return json(await leadStatus(body))
    case 'free-access-add': return json(await freeAccessAdd(user, body))
    case 'free-access-update': return json(await freeAccessUpdate(body))
    case 'free-access-remove': return json(await freeAccessRemove(body))
    default: throw new HttpError(404, 'Unknown action.')
  }
})

// CORS preflight from the Android app.
export const OPTIONS = preflight
