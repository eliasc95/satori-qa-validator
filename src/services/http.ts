import { getAccessToken, getActiveEnv, tryRefresh, logout } from './auth'
import { getEnvironmentBaseUrl } from './environment'
import { useAuthStore } from '../store/authStore'

/**
 * Low-level Satori fetcher under the new auth model. Every request reads
 * the active env + access token from the auth service (module-level memory,
 * no persistence) and attaches a Bearer token. On 401, we attempt a single
 * inline refresh and retry; if either step fails, we mark auth as lost and
 * throw so the polling loop can pause and the overlay can prompt for
 * re-login.
 *
 * Why we read auth.ts directly instead of the auth store: the store is for
 * React subscribers (UI). The http layer needs synchronous, no-render access
 * to the token on every poll. Keeping the two stores in sync would create
 * timing races; keeping the truth in one place (auth.ts) and projecting it
 * into the store for UI consumption is simpler and race-free.
 */
export async function satoriFetch<T = unknown>(
  path: string,
  init: RequestInit = {},
  isRetry: boolean = false,
): Promise<T> {
  const env = getActiveEnv()
  if (!env) {
    // Defensive — polling shouldn't be active without an authenticated
    // session. If something kicks off a fetch in this state, fail loudly
    // rather than issuing a request against an empty base URL.
    throw new Error('No active Satori session. Sign in first.')
  }

  const base = getEnvironmentBaseUrl(env)
  const token = getAccessToken()

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(`${base}${path}`, { ...init, headers })

  // 401 path: attempt inline refresh once, then retry the original call.
  // Don't recurse for the refresh endpoint itself — that would loop on a
  // legitimately-bad refresh token.
  if (res.status === 401 && !isRetry && path !== '/v1/console/authenticate/refresh') {
    try {
      await tryRefresh()
    } catch {
      // Refresh failed → unrecoverable from the fetch layer's perspective.
      // Wipe the in-memory tokens so subsequent calls fail fast, then notify
      // the store so the overlay can mount. Throw a tagged error so callers
      // (useQAPolling) can distinguish auth-lost from generic transport
      // errors and avoid spamming the error UI.
      logout()
      useAuthStore.getState().markAuthLost()
      throw new AuthLostError('Session expired; please sign in again.')
    }
    return satoriFetch<T>(path, init, true)
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`${res.status} ${res.statusText}${text ? ` - ${text}` : ''}`)
  }

  const ct = res.headers.get('content-type') || ''
  return (ct.includes('application/json') ? res.json() : await res.text()) as T
}

/** Tagged error type so callers can branch on auth-lost without string matching. */
export class AuthLostError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AuthLostError'
  }
}
