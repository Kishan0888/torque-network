/**
 * Mobile-app layout for the member dashboard (Android / iPhone app build only — the website
 * keeps <Shell> in DashboardApp.jsx). Native-style chrome instead of the website's ☰ sidebar:
 * a compact top bar, a bottom tab bar with a raised "Submit" button, a "More" sheet and
 * pull-to-refresh. All styles are scoped under .tn-app (app.css).
 */
import { useEffect, useRef, useState } from 'react'
import {
  ArrowUp, BarChart3, ChevronRight, CreditCard, FileText, Home as HomeIcon, ListChecks, LogOut,
  MoreHorizontal, PlaySquare, RefreshCw, Rows3, Shield, UserRound, X,
} from 'lucide-react'
import { Link, navigate } from '../lib/router'
import { supabase } from '../lib/supabase'
import { PLATFORM_LABEL, PLATFORM_FEATURES } from '../../shared/memberConfig.js'
import { useDash, WhatsAppButton } from './DashboardApp'
import './app.css'

const TITLES = {
  '/dashboard': 'Home',
  '/dashboard/submit': 'Submit your Post',
  '/dashboard/timeline': 'Member Posts',
  '/dashboard/posts': 'My posts',
  '/dashboard/analytics': 'Analytics',
  '/dashboard/resources': 'Growth Playbook',
  '/dashboard/guide': 'Monthly guide',
  '/dashboard/subscription': 'Subscription',
}

// Bottom tabs: [path, label, icon]; the middle one is the raised Submit button.
const TABS = [
  ['/dashboard', 'Home', HomeIcon],
  ['/dashboard/timeline', 'Posts', Rows3],
  ['/dashboard/submit', 'Submit', ArrowUp],
  ['/dashboard/analytics', 'Analytics', BarChart3],
]
// Pages reached from the "More" sheet (the More tab shows as active on them).
const MORE = [
  ['/dashboard/posts', 'My posts', ListChecks],
  ['/dashboard/resources', 'Growth Playbook', PlaySquare, 'playbook'],
  ['/dashboard/guide', 'Monthly guide', FileText, 'guide'],
  ['/dashboard/subscription', 'Subscription', CreditCard],
]

