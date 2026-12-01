/**
 * /admin — team panel: review posts, manage playbook videos, publish monthly
 * guides, view members. Access is enforced on the server (public.admins).
 */
import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link, navigate } from '../lib/router'
import { supabase } from '../lib/supabase'
import '../dashboard/dashboard.css'
import { DOMAINS, PLATFORMS, PLATFORM_LABEL, monthKey, youtubeId, postTitle, communityMessage, whatsappShareUrl } from '../../shared/memberConfig.js'

const TABS = [['leads', 'Leads'], ['review', 'Review posts'], ['resources', 'Resources'], ['members', 'Members'], ['analytics', 'Analytics'], ['free', 'Free access']]
const fmt = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '—')

function useApi(path) {
  const [state, setState] = useState({ data: null, error: '', loading: true })
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }))
    try { setState({ data: await apiFetch(path), error: '', loading: false }) } catch (e) { setState({ data: null, error: e.message, status: e.status, loading: false }) }
  }, [path])
  useEffect(() => { load() }, [load])
  return { ...state, reload: load }
}

export default function AdminApp() {
  const [tab, setTab] = useState('leads')
  async function signOut() {
    await supabase.auth.signOut({ scope: 'local' })
    navigate('/login', { replace: true })
  }
  const probe = useApi('/api/admin?action=posts&status=pending')
  if (probe.loading && !probe.data) return <div className="tn-dash"><div className="tn-main"><p className="tn-loading">Loading admin panel…</p></div></div>
  if (probe.error) {
    return (
      <div className="tn-dash"><div className="tn-main" style={{ maxWidth: 560, margin: '0 auto' }}>
        <div className="tn-notice error">{probe.status === 403 ? 'This page is for the Torque Network team only.' : probe.error}</div>
        <Link to="/dashboard" className="tn-btn">Back to dashboard</Link>
      </div></div>
    )
  }
  return (
    <div className="tn-dash">
      <div style={{ background: 'var(--navy)', padding: '12px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <img src="/logo-sm.png" alt="Torque Network" style={{ height: 48, margin: '-8px 0' }} />
          <span style={{ color: 'var(--gold)', fontWeight: 800, fontSize: 13, letterSpacing: '0.08em' }}>ADMIN</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <Link to="/dashboard" style={{ color: '#d9dee8', fontSize: 13 }}>← Member dashboard</Link>
          <button type="button" onClick={signOut} style={{ background: 'none', border: '1px solid rgba(255,255,255,0.25)', borderRadius: 8, padding: '6px 14px', color: '#d9dee8', fontSize: 13, cursor: 'pointer' }}>Log out</button>
        </div>
      </div>
      <div style={{ background: 'var(--paper)', minHeight: 'calc(100vh - 56px)' }}><div className="tn-main" style={{ maxWidth: 1180, margin: '0 auto', background: 'transparent' }}>
        <div className="tn-pills" role="tablist">
          {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} className={`tn-pill ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{label}</button>)}
        </div>
        {tab === 'review' && <Review />}
        {tab === 'resources' && <ResourcesAdmin />}
        {tab === 'guides' && <GuidesAdmin />}
        {tab === 'members' && <Members />}
        {tab === 'leads' && <Leads />}
        {tab === 'free' && <FreeAccess />}
        {tab === 'analytics' && <AdminAnalytics />}
      </div></div>
    </div>
  )
}

// ── Review posts ───────────────────────────────────────────────────────────
const COMMUNITY = { instagram: 'Instagram', linkedin: 'LinkedIn' }

/** "Ready to share" bar: posts approved in this session, one WhatsApp message per platform. */
function ShareQueue({ queue, onClear }) {
  const [copied, setCopied] = useState('')
  const groups = PLATFORMS.map((pf) => [pf, queue.filter((q) => q.platform === pf)]).filter(([, l]) => l.length)
  if (!groups.length) return null
  return (
    <div className="tn-card" style={{ marginBottom: 14, borderColor: '#25D36655', background: '#f2fbf5' }}>
      <h2 style={{ marginBottom: 4 }}>Ready to share in the WhatsApp communities</h2>
      <p className="tn-small" style={{ marginTop: 0 }}>Tap Share, then pick the {groups.map(([pf]) => COMMUNITY[pf]).join(' / ')} community (its Announcements group) in WhatsApp and send.</p>
      {groups.map(([pf, list]) => {
        const text = communityMessage(pf, list.map((q) => q.url), { sameMember: new Set(list.map((q) => q.user_id)).size === 1 })
        return (
          <div key={pf} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '8px 0', borderTop: '1px solid var(--line, #eee)' }}>
            <strong style={{ minWidth: 150 }}>{PLATFORM_LABEL[pf]}: {list.length} post{list.length === 1 ? '' : 's'}</strong>
            <a className="tn-btn small" style={{ background: '#25D366', color: '#fff', borderColor: '#25D366' }} href={whatsappShareUrl(text)} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
            <button type="button" className="tn-btn small" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(pf); setTimeout(() => setCopied(''), 2000) } catch { /* clipboard blocked */ } }}>{copied === pf ? 'Copied ✓' : 'Copy message'}</button>
            <button type="button" className="tn-link" onClick={() => onClear(pf)}>Done, clear</button>
          </div>
        )
      })}
    </div>
  )
}

function Review() {
  const [status, setStatus] = useState('pending')
  const [shareQueue, setShareQueue] = useState([])
  const [platform, setPlatform] = useState('')
  const { data, error, loading, reload } = useApi(`/api/admin?action=posts&status=${status}${platform ? `&platform=${platform}` : ''}`)
  const [notes, setNotes] = useState({})
  const [busy, setBusy] = useState(null)
  const [msg, setMsg] = useState(null)

  async function act(post, patch) {
    setBusy(post.id); setMsg(null)
    try {
      await apiFetch('/api/admin?action=review', { method: 'POST', body: { id: post.id, note: notes[post.id] ?? post.moderator_note ?? '', ...patch } })
      if (patch.status === 'approved') setShareQueue((q) => [...q.filter((x) => x.id !== post.id), post])
      await reload()
    } catch (e) { setMsg(e.message) } finally { setBusy(null) }
  }

  return (
    <>
      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <select className="tn-select" style={{ width: 'auto' }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">Pending review</option><option value="approved">Live</option><option value="rejected">Not approved</option>
        </select>
        <select className="tn-select" style={{ width: 'auto' }} value={platform} onChange={(e) => setPlatform(e.target.value)}>
          <option value="">All platforms</option>{PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}
        </select>
      </div>
      {(error || msg) && <div className="tn-notice error">{error || msg}</div>}
      <ShareQueue queue={shareQueue} onClear={(pf) => setShareQueue((q) => q.filter((x) => x.platform !== pf))} />
      {loading && !data ? <p className="tn-loading">Loading…</p> : data && (
        data.posts.length === 0 ? <div className="tn-card tn-empty">Nothing here. {status === 'pending' ? 'All caught up 🎉' : ''}</div> : (
          <div className="tn-grid">
            {data.posts.map((p) => (
              <div key={p.id} className="tn-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div className="tn-small"><strong style={{ color: 'var(--ink)' }}>{p.author || 'Member'}</strong> · {PLATFORM_LABEL[p.platform]} · {p.domain || '—'}{p.category ? ` · ${p.category}` : ''}{p.topic ? ` · ${p.topic}` : ''}</div>
                  <span className="tn-small">Submitted {fmt(p.created_at)}</span>
                </div>
                <p style={{ fontSize: 15, fontWeight: 700, margin: '6px 0' }}>{postTitle(p)}</p>
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="tn-link" style={{ wordBreak: 'break-all' }}>{p.url} ↗</a>
                <div style={{ display: 'flex', gap: 10, marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                  <input className="tn-input" style={{ flex: '1 1 260px' }} maxLength={300} placeholder="Note for the member (required to reject)"
                    value={notes[p.id] ?? p.moderator_note ?? ''} onChange={(e) => setNotes({ ...notes, [p.id]: e.target.value })} />
                  {p.status !== 'approved' && <button className="tn-btn gold small" disabled={busy === p.id} onClick={() => act(p, { status: 'approved' })}>Approve</button>}
                  {p.status !== 'rejected' && <button className="tn-btn small" disabled={busy === p.id} onClick={() => act(p, { status: 'rejected' })}>Reject</button>}
                  {p.status === 'approved' && (
                    <label className="tn-check" style={{ padding: 0 }}>
                      <input type="checkbox" checked={p.featured} disabled={busy === p.id} onChange={(e) => act(p, { featured: e.target.checked })} /> Spotlight on Home
                    </label>
                  )}
                  {p.status !== 'pending' && <button className="tn-link" disabled={busy === p.id} onClick={() => act(p, { note: notes[p.id] ?? p.moderator_note ?? '' })}>Save note</button>}
                  {p.status === 'approved' && (
                    <a className="tn-btn small" style={{ background: '#25D366', color: '#fff', borderColor: '#25D366' }} href={whatsappShareUrl(communityMessage(p.platform, [p.url]))} target="_blank" rel="noopener noreferrer"
                      title={`Opens WhatsApp with the message ready. Pick the ${COMMUNITY[p.platform]} community.`}>Share on WhatsApp</a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </>
  )
}

// ── Resources ──────────────────────────────────────────────────────────────
const EMPTY_RES = { id: null, platform: 'all', title: '', youtube_url: '', duration: '', sort_order: 0, published: true }
function ResourcesAdmin() {
  const { data, error, reload } = useApi('/api/admin?action=resources')
  const [form, setForm] = useState(EMPTY_RES)
  const [msg, setMsg] = useState(null)
  const set = (p) => setForm((f) => ({ ...f, ...p }))

  async function save(e) {
    e.preventDefault(); setMsg(null)
    try {
      await apiFetch('/api/admin?action=resource', { method: 'POST', body: form })
      setForm(EMPTY_RES); setMsg(['success', 'Saved.']); reload()
    } catch (err) { setMsg(['error', err.message]) }
  }
  async function remove(r) {
    if (!window.confirm(`Delete “${r.title}”?`)) return
    try { await apiFetch('/api/admin?action=resource-delete', { method: 'POST', body: { id: r.id } }); reload() } catch (err) { setMsg(['error', err.message]) }
  }

  return (
    <div className="tn-grid tn-grid-2-1" style={{ alignItems: 'start' }}>
      <div className="tn-card">
        <h2>Growth Playbook</h2>
        {error && <div className="tn-notice error">{error}</div>}
        {!data ? <p className="tn-loading">Loading…</p> : data.resources.length === 0 ? <p className="tn-small">No videos yet. Add the first one →</p> : (
          <div className="tn-table-wrap"><table className="tn-table">
            <thead><tr><th>#</th><th>Title</th><th>For</th><th>Length</th><th>Shown</th><th /></tr></thead>
            <tbody>{data.resources.map((r) => (
              <tr key={r.id}>
                <td>{r.sort_order}</td>
                <td>{r.pdf_file
                  ? <><span className="tn-badge neutral" style={{ marginRight: 6 }}>PDF</span><span style={{ fontWeight: 700 }}>{r.title}</span></>
                  : <a href={r.youtube_url} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', fontWeight: 700 }}>{r.title}</a>}</td>
                <td>{r.platform === 'all' ? 'Everyone' : PLATFORM_LABEL[r.platform]}</td>
                <td>{r.duration || '—'}</td>
                <td>{r.published ? 'Yes' : 'Hidden'}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="tn-link" onClick={() => setForm({ ...EMPTY_RES, ...r })}>Edit</button>{' · '}
                  <button className="tn-link" style={{ color: 'var(--red)' }} onClick={() => remove(r)}>Delete</button>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
      <form className="tn-card" onSubmit={save}>
        <h2>{form.pdf_file ? 'Edit PDF' : form.id ? 'Edit video' : 'Add a video'}</h2>
        {msg && <div className={`tn-notice ${msg[0]}`}>{msg[1]}</div>}
        <label className="tn-field"><span>Title</span><input className="tn-input" maxLength={120} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Build a profile that gets noticed" /></label>
        {form.pdf_file ? <p className="tn-small">PDF file: {form.pdf_file}. You can change its title, order and visibility.</p> : (
          <label className="tn-field"><span>YouTube link</span><input className="tn-input" value={form.youtube_url || ''} onChange={(e) => set({ youtube_url: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" />
            {form.youtube_url && !youtubeId(form.youtube_url) && <div className="tn-count over" style={{ textAlign: 'left' }}>Not a YouTube video link</div>}
          </label>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          <label className="tn-field"><span>For</span>
            <select className="tn-select" value={form.platform} onChange={(e) => set({ platform: e.target.value })}>
              <option value="all">Everyone</option>{PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}
            </select>
          </label>
          <label className="tn-field"><span>Length</span><input className="tn-input" maxLength={10} value={form.duration || ''} onChange={(e) => set({ duration: e.target.value })} placeholder="6:40" /></label>
          <label className="tn-field"><span>Order</span><input className="tn-input" type="number" value={form.sort_order} onChange={(e) => set({ sort_order: e.target.value })} /></label>
        </div>
        <label className="tn-check"><input type="checkbox" checked={form.published} onChange={(e) => set({ published: e.target.checked })} /> Show to members</label>
        <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
          <button className="tn-btn gold" type="submit">{form.id ? 'Save changes' : 'Add video'}</button>
          {form.id && <button className="tn-btn" type="button" onClick={() => setForm(EMPTY_RES)}>Cancel</button>}
        </div>
      </form>
    </div>
  )
}

// ── Monthly guides ─────────────────────────────────────────────────────────
const blankWeeks = () => [1, 2, 3, 4].map((n) => ({ week: `Week ${n}`, focus: '', suggested: '' }))
const emptyGuide = () => ({ id: null, platform: 'linkedin', domain: Object.keys(DOMAINS.linkedin)[0], month: monthKey().slice(0, 7), theme: '', weeks: blankWeeks(), also_inside: '', pdf_url: '', published: false })

function GuidesAdmin() {
  const { data, error, reload } = useApi('/api/admin?action=guides')
  const [form, setForm] = useState(emptyGuide)
  const [msg, setMsg] = useState(null)
  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const setWeek = (i, p) => setForm((f) => ({ ...f, weeks: f.weeks.map((w, j) => (j === i ? { ...w, ...p } : w)) }))

  async function save(e) {
    e.preventDefault(); setMsg(null)
    try {
      await apiFetch('/api/admin?action=guide', { method: 'POST', body: form })
      setMsg(['success', form.published ? 'Saved and published.' : 'Saved as draft.']); setForm(emptyGuide()); reload()
    } catch (err) { setMsg(['error', err.message]) }
  }
  function edit(g) {
    const weeks = [...(g.weeks || []), ...blankWeeks()].slice(0, Math.max(4, (g.weeks || []).length))
    setForm({ ...g, month: g.month.slice(0, 7), weeks, theme: g.theme || '', also_inside: g.also_inside || '', pdf_url: g.pdf_url || '' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  async function remove(g) {
    if (!window.confirm('Delete this guide?')) return
    try { await apiFetch('/api/admin?action=guide-delete', { method: 'POST', body: { id: g.id } }); reload() } catch (err) { setMsg(['error', err.message]) }
  }
  const copyTo = () => set({ id: null, published: false })

  return (
    <div className="tn-grid" style={{ gap: 18 }}>
      <form className="tn-card" onSubmit={save}>
        <h2>{form.id ? 'Edit guide' : 'New monthly guide'}</h2>
        {msg && <div className={`tn-notice ${msg[0]}`}>{msg[1]}</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
          <label className="tn-field"><span>Platform</span>
            <select className="tn-select" value={form.platform} onChange={(e) => set({ platform: e.target.value, domain: Object.keys(DOMAINS[e.target.value])[0] })}>
              {PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}
            </select>
          </label>
          <label className="tn-field"><span>Domain / niche</span>
            <select className="tn-select" value={form.domain} onChange={(e) => set({ domain: e.target.value })}>
              {Object.keys(DOMAINS[form.platform]).map((dmn) => <option key={dmn}>{dmn}</option>)}
            </select>
          </label>
          <label className="tn-field"><span>Month</span><input className="tn-input" type="month" value={form.month} onChange={(e) => set({ month: e.target.value })} /></label>
        </div>
        <label className="tn-field"><span>Theme of the month</span><input className="tn-input" maxLength={200} value={form.theme} onChange={(e) => set({ theme: e.target.value })} placeholder="Festive season campaigns and what they teach us" /></label>
        <div className="tn-field"><span>Weekly plan</span>
          {form.weeks.map((w, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 2fr', gap: 8, marginBottom: 8 }}>
              <input className="tn-input" value={w.week} maxLength={20} onChange={(e) => setWeek(i, { week: e.target.value })} />
              <input className="tn-input" placeholder="Focus" maxLength={60} value={w.focus || ''} onChange={(e) => setWeek(i, { focus: e.target.value })} />
              <input className="tn-input" placeholder="Suggested posts" maxLength={200} value={w.suggested || ''} onChange={(e) => setWeek(i, { suggested: e.target.value })} />
            </div>
          ))}
          {form.weeks.length < 6 && <button type="button" className="tn-link" onClick={() => set({ weeks: [...form.weeks, { week: `Week ${form.weeks.length + 1}`, focus: '', suggested: '' }] })}>+ Add week</button>}
        </div>
        <label className="tn-field"><span>Also inside (optional)</span><input className="tn-input" maxLength={300} value={form.also_inside} onChange={(e) => set({ also_inside: e.target.value })} placeholder="Hook templates · Hashtag guide · Best days to post · 5 example posts" /></label>
        <label className="tn-field"><span>PDF link (optional — otherwise members can print/save the on-screen guide)</span><input className="tn-input" value={form.pdf_url} onChange={(e) => set({ pdf_url: e.target.value })} placeholder="https://…/november-marketing.pdf" /></label>
        <label className="tn-check"><input type="checkbox" checked={form.published} onChange={(e) => set({ published: e.target.checked })} /> Published (visible to members of this domain)</label>
        <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
          <button className="tn-btn gold" type="submit">{form.id ? 'Save changes' : 'Save guide'}</button>
          {form.id && <button className="tn-btn" type="button" onClick={copyTo}>Use as template for another domain/month</button>}
          {form.id && <button className="tn-btn" type="button" onClick={() => setForm(emptyGuide())}>Cancel</button>}
        </div>
      </form>
      <div className="tn-card">
        <h2>All guides</h2>
        {error && <div className="tn-notice error">{error}</div>}
        {!data ? <p className="tn-loading">Loading…</p> : data.guides.length === 0 ? <p className="tn-small">No guides yet.</p> : (
          <div className="tn-table-wrap"><table className="tn-table">
            <thead><tr><th>Month</th><th>Platform</th><th>Domain</th><th>Theme</th><th>Status</th><th /></tr></thead>
            <tbody>{data.guides.map((g) => (
              <tr key={g.id}>
                <td style={{ whiteSpace: 'nowrap' }}>{g.month.slice(0, 7)}</td><td>{PLATFORM_LABEL[g.platform]}</td><td>{g.domain}</td>
                <td className="tn-small">{g.theme || '—'}</td>
                <td><span className={`tn-badge ${g.published ? 'live' : 'neutral'}`}>{g.published ? 'Published' : 'Draft'}</span></td>
                <td style={{ whiteSpace: 'nowrap' }}><button className="tn-link" onClick={() => edit(g)}>Edit</button>{' · '}<button className="tn-link" style={{ color: 'var(--red)' }} onClick={() => remove(g)}>Delete</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </div>
  )
}

// ── Leads (landing-page form) ─────────────────────────────────────────────
const LEAD_STATUS = [['new', 'New'], ['contacted', 'Contacted'], ['converted', 'Converted'], ['not_interested', 'Not interested']]
const payStage = (l) => (l.paid_at ? ['active', 'Paid'] : l.checkout_started_at ? ['pending', 'Reached payment'] : ['neutral', 'Form only'])

function Leads() {
  const [status, setStatus] = useState('')
  const { data, error, reload } = useApi(`/api/admin?action=leads${status ? `&status=${status}` : ''}`)
  const [msg, setMsg] = useState(null)
  async function setLeadStatus(lead, next) {
    try { await apiFetch('/api/admin?action=lead-status', { method: 'POST', body: { id: lead.id, status: next } }); reload() } catch (e) { setMsg(e.message) }
  }
  function downloadCsv() {
    const cols = ['created_at', 'name', 'phone', 'email', 'industry', 'experience', 'profile_url', 'payment', 'paid_at', 'status', 'platform', 'page', 'utm_source', 'utm_medium', 'utm_campaign']
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const csv = [cols.join(','), ...data.leads.map((l) => cols.map((c) => esc(c === 'payment' ? payStage(l)[1] : (c === 'created_at' || c === 'paid_at') && l[c] ? new Date(l[c]).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : l[c])).join(','))].join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }))
    a.download = `torque-leads-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
  }
  return (
    <div className="tn-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 10, alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Landing page leads {data && <span className="tn-small">({data.leads.length})</span>}</h2>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <select className="tn-select" style={{ width: 'auto' }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>{LEAD_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <button className="tn-btn small" disabled={!data?.leads.length} onClick={downloadCsv}>Download CSV</button>
        </div>
      </div>
      {(error || msg) && <div className="tn-notice error">{error || msg}</div>}
      {!data ? <p className="tn-loading">Loading…</p> : data.leads.length === 0 ? <p className="tn-small">No leads yet. They appear here as soon as someone submits the form on torquenetwork.in/landing-linkedin.</p> : (
        <div className="tn-table-wrap"><table className="tn-table">
          <thead><tr><th>When</th><th>Name</th><th>Contact</th><th>Industry</th><th>Source</th><th>Payment</th><th>Status</th></tr></thead>
          <tbody>{data.leads.map((l) => (
            <tr key={l.id}>
              <td className="tn-small" style={{ whiteSpace: 'nowrap' }}>{fmt(l.created_at)}</td>
              <td><div style={{ fontWeight: 700 }}>{l.name}</div>{l.profile_url && <a href={l.profile_url} target="_blank" rel="noopener noreferrer" className="tn-link" style={{ fontSize: 12 }}>LinkedIn ↗</a>}</td>
              <td className="tn-small">
                <a href={`https://wa.me/${l.phone.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" className="tn-link" style={{ fontSize: 12 }}>{l.phone}</a>
                {l.email && <div><a href={`mailto:${l.email}`} style={{ color: 'inherit' }}>{l.email}</a></div>}
              </td>
              <td className="tn-small">{l.industry || '—'}{l.experience ? ` · ${l.experience}` : ''}</td>
              <td className="tn-small">{[l.utm_source, l.utm_campaign].filter(Boolean).join(' / ') || l.page || '—'}</td>
              <td><span className={`tn-badge ${payStage(l)[0]}`} style={{ whiteSpace: 'nowrap' }}>{payStage(l)[1]}</span></td>
              <td>
                <select className="tn-select" style={{ width: 'auto', padding: '6px 8px', fontSize: 12 }} value={l.status} onChange={(e) => setLeadStatus(l, e.target.value)}>
                  {LEAD_STATUS.map(([k, lab]) => <option key={k} value={k}>{lab}</option>)}
                </select>
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  )
}

// ── Analytics ──────────────────────────────────────────────────────────────
const ACTIVITY_FILTERS = [
  ['all', 'Everyone', () => true],
  ['engaging', 'Engaging (1+ engaged)', (r) => r.engaged > 0],
  ['never', 'Not engaging (0 engaged)', (r) => r.engaged === 0],
  ['pending', 'Has posts to engage', (r) => r.not_engaged > 0],
  ['posting', 'Uploaded posts', (r) => r.uploaded > 0],
  ['no-posts', 'No posts uploaded', (r) => r.uploaded === 0],
]
const SORTS = {
  name: (r) => (r.name || r.email || '').toLowerCase(),
  uploaded: (r) => r.uploaded,
  engaged: (r) => r.engaged,
  not_engaged: (r) => r.not_engaged,
  received: (r) => r.received,
}

function AdminAnalytics() {
  const [period, setPeriod] = useState('all')
  const { data, error, loading } = useApi(`/api/admin?action=analytics&period=${period}`)
  const [platform, setPlatform] = useState('all')
  const [access, setAccess] = useState('all')
  const [activity, setActivity] = useState('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState(['engaged', 'desc'])

  const all = data?.rows || []
  const actFn = ACTIVITY_FILTERS.find(([k]) => k === activity)[2]
  const rows = all
    .filter((r) => platform === 'all' || r.platform === platform)
    .filter((r) => access === 'all' || r.access === access)
    .filter(actFn)
    .filter((r) => !q || `${r.name || ''} ${r.email || ''} ${r.domain || ''}`.toLowerCase().includes(q.toLowerCase().trim()))
    .sort((a, b) => {
      const [k, dir] = sort
      const x = SORTS[k](a), y = SORTS[k](b)
      return (x < y ? -1 : x > y ? 1 : 0) * (dir === 'asc' ? 1 : -1)
    })
  const sum = (k) => rows.reduce((n, r) => n + r[k], 0)
  const onPlatform = (pf) => all.filter((r) => r.platform === pf).length

  const head = (k, label) => {
    const on = sort[0] === k
    return (
      <th aria-sort={on ? (sort[1] === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button type="button" className="tn-link" style={{ font: 'inherit', color: 'inherit', textTransform: 'inherit', letterSpacing: 'inherit' }}
          onClick={() => setSort([k, on && sort[1] === 'desc' ? 'asc' : 'desc'])}>
          {label} {on ? (sort[1] === 'desc' ? '↓' : '↑') : ''}
        </button>
      </th>
    )
  }

  function downloadCsv() {
    const cols = ['name', 'email', 'platform', 'domain', 'access', 'uploaded', 'uploaded_approved', 'engaged', 'not_engaged', 'received', 'received_from', 'last_engaged_at', 'joined']
    const esc = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
    const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc((c === 'last_engaged_at' || c === 'joined') && r[c] ? new Date(r[c]).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : r[c])).join(','))].join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }))
    a.download = `torque-analytics-${platform}-${period === 'all' ? 'all-time' : `last-${period}-days`}-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
  }

  const PERIOD_LABEL = { all: 'all time', 30: 'last 30 days', 7: 'last 7 days' }
  return (
    <>
      <div className="tn-card" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="tn-pills" role="tablist" aria-label="Platform" style={{ margin: 0 }}>
            {[['all', `All (${all.length})`], ...PLATFORMS.map((pf) => [pf, `${PLATFORM_LABEL[pf]} (${onPlatform(pf)})`])].map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={platform === k} className={`tn-pill ${platform === k ? 'on' : ''}`} onClick={() => setPlatform(k)}>{label}</button>
            ))}
          </div>
          <select className="tn-select" style={{ width: 'auto' }} value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Period">
            <option value="all">All time</option><option value="30">Last 30 days</option><option value="7">Last 7 days</option>
          </select>
          <select className="tn-select" style={{ width: 'auto' }} value={access} onChange={(e) => setAccess(e.target.value)} aria-label="Membership">
            <option value="all">Paid &amp; free</option><option value="paid">Paid members</option><option value="free">Free access</option><option value="none">No active plan</option>
          </select>
          <select className="tn-select" style={{ width: 'auto' }} value={activity} onChange={(e) => setActivity(e.target.value)} aria-label="Activity">
            {ACTIVITY_FILTERS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <input className="tn-input" style={{ width: 220, marginLeft: 'auto' }} placeholder="Search name, email, domain" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="tn-btn small" disabled={!rows.length} onClick={downloadCsv}>Download CSV</button>
        </div>
      </div>

      {error && <div className="tn-notice error">{error}</div>}
      {loading && !data ? <p className="tn-loading">Loading…</p> : data && (
        <>
          <div className="tn-grid tn-grid-4" style={{ marginBottom: 14 }}>
            {[
              ['Posts uploaded', sum('uploaded')],
              ['Posts engaged', sum('engaged')],
              ['Posts not engaged', sum('not_engaged')],
              ['Engagement received', sum('received')],
            ].map(([label, n]) => (
              <div key={label} className="tn-card" style={{ margin: 0 }}>
                <div className="tn-small" style={{ textTransform: 'uppercase', letterSpacing: '.05em' }}>{label}</div>
                <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>{n.toLocaleString('en-IN')}</div>
                <div className="tn-small">{rows.length} member{rows.length === 1 ? '' : 's'} · {PERIOD_LABEL[period]}</div>
              </div>
            ))}
          </div>

          <div className="tn-card">
            {rows.length === 0 ? <p className="tn-small">No members match these filters.</p> : (
              <div className="tn-table-wrap"><table className="tn-table">
                <thead><tr>
                  {head('name', 'Member')}<th>Platform</th>
                  {head('uploaded', 'Posts uploaded')}{head('engaged', 'Engaged')}{head('not_engaged', 'Not engaged')}{head('received', 'Engagement received')}
                  <th>Last engaged</th>
                </tr></thead>
                <tbody>{rows.map((r) => (
                  <tr key={`${r.user_id}-${r.platform}`}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{r.name || '—'}</div>
                      <div className="tn-small">{r.email}</div>
                      {r.domain && <div className="tn-small">{r.domain}</div>}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {PLATFORM_LABEL[r.platform]}
                      <div><span className={`tn-badge ${r.access === 'none' ? 'neutral' : 'active'}`}>{r.access === 'free' ? 'Free' : r.access === 'paid' ? 'Paid' : 'No plan'}</span></div>
                    </td>
                    <td><strong>{r.uploaded}</strong>{r.uploaded > 0 && <div className="tn-small">{r.uploaded_approved} approved</div>}</td>
                    <td><strong style={{ color: r.engaged ? '#14875f' : undefined }}>{r.engaged}</strong></td>
                    <td><strong style={{ color: r.not_engaged ? '#b42318' : undefined }}>{r.not_engaged}</strong></td>
                    <td><strong>{r.received}</strong>{r.received > 0 && <div className="tn-small">from {r.received_from} member{r.received_from === 1 ? '' : 's'}</div>}</td>
                    <td className="tn-small" style={{ whiteSpace: 'nowrap' }}>{fmt(r.last_engaged_at)}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
            <p className="tn-small" style={{ marginBottom: 0, marginTop: 12 }}>
              Engaged = posts the member marked “engaged” in Member Posts. Not engaged = other members’ approved posts (since this member joined) they haven’t marked yet.
              Engagement received = how many times others marked this member’s posts as engaged.
            </p>
          </div>
        </>
      )}
    </>
  )
}

// ── Free access ────────────────────────────────────────────────────────────
const ACCOUNT_STATE = { active: ['active', 'Signed up'], unconfirmed: ['pending', 'Email not confirmed'], not_signed_up: ['neutral', 'Not signed up yet'] }
const dateOnly = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : 'No end date')

function FreeAccess() {
  const { data, error, reload } = useApi('/api/admin?action=free-access')
  const [form, setForm] = useState({ emails: '', product: 'linkedin', expires_at: '', note: '' })
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  async function add(e) {
    e.preventDefault()
    setBusy(true); setMsg(null)
    try {
      const r = await apiFetch('/api/admin?action=free-access-add', { method: 'POST', body: { ...form, expires_at: form.expires_at || null } })
      setMsg(['success', `${r.added} email${r.added === 1 ? '' : 's'} now have free ${PLATFORM_LABEL[form.product]} access.`])
      set({ emails: '' }); reload()
    } catch (err) { setMsg(['error', err.message]) } finally { setBusy(false) }
  }
  async function act(action, row, extra = {}) {
    if (action === 'free-access-remove' && !window.confirm(`Remove free ${PLATFORM_LABEL[row.product]} access for ${row.email}?`)) return
    try { await apiFetch(`/api/admin?action=${action}`, { method: 'POST', body: { email: row.email, product: row.product, ...extra } }); reload() } catch (err) { setMsg(['error', err.message]) }
  }
  async function loadFile(file) {
    if (!file) return
    const text = await file.text()
    set({ emails: (form.emails ? form.emails + '\n' : '') + text })
  }

  const rows = (data?.access || []).filter((r) => !q || r.email.includes(q.toLowerCase().trim()))
  const signedUp = (data?.access || []).filter((r) => r.account === 'active').length

  return (
    <>
      <form className="tn-card" onSubmit={add} style={{ marginBottom: 14 }}>
        <h2>Give free access</h2>
        <p className="tn-small" style={{ marginTop: -4 }}>
          Paste emails (any format: one per line, comma-separated, or a whole CSV) or upload the CSV file. When someone signs up and confirms one of these emails,
          they go straight to the member dashboard with no payment.
        </p>
        <textarea className="tn-input" rows={5} value={form.emails} onChange={(e) => set({ emails: e.target.value })} placeholder={'priya@example.com\nrohan@example.com'} style={{ fontFamily: 'inherit' }} />
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 10 }}>
          <label className="tn-small" style={{ display: 'grid', gap: 4 }}>Upload CSV
            <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={(e) => loadFile(e.target.files?.[0])} />
          </label>
          <label className="tn-small" style={{ display: 'grid', gap: 4 }}>Product
            <select className="tn-select" style={{ width: 'auto' }} value={form.product} onChange={(e) => set({ product: e.target.value })}>
              {PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}
            </select>
          </label>
          <label className="tn-small" style={{ display: 'grid', gap: 4 }}>Free until (optional)
            <input className="tn-input" type="date" value={form.expires_at} onChange={(e) => set({ expires_at: e.target.value })} style={{ width: 'auto' }} />
          </label>
          <label className="tn-small" style={{ display: 'grid', gap: 4, flex: '1 1 200px' }}>Note (optional)
            <input className="tn-input" value={form.note} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. Meta lead ad, Nov 2026" maxLength={200} />
          </label>
          <button className="tn-btn gold" disabled={busy || !form.emails.trim()}>{busy ? 'Saving…' : 'Give free access'}</button>
        </div>
        {msg && <div className={`tn-notice ${msg[0]}`} style={{ marginTop: 12, marginBottom: 0 }}>{msg[1]}</div>}
      </form>

      <div className="tn-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 10, alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Free access list {data && <span className="tn-small">({data.access.length} · {signedUp} signed up)</span>}</h2>
          <input className="tn-input" style={{ width: 240 }} placeholder="Search email" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {error && <div className="tn-notice error">{error}</div>}
        {!data ? <p className="tn-loading">Loading…</p> : rows.length === 0 ? <p className="tn-small">No one on the list yet.</p> : (
          <div className="tn-table-wrap"><table className="tn-table">
            <thead><tr><th>Email</th><th>Product</th><th>Free until</th><th>Account</th><th>Note</th><th></th></tr></thead>
            <tbody>{rows.map((r) => {
              const [tone, label] = ACCOUNT_STATE[r.account] || ['neutral', r.account]
              return (
                <tr key={`${r.email}-${r.product}`}>
                  <td style={{ fontWeight: 600 }}>{r.email}</td>
                  <td>{PLATFORM_LABEL[r.product]}</td>
                  <td className="tn-small" style={{ whiteSpace: 'nowrap' }}>
                    {r.expired ? <span className="tn-badge failed">Ended {dateOnly(r.expires_at)}</span> : dateOnly(r.expires_at)}
                    <div><input type="date" aria-label={`Change end date for ${r.email}`} className="tn-input" style={{ padding: '4px 6px', fontSize: 12, width: 'auto', marginTop: 4 }}
                      value={r.expires_at ? new Date(r.expires_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : ''}
                      onChange={(e) => act('free-access-update', r, { expires_at: e.target.value || null })} /></div>
                  </td>
                  <td><span className={`tn-badge ${tone}`} style={{ whiteSpace: 'nowrap' }}>{label}</span>{r.last_sign_in_at && <div className="tn-small">Last login {fmt(r.last_sign_in_at)}</div>}</td>
                  <td className="tn-small">{r.note || r.source || '—'}</td>
                  <td><button type="button" className="tn-link" style={{ color: '#b42318' }} onClick={() => act('free-access-remove', r)}>Remove</button></td>
                </tr>
              )
            })}</tbody>
          </table></div>
        )}
      </div>
    </>
  )
}

// ── Members ────────────────────────────────────────────────────────────────
function Members() {
  const { data, error } = useApi('/api/admin?action=members')
  const [q, setQ] = useState('')
  const [plan, setPlan] = useState('all')
  const PLAN_FILTERS = [
    ['all', 'All', () => true],
    ['instagram', 'Instagram', (m) => m.instagram],
    ['linkedin', 'LinkedIn', (m) => m.linkedin],
    ['none', 'No plan', (m) => !m.instagram && !m.linkedin],
  ]
  const all = data?.members || []
  const byPlan = PLAN_FILTERS.find(([k]) => k === plan)[2]
  const rows = all.filter(byPlan).filter((m) => !q || `${m.name} ${m.email} ${m.phone}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="tn-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
        <h2 style={{ margin: 0 }}>Members {data && <span className="tn-small">({data.members.filter((m) => m.linkedin || m.instagram).length} active of {data.members.length} accounts)</span>}</h2>
        <input className="tn-input" style={{ maxWidth: 260 }} placeholder="Search name, email, phone" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {data && (
        <div className="tn-pills" role="tablist" aria-label="Filter by plan" style={{ marginBottom: 12 }}>
          {PLAN_FILTERS.map(([k, label, fn]) => (
            <button key={k} type="button" role="tab" aria-selected={plan === k} className={`tn-pill ${plan === k ? 'on' : ''}`} onClick={() => setPlan(k)}>
              {label} ({all.filter(fn).length})
            </button>
          ))}
        </div>
      )}
      {error && <div className="tn-notice error">{error}</div>}
      {!data ? <p className="tn-loading">Loading…</p> : (
        <div className="tn-table-wrap"><table className="tn-table">
          <thead><tr><th>Member</th><th>Plans</th><th>Setup</th><th>WhatsApp</th><th>Joined</th></tr></thead>
          <tbody>{rows.map((m) => (
            <tr key={m.id}>
              <td><div style={{ fontWeight: 700 }}>{m.name || '—'}</div><div className="tn-small">{m.email}{m.phone ? ` · ${m.phone}` : ''}</div></td>
              <td>
                {m.linkedin && <span className="tn-badge active" style={{ marginRight: 4 }}>LinkedIn{m.free?.linkedin ? ' · Free' : ''}</span>}
                {m.instagram && <span className="tn-badge active">Instagram{m.free?.instagram ? ' · Free' : ''}</span>}
                {!m.linkedin && !m.instagram && <span className="tn-badge neutral">None</span>}
              </td>
              <td className="tn-small">{m.platforms.length === 0 ? '—' : m.platforms.map((p) => (
                <div key={p.platform}>{PLATFORM_LABEL[p.platform]}: {p.domain || '—'}{p.onboarded_at ? ' ✓' : ' (in progress)'}
                  {p.profile_url && <> · {p.platform === 'linkedin' ? <a href={p.profile_url} target="_blank" rel="noopener noreferrer" className="tn-link" style={{ fontSize: 12 }}>profile</a> : p.profile_url}</>}
                </div>
              ))}</td>
              <td className="tn-small">{m.whatsapp_joined_at ? 'Joined' : '—'}</td>
              <td className="tn-small" style={{ whiteSpace: 'nowrap' }}>{new Date(m.joined).toLocaleDateString('en-IN')}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  )
}
