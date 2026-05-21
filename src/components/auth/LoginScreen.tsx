import { useState } from 'react'
import { useAuthStore } from '../../store/authStore'
import {
  isEnvironmentConfigured,
  getEnvironmentBaseUrl,
  setEnvironmentBaseUrl,
  type Environment,
} from '../../services/environment'

/**
 * Full-page sign-in card. Gates the entire QA validator: until the engineer
 * authenticates against either Dev or Prod, none of the inner panels mount.
 *
 * The env toggle is co-located with the credentials on purpose — under the
 * new auth model, the env you log into IS the env you operate in. There's no
 * separate runtime env switcher; switching means logging out and signing
 * back in. This eliminates the previous footgun where the env chip and the
 * actual API base could drift apart.
 */
export function LoginScreen() {
  const login = useAuthStore(s => s.login)
  const loading = useAuthStore(s => s.loading)
  const storeError = useAuthStore(s => s.error)
  const clearError = useAuthStore(s => s.clearError)

  // Remember the engineer's last env choice so they don't have to re-pick
  // every login. Not a credential — fine to persist to localStorage.
  const [env, setEnv] = useState<Environment>(() => {
    if (typeof window === 'undefined') return 'prod'
    const saved = window.localStorage.getItem('satori-qa.selectedEnvironment')
    return saved === 'dev' || saved === 'prod' ? saved : 'prod'
  })
  // The URL for the currently-selected env. Initialized from localStorage
  // (or the build-time env-var fallback), edited inline, persisted back to
  // localStorage on every change. This is the per-machine setup that keeps
  // the public bundle free of infrastructure URLs.
  const [endpointUrl, setEndpointUrl] = useState(() => getEnvironmentBaseUrl(env))

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mfa, setMfa] = useState('')

  const handleEnvChange = (next: Environment) => {
    setEnv(next)
    try {
      window.localStorage.setItem('satori-qa.selectedEnvironment', next)
    } catch {
      // localStorage can throw in privacy contexts — non-fatal.
    }
    // Swap the URL field to whatever this new env has saved (if anything).
    setEndpointUrl(getEnvironmentBaseUrl(next))
    if (storeError) clearError()
  }

  const handleUrlChange = (next: string) => {
    setEndpointUrl(next)
    // Persist on every keystroke; cheap, and recovers naturally if the page
    // is closed mid-edit (the partial URL would just fail at sign-in time
    // and the engineer can edit further).
    setEnvironmentBaseUrl(env, next)
  }

  const envConfigured = endpointUrl.trim().length > 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!envConfigured || loading) return
    await login({
      email: email.trim(),
      password,
      mfa: mfa.trim() ? mfa.trim() : undefined,
      env,
    })
    // Result handled via store state — no further action needed here.
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
      backgroundColor: '#f8fafc',
    }}>
      <form
        onSubmit={handleSubmit}
        style={{
          width: '100%',
          maxWidth: 440,
          padding: 28,
          border: '1px solid #e5e7eb',
          borderRadius: 16,
          backgroundColor: '#ffffff',
          boxShadow: '0 10px 30px rgba(15, 23, 42, 0.06)',
        }}
      >
        <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0, marginBottom: 4 }}>
          Sign in to Satori
        </h1>
        <p style={{ color: '#64748b', fontSize: 13, marginTop: 0, marginBottom: 20 }}>
          QA Event Validation
        </p>

        {/* Env toggle. Visually segmented so the active env is unambiguous. */}
        <label style={{
          display: 'block',
          fontSize: 11,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: 0.4,
          color: '#475569',
          marginBottom: 6,
        }}>
          Environment
        </label>
        <div style={{
          display: 'flex',
          gap: 6,
          marginBottom: 4,
          padding: 4,
          backgroundColor: '#f1f5f9',
          borderRadius: 10,
        }}>
          {(['prod', 'dev'] as const).map(option => {
            const isActive = env === option
            // Toggle is always enabled — the engineer needs to be able to
            // switch to an "unconfigured" env in order to type its URL.
            // Configured-ness is signaled via a subtle indicator dot, not
            // by disabling the button.
            const optionConfigured = isEnvironmentConfigured(option)
            return (
              <button
                key={option}
                type="button"
                onClick={() => handleEnvChange(option)}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: 'none',
                  background: isActive ? '#ffffff' : 'transparent',
                  color: isActive
                    ? (option === 'dev' ? '#dc2626' : '#16a34a')
                    : '#64748b',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: 'pointer',
                  boxShadow: isActive ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
                  transition: 'all 0.15s ease',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                {option === 'dev' ? 'Development' : 'Production'}
                {/* Tiny dot indicating whether this env has a saved URL. */}
                <span
                  title={optionConfigured ? 'URL configured' : 'No URL configured yet'}
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 999,
                    backgroundColor: optionConfigured ? '#16a34a' : '#cbd5e1',
                  }}
                />
              </button>
            )
          })}
        </div>

        <div style={{ height: 14 }} />

        <label style={fieldLabel}>
          Satori endpoint URL
          <span style={{ color: '#94a3b8', fontWeight: 500, marginLeft: 6 }}>
            (saved per browser)
          </span>
        </label>
        <input
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={endpointUrl}
          onChange={e => handleUrlChange(e.target.value)}
          placeholder="https://your-tenant.region.satoricloud.io"
          style={{ ...fieldInput, fontFamily: 'monospace', fontSize: 13 }}
        />
        <div style={{
          marginTop: 4,
          fontSize: 11,
          color: '#94a3b8',
          lineHeight: 1.5,
        }}>
          Ask your Satori admin for the {env === 'dev' ? 'dev' : 'prod'} endpoint URL.
          Stored only on this device.
        </div>

        <div style={{ height: 12 }} />

        <label style={fieldLabel}>Email</label>
        <input
          type="email"
          autoComplete="username"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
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
            lineHeight: 1.4,
            wordBreak: 'break-word',
          }}>
            {storeError}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || !envConfigured}
          style={{
            width: '100%',
            padding: '11px 16px',
            borderRadius: 10,
            border: 'none',
            backgroundColor: loading || !envConfigured ? '#94a3b8' : '#111827',
            color: '#ffffff',
            fontWeight: 700,
            fontSize: 14,
            cursor: loading || !envConfigured ? 'not-allowed' : 'pointer',
            marginTop: 4,
            transition: 'background-color 0.15s ease',
          }}
        >
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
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

