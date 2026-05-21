import { useQASessionStore } from '../../store/qaSessionStore'
import { isEnvironmentConfigured } from '../../services/environment'

/**
 * Page-top warning that fires when the currently-selected environment has no
 * base URL configured. Without this, the app silently issues fetches against
 * the current origin (a relative URL with no host), which produces 404s the
 * engineer might not associate with a misconfigured .env. The banner makes
 * the broken state obvious and tells the engineer exactly which env var to
 * set. Renders nothing once the env is configured, so it costs zero pixels
 * in the happy path.
 */
export function EnvironmentBanner() {
  const env = useQASessionStore(s => s.selectedEnvironment)
  if (isEnvironmentConfigured(env)) return null

  const envLabel = env === 'dev' ? 'Dev' : 'Prod'
  const baseVar = `VITE_SATORI_${env.toUpperCase()}_BASE`
  const keyVar = `VITE_SATORI_${env.toUpperCase()}_SERVER_KEY`

  return (
    <div
      role="alert"
      style={{
        marginBottom: 12,
        padding: '12px 16px',
        border: '1px solid #fcd34d',
        borderRadius: 12,
        backgroundColor: '#fffbeb',
        color: '#92400e',
        fontSize: 13,
        lineHeight: 1.5,
        display: 'flex',
        alignItems: 'flex-start',
        gap: 12,
      }}
    >
      <span style={{ fontSize: 18, lineHeight: 1, flexShrink: 0 }}>{'⚠'}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, marginBottom: 2 }}>
          {envLabel} environment is not configured
        </div>
        <div>
          Polling will fail until <code style={codeStyle}>{baseVar}</code> (and{' '}
          <code style={codeStyle}>{keyVar}</code> if the dev and prod keys differ) are set
          in <code style={codeStyle}>.env</code>, then the app is restarted.
          You can also switch to a configured environment from the chip in the top-right.
        </div>
      </div>
    </div>
  )
}

const codeStyle: React.CSSProperties = {
  fontFamily: 'monospace',
  fontSize: 12,
  backgroundColor: '#fef3c7',
  padding: '1px 5px',
  borderRadius: 4,
  border: '1px solid #fde68a',
}
