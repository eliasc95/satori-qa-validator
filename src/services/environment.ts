/**
 * Environment configuration. The base URL for each Satori environment is
 * provided by the engineer at login time (typed into the LoginScreen) and
 * persisted to localStorage on their machine. This is the "zero-leakage"
 * model: a public build of this app contains no infrastructure URLs in its
 * bundle, because the URLs only exist in browser storage of engineers who've
 * configured them.
 *
 * Build-time env vars (VITE_SATORI_{DEV,PROD}_BASE) remain supported as an
 * optional pre-fill — useful for internal/electron builds that you control
 * and want pre-configured, but absent from public deploys. The lookup order
 * for any env's base URL is:
 *
 *   1. localStorage entry typed by the engineer (preferred)
 *   2. build-time env var (fallback / pre-fill default)
 *   3. empty string (env unconfigured)
 *
 * No server keys are stored or read — the OAuth flow uses email + password
 * + MFA per-engineer, not a shared bearer key.
 */

export type Environment = 'dev' | 'prod'

const SELECTED_KEY = 'satori-qa.selectedEnvironment'
const URL_KEY_DEV = 'satori-qa.devBaseUrl'
const URL_KEY_PROD = 'satori-qa.prodBaseUrl'

/** Read the engineer's last env selection from localStorage. */
export function loadInitialEnvironment(): Environment {
  if (typeof window === 'undefined') return 'prod'
  try {
    const stored = window.localStorage.getItem(SELECTED_KEY)
    if (stored === 'dev' || stored === 'prod') return stored
  } catch {
    // Private-mode storage failures are non-fatal.
  }
  return 'prod'
}

/** Persist the engineer's env selection. */
export function persistEnvironment(env: Environment): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SELECTED_KEY, env)
  } catch {
    /* non-fatal */
  }
}

/** Optional build-time pre-fill for an env's URL. */
function envVarFallback(env: Environment): string {
  if (env === 'dev') return (import.meta.env.VITE_SATORI_DEV_BASE as string) || ''
  return (import.meta.env.VITE_SATORI_PROD_BASE as string) || ''
}

/** Read the engineer's stored URL for this env, if any. */
function readStoredUrl(env: Environment): string {
  if (typeof window === 'undefined') return ''
  try {
    return window.localStorage.getItem(env === 'dev' ? URL_KEY_DEV : URL_KEY_PROD) || ''
  } catch {
    return ''
  }
}

/**
 * Resolve the base URL for an env: engineer's typed value wins; else the
 * build-time env var; else empty. Empty string means "this env is not
 * configured" — the LoginScreen surfaces that state and the http layer
 * refuses to fetch against it.
 */
export function getEnvironmentBaseUrl(env: Environment): string {
  const stored = readStoredUrl(env)
  if (stored) return stored
  return envVarFallback(env)
}

/** Save the engineer's URL for an env. Pass an empty string to clear it. */
export function setEnvironmentBaseUrl(env: Environment, url: string): void {
  if (typeof window === 'undefined') return
  try {
    const key = env === 'dev' ? URL_KEY_DEV : URL_KEY_PROD
    const trimmed = url.trim()
    if (trimmed.length === 0) {
      window.localStorage.removeItem(key)
    } else {
      window.localStorage.setItem(key, trimmed)
    }
  } catch {
    /* non-fatal */
  }
}

/** True iff this env has any base URL resolved (stored or env var). */
export function isEnvironmentConfigured(env: Environment): boolean {
  return getEnvironmentBaseUrl(env).length > 0
}
