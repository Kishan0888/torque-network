// Android app support: CORS for the app's origin only, and in-account deletion.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const state = { user: { id: 'u1', email: 'a@b.c' }, subs: [], admin: false, deleted: [], cancelFails: false, cancelled: [] }

vi.mock('../api/_lib/auth.js', () => ({
  requireUser: async () => state.user,
  isEntitled: async () => false,
}))
vi.mock('../api/_lib/members.js', () => ({ isAdmin: async () => state.admin, complimentary: async () => ({}) }))
vi.mock('../api/_lib/razorpay.js', () => ({
  razorpay: {
    cancelSubscription: async (id, atEnd) => {
      if (state.cancelFails) throw new Error('rzp down')
      state.cancelled.push([id, atEnd])
    },
  },
}))
vi.mock('../api/_lib/supabaseAdmin.js', () => ({
  supabaseAdmin: () => ({
    from: () => {
      const q = { select: () => q, eq: () => q, in: () => Promise.resolve({ data: state.subs, error: null }) }
      return q
    },
    auth: { admin: { deleteUser: async (id) => { state.deleted.push(id); return { error: null } } } },
  }),
}))

const { POST, OPTIONS } = await import('../api/subscriptions/me.js')

const req = (body, origin) => new Request('https://torquenetwork.in/api/subscriptions/me', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) },
  body: JSON.stringify(body),
})

beforeEach(() => Object.assign(state, { subs: [], admin: false, deleted: [], cancelFails: false, cancelled: [] }))

describe('delete-account', () => {
  it('needs the DELETE confirmation', async () => {
    const res = await POST(req({ action: 'delete-account' }))
    expect(res.status).toBe(400)
    expect(state.deleted).toEqual([])
  })

  it('cancels running subscriptions immediately, then deletes the user', async () => {
    state.subs = [{ razorpay_subscription_id: 'sub_1', status: 'active' }]
    const res = await POST(req({ action: 'delete-account', confirm: 'DELETE' }))
    expect(res.status).toBe(200)
    expect(state.cancelled).toEqual([['sub_1', false]])
    expect(state.deleted).toEqual(['u1'])
  })

  it('keeps the account when the payment cancellation fails', async () => {
    state.subs = [{ razorpay_subscription_id: 'sub_1', status: 'active' }]
    state.cancelFails = true
    const res = await POST(req({ action: 'delete-account', confirm: 'DELETE' }))
    expect(res.status).toBe(502)
    expect(state.deleted).toEqual([])
  })

  it('refuses admin accounts', async () => {
    state.admin = true
    const res = await POST(req({ action: 'delete-account', confirm: 'DELETE' }))
    expect(res.status).toBe(403)
    expect(state.deleted).toEqual([])
  })
})

describe('CORS for the Android app', () => {
  it('adds CORS headers only for the app origin', async () => {
    const app = await POST(req({ action: 'nope' }, 'https://localhost'))
    expect(app.headers.get('access-control-allow-origin')).toBe('https://localhost')
    const other = await POST(req({ action: 'nope' }, 'https://evil.example'))
    expect(other.headers.get('access-control-allow-origin')).toBeNull()
    const site = await POST(req({ action: 'nope' }))
    expect(site.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('answers the preflight for the app origin and refuses others', async () => {
    const ok = await OPTIONS(new Request('https://torquenetwork.in/api/subscriptions/me', { method: 'OPTIONS', headers: { Origin: 'https://localhost' } }))
    expect(ok.status).toBe(204)
    expect(ok.headers.get('access-control-allow-headers')).toContain('Authorization')
    const bad = await OPTIONS(new Request('https://torquenetwork.in/api/subscriptions/me', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }))
    expect(bad.status).toBe(403)
  })
})