export default function AppShell({ path, children }) {
  const d = useDash()
  const [sheet, setSheet] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const initials = (d.user.name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  const more = MORE.filter(([, , , f]) => !f || PLATFORM_FEATURES[d.platform][f])
  const onMorePage = more.some(([to]) => to === path)

  // New page → start at the top, close the sheet.
  useEffect(() => { window.scrollTo(0, 0); setSheet(false) }, [path])

  // The sheet is a history entry, so the phone's Back button closes it (see appNative.js).
  useEffect(() => {
    const onPop = () => setSheet(Boolean(window.history.state?.tnSheet))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const openSheet = () => { window.history.pushState({ tnSheet: true }, ''); setSheet(true) }
  const closeSheet = () => { if (window.history.state?.tnSheet) window.history.back(); else setSheet(false) }
  // Links in the sheet replace its history entry, so Back from that page doesn't reopen it.
  const go = (to) => (e) => { e.preventDefault(); if (to === path) closeSheet(); else navigate(to, { replace: true }) }

  const pull = usePullToRefresh(() => { d.reload(); setRefreshKey((k) => k + 1) })

  async function signOut() {
    await supabase.auth.signOut({ scope: 'local' })
    navigate('/login', { replace: true })
  }

  return (
    <div className="tn-app">
      <header className="tn-app-bar">
        <div className="tn-app-bar-row">
          <img src="/logo-sm.png" alt="Torque Network" className="tn-app-logo" />
          <div className="tn-app-bar-right">
            {d.owned.length > 1 && (
              <div className="tn-app-seg" role="tablist" aria-label="Platform">
                {d.owned.map((p) => (
                  <button key={p} role="tab" aria-selected={d.platform === p} className={d.platform === p ? 'on' : ''} onClick={() => d.setPlatform(p)}>
                    {PLATFORM_LABEL[p]}
                  </button>
                ))}
              </div>
            )}
            <Link to="/account" className="tn-app-avatar" aria-label="Your account">{initials}</Link>
          </div>
        </div>
        <div className="tn-app-title">{TITLES[path] || 'Torque Network'}</div>
      </header>

      <div className="tn-app-pull" style={{ height: pull.offset, opacity: Math.min(1, pull.offset / 60) }} aria-hidden={!pull.offset}>
        <RefreshCw size={18} className={pull.refreshing ? 'spin' : ''} style={{ transform: `rotate(${pull.offset * 4}deg)` }} />
      </div>

      <main className="tn-app-main" key={`${path}:${refreshKey}`} {...pull.handlers}>{children}</main>

      <nav className="tn-tabbar" aria-label="Main">
        {TABS.map(([to, label, Icon]) => {
          const raised = to === '/dashboard/submit'
          return (
            <Link key={to} to={to} className={`tn-tab ${raised ? 'raised' : ''} ${path === to ? 'on' : ''}`} aria-current={path === to ? 'page' : undefined}>
              <span className="tn-tab-icon"><Icon size={raised ? 24 : 21} strokeWidth={path === to || raised ? 2.4 : 1.9} /></span>
              <span className="tn-tab-label">{label}</span>
            </Link>
          )
        })}
        <button type="button" className={`tn-tab ${onMorePage || sheet ? 'on' : ''}`} onClick={openSheet} aria-haspopup="dialog">
          <span className="tn-tab-icon"><MoreHorizontal size={21} strokeWidth={onMorePage ? 2.4 : 1.9} /></span>
          <span className="tn-tab-label">More</span>
        </button>
      </nav>

      {sheet && (
        <div className="tn-sheet-bg" onClick={closeSheet}>
          <div className="tn-sheet" role="dialog" aria-label="More" onClick={(e) => e.stopPropagation()}>
            <div className="tn-sheet-grip" />
            <div className="tn-sheet-me">
              <div className="tn-avatar">{initials}</div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="tn-sheet-name">{d.user.name}</div>
                <div className="tn-sheet-sub">{d.user.email}</div>
              </div>
              <button type="button" className="tn-sheet-x" aria-label="Close" onClick={closeSheet}><X size={20} /></button>
            </div>
            <div className="tn-sheet-list">
              {more.map(([to, label, Icon]) => (
                <Link key={to} to={to} onClick={go(to)} className={`tn-sheet-item ${path === to ? 'on' : ''}`}>
                  <Icon size={19} /> <span>{label}</span> <ChevronRight size={17} className="chev" />
                </Link>
              ))}
              <Link to="/account" onClick={go('/account')} className="tn-sheet-item"><UserRound size={19} /> <span>Account</span> <ChevronRight size={17} className="chev" /></Link>
              {d.isAdmin && <Link to="/admin" onClick={go('/admin')} className="tn-sheet-item"><Shield size={19} /> <span>Admin panel</span> <ChevronRight size={17} className="chev" /></Link>}
            </div>
            <WhatsAppButton className="tn-wa-btn tn-sheet-wa" />
            <button type="button" className="tn-sheet-logout" onClick={signOut}><LogOut size={17} /> Log out</button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Pull down at the top of the page to reload it (like native apps). */
function usePullToRefresh(onRefresh) {
  const [offset, setOffset] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const start = useRef(null)
  const MAX = 90
  const TRIGGER = 64

  const handlers = {
    onTouchStart: (e) => { start.current = window.scrollY <= 0 && !refreshing ? e.touches[0].clientY : null },
    onTouchMove: (e) => {
      if (start.current == null) return
      const dy = e.touches[0].clientY - start.current
      setOffset(dy > 0 ? Math.min(MAX, dy * 0.5) : 0)
    },
    onTouchEnd: () => {
      if (start.current == null) return
      start.current = null
      if (offset >= TRIGGER) {
        setRefreshing(true)
        setOffset(48)
        onRefresh()
        setTimeout(() => { setRefreshing(false); setOffset(0) }, 700)
      } else {
        setOffset(0)
      }
    },
  }
  return { offset, refreshing, handlers }
}
