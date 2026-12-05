/**
 * App version of AuthShell: full-screen, no floating web card. Signed-in pages (Account)
 * get a top bar with a back button to the dashboard instead of the website's logo link.
 */
export default function AppAuthShell({ title, subtitle, children }) {
  const signedInPage = typeof window !== 'undefined' && window.location.pathname.startsWith('/account')
  return (
    <div style={{ minHeight: '100vh', background: '#050816', color: '#fff', WebkitTapHighlightColor: 'transparent' }}>
      {signedInPage ? (
        <header style={{
          position: 'sticky', top: 0, zIndex: 10, display: 'flex', alignItems: 'center', gap: 6,
          padding: 'calc(env(safe-area-inset-top, 0px) + 10px) 10px 10px', background: 'rgba(5,8,22,0.92)',
          backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', borderBottom: '1px solid rgba(255,255,255,0.07)',
        }}>
          <button type="button" aria-label="Back to dashboard" onClick={() => { window.history.length > 1 ? window.history.back() : (window.location.href = '/dashboard') }}
            style={{ background: 'none', border: 'none', color: '#fff', padding: 8, display: 'flex', fontSize: 26, lineHeight: 1 }}>‹</button>
          <span style={{ fontSize: 17, fontWeight: 700 }}>{title || 'Account'}</span>
        </header>
      ) : (
        <div style={{ padding: 'calc(env(safe-area-inset-top, 0px) + 48px) 0 8px', display: 'flex', justifyContent: 'center' }}>
          <img src="/logo-sm.png" alt="Torque Network" style={{ height: 64, width: 'auto', filter: 'drop-shadow(0 0 12px rgba(59,130,246,.45))' }} />
        </div>
      )}
      <main style={{ padding: signedInPage ? '18px 18px 40px' : '20px 22px calc(env(safe-area-inset-bottom, 0px) + 40px)' }}>
        {!signedInPage && title && <h1 style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 6 }}>{title}</h1>}
        {subtitle && <p style={{ fontSize: 14, color: '#94A3B8', lineHeight: 1.6, marginBottom: 24 }}>{subtitle}</p>}
        {children}
      </main>
    </div>
  )
}

