import { getEnvironmentBaseUrl, type Environment } from './environment'

/**
 * Authentication service. Holds the access token + refresh token in
 * module-level memory only — never written to disk, localStorage, or any
 * persistent store. The security stance is: tokens that don't exist can't
 * be stolen from a borrowed/lost machine. The cost is one login per app
 * launch, which is acceptable for a tool used in bursty QA sessions.
 *
 * This file is intentionally UI-agnostic and decoupled from the rest of
 * the app: `http.ts` will read the token via `getAccessToken()` once Phase 2
 * wires it in, and `authStore` exposes these functions to React via Zustand
 * actions. Nothing here imports from the stores, so the dependency graph
 * stays acyclic.
 */

export interface LoginPayload {
  email: string
  password: string
  /** Required only when the Satori tenant has MFA enforced. */
  mfa?: string
  /** Which Satori environment to authenticate against (dev or prod). */
  env: Environment
}

export interface LoginResponse {
  token?: string
  refresh_token?: string
  /** Whatever else Satori returns — kept loose so callers can inspect. */
  [key: string]: unknown
}

/**
 * In-memory auth state. Cleared by logout() and by app reload.
 * `env` is captured at login time so refresh requests go to the same
 * environment the engineer signed into — switching envs requires a full
 * logout/re-login (handled in the UI layer in Phase 2).
 */
interface AuthMemory {
  token: string | undefined
  refreshToken: string | undefined
  env: Environment | undefined
}

let memory: AuthMemory = {
  token: undefined,
  refreshToken: undefined,
  env: undefined,
}

/**
 * Build the authenticate URL for a given env. Centralized so login + refresh
 * always agree on the host. Returns null when the env has no base URL
 * configured (env vars missing), so callers can fail loudly instead of
 * silently issuing requests against a relative URL.
 */
function authBaseUrl(env: Environment): string | null {
  const base = getEnvironmentBaseUrl(env)
  if (!base) return null
  return base
}

/**
 * POST credentials to /v1/console/authenticate. On success, stashes the
 * returned access + refresh tokens (and the env they belong to) in memory.
 * Throws on transport error or non-2xx response — caller decides UX.
 */
export async function login(payload: LoginPayload): Promise<LoginResponse> {
  const base = authBaseUrl(payload.env)
  if (!base) {
    throw new Error(
      `${payload.env === 'dev' ? 'Dev' : 'Prod'} environment has no endpoint URL configured. ` +
      `Enter the Satori API URL in the field above before signing in.`
    )
  }

  // Strip env from the wire payload — Satori doesn't know about our local
  // env concept; it only sees the host we POST to.
  const body = JSON.stringify({
    email: payload.email,
    password: payload.password,
    ...(payload.mfa ? { mfa: payload.mfa } : {}),
  })

  const res = await fetch(`${base}/v1/console/authenticate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`${res.status} ${res.statusText}${text ? ` - ${text}` : ''}`)
  }

  const data = (await res.json().catch(() => ({}))) as LoginResponse

  // We only support token-mode auth in this client. Cookie-mode (which
  // satori-audit also handled) is intentionally not supported — Electron's
  // file:// origin doesn't reliably carry session cookies to arbitrary
  // hosts, and we don't want a silent half-working state.
  if (typeof data.token !== 'string' || data.token.length === 0) {
    throw new Error(
      'Authenticate succeeded but no access token was returned. ' +
      'The server may be configured for cookie-mode sessions, which this client does not support.'
    )
  }

  memory = {
    token: data.token,
    refreshToken: typeof data.refresh_token === 'string' ? data.refresh_token : undefined,
    env: payload.env,
  }

  return data
}

/**
 * POST the in-memory refresh token to /v1/console/authenticate/refresh. On
 * success, updates the access token in place (refresh token stays the same
 * unless the server rotates it). Throws on any failure — callers (the http
 * layer's 401 path, primarily) decide whether to retry or surface auth loss.
 */
export async function tryRefresh(): Promise<void> {
  if (!memory.refreshToken || !memory.env) {
    throw new Error('Cannot refresh: no refresh token in memory.')
  }

  const base = authBaseUrl(memory.env)
  if (!base) {
    throw new Error('Cannot refresh: active environment has no base URL.')
  }

  const res = await fetch(`${base}/v1/console/authenticate/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: memory.refreshToken }),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Refresh failed: ${res.status} ${res.statusText}${text ? ` - ${text}` : ''}`)
  }

  const data = (await res.json().catch(() => ({}))) as LoginResponse
  if (typeof data.token !== 'string' || data.token.length === 0) {
    throw new Error('Refresh response did not include a new access token.')
  }

  memory = {
    ...memory,
    token: data.token,
    // If the server issues a new refresh token, take it; otherwise keep the
    // existing one (common pattern — refresh tokens are reused until rotated).
    refreshToken: typeof data.refresh_token === 'string' ? data.refresh_token : memory.refreshToken,
  }
}

/** Wipe all auth state from memory. Used by manual logout and by auth-lost flow. */
export function logout(): void {
  memory = {
    token: undefined,
    refreshToken: undefined,
    env: undefined,
  }
}

/** Read the current access token (undefined if not logged in). */
export function getAccessToken(): string | undefined {
  return memory.token
}

/** Read the env that the current session is bound to (undefined if not logged in). */
export function getActiveEnv(): Environment | undefined {
  return memory.env
}

/** True only when we hold a non-empty access token. */
export function hasActiveSession(): boolean {
  return !!memory.token
}
