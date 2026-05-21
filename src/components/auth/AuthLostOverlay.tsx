import { useState } from 'react'
import { useAuthStore } from '../../store/authStore'
import { getActiveEnv } from '../../services/auth'

/**
 * Modal that mounts when `status === 'lost'` — i.e. the http layer's 401
 * refresh path gave up. We deliberately do NOT remount the LoginScreen
 * here: the QA validator's panels stay mounted underneath so the engineer
 * doesn't lose any in-flight session state (received events, checklist
 * progress, flag notes).
 *
 * The env selection is locked. A lost session always re-authenticates
 * against the env it was originally bound to — switching to a different
 * env mid-session would invalidate everything in the feed below the modal.
 * The engineer needs an explicit Logout to switch envs.
 */
export function AuthLostOverlay() {
  const status = useAuthStore(s => s.status)
  const login = useAuthStore(s => s.login)
  const loading = useAuthStore(s => s.loading)
  const storeError = useAuthStore(s => s.error)
  const logout = useAuthStore(s => s.logout)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mfa, setMfa] = useState('')

  if (status !== 'lost') return null

  // The env the previous session was bound to. Captured from auth.ts memory;
  // outlives the auth state being marked lost because we don't call logout()
  // when transitioning to 'lost' — see authStore.markAuthLost comments.
  const lockedEnv = getActiveEnv()
  if (!lockedEnv) {
    // Defensive: if we somehow ended up in 'lost' with no env, treat it as a
    // full logout. Should be impossible based on markAuthLost guards, but
    // never want this overlay to be unresolvable.
    logout()
    return null
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    await login({
      email: email.trim(),
      password,
      mfa: mfa.trim() ? mfa.trim() : undefined,
      env: lockedEnv,
    })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-lost-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: '100%',
          maxWidth: 420,
          padding: 24,
          borderRadius: 14,
          backgroundColor: '#ffffff',
          boxShadow: '0 20px 60px rgba(15, 23, 42, 0.3)',
        }}
      >
        <h2 id="auth-lost-title" style={{
          fontSize: 18,
          fontWeight: 800,
          margin: 0,
          marginBottom: 4,
        }}>
          Your session expired
        </h2>
        <p style={{
          color: '#64748b',
          fontSize: 13,
          marginTop: 0,
          marginBottom: 16,
          lineHeight: 1.5,
        }}>
          Sign in again to resume polling against{' '}
          <strong style={{ color: lockedEnv === 'dev' ? '#dc2626' : '#16a34a' }}>
            {lockedEnv === 'dev' ? 'Development' : 'Production'}
          </strong>
          . Your QA session data has been preserved.
        </p>

        <label style={fieldLabel}>Email</label>
        <input
          type="email"
          autoComplete="username"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
          autoFocus
          style={fieldInput}
        />

        <label style={fieldLabel}>Password</label>
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
          style={fieldInput}
        />

        <label style={fieldLabel}>
          MFA code
          <span style={{ color: '#94a3b8', fontWeight: 500, marginLeft: 6 }}>
            (if required)
          </span>
        </label>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={mfa}
          onChange={e => setMfa(e.target.value)}
          placeholder="123456"
          style={fieldInput}
        />

        {storeError && (
          <div style={{
            marginTop: 4,
            marginBottom: 12,
            color: '#dc2626',
            fontSize: 13,
            wordBreak: 'break-word',
          }}>
            {storeError}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button
            type="button"
            onClick={logout}
            style={{
              flex: 0,
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid #e5e7eb',
              background: '#ffffff',
              color: '#475569',
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Sign out
          </button>
          <button
            type="submit"
            disabled={loading}
            style={{
              flex: 1,
              padding: '10px 14px',
              borderRadius: 10,
              border: 'none',
              background: loading ? '#94a3b8' : '#111827',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: 14,
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            {loading ? 'Signing in…' : 'Resume session'}
          </button>
        </div>
      </form>
    </div>
  )
}

const fieldLabel: React.CSSProperties = {
  display: 'block',
  fontSize: 12,
  fontWeight: 600,
  color: '#475569',
  marginBottom: 6,
  marginTop: 12,
}

const fieldInput: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  border: '1px solid #cbd5e1',
  borderRadius: 8,
  fontSize: 14,
  outline: 'none',
  boxSizing: 'border-box',
}
