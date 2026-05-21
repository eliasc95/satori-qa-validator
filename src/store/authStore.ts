import { create } from 'zustand'
import { devtools } from 'zustand/middleware'
import { login as authLogin, logout as authLogout, hasActiveSession, type LoginPayload } from '../services/auth'

/**
 * Coarse-grained auth lifecycle the UI cares about:
 *
 *   - 'unauthenticated' — no session. LoginScreen is shown.
 *   - 'authenticated'   — token in memory, app is usable.
 *   - 'lost'            — we had a session but a refresh-after-401 just failed,
 *                          so polling is paused and AuthLostOverlay should appear
 *                          while the QA session data stays put in qaSessionStore.
 *
 * `lost` is intentionally distinct from `unauthenticated` so the UI can decide
 * whether to wipe session state (logout) or preserve it (re-login overlay).
 */
export type AuthStatus = 'unauthenticated' | 'authenticated' | 'lost'

interface AuthStore {
  status: AuthStatus
  loading: boolean
  error: string

  /** Convenience boolean derived from status for simple `if` checks in JSX. */
  isAuthenticated: boolean

  // Actions
  login: (payload: LoginPayload) => Promise<boolean>
  logout: () => void
  /**
   * Called by the http layer (Phase 2 onward) when a 401 + refresh has
   * unrecoverably failed mid-session. Preserves QA session data; just flips
   * the lifecycle so the overlay can fire.
   */
  markAuthLost: () => void
  clearError: () => void
}

/**
 * No persist middleware on purpose. The whole point of in-memory tokens is
 * that nothing about the session survives a reload. The auth service's
 * module-level state and this store's state both reset together when the
 * page reloads or the Electron window closes.
 */
export const useAuthStore = create<AuthStore>()(
  devtools(
    (set) => ({
      status: 'unauthenticated',
      loading: false,
      error: '',
      isAuthenticated: false,

      login: async (payload) => {
        set({ loading: true, error: '' }, false, 'login/start')
        try {
          await authLogin(payload)
          set({
            status: 'authenticated',
            isAuthenticated: true,
            loading: false,
            error: '',
          }, false, 'login/success')
          return true
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : 'Login failed'
          set({
            status: 'unauthenticated',
            isAuthenticated: false,
            loading: false,
            error: message,
          }, false, 'login/error')
          return false
        }
      },

      logout: () => {
        authLogout()
        set({
          status: 'unauthenticated',
          isAuthenticated: false,
          error: '',
          loading: false,
        }, false, 'logout')
      },

      markAuthLost: () => {
        // The http layer has already called authLogout()-or-equivalent before
        // this point if needed; we don't clear the auth service here because
        // 'lost' should NOT imply 'wipe the QA session'. The overlay will let
        // the engineer re-login, after which status flips back to authenticated
        // and the existing qaSessionStore data remains intact.
        //
        // Guard: only flip to 'lost' if we previously had a session. If the
        // user was already unauthenticated, stay there — surfacing the
        // overlay over the login screen would be jarring.
        if (!hasActiveSession()) {
          set({ status: 'unauthenticated', isAuthenticated: false }, false, 'markAuthLost/noop')
          return
        }
        set({ status: 'lost', isAuthenticated: false }, false, 'markAuthLost')
      },

      clearError: () => set({ error: '' }, false, 'clearError'),
    }),
    { name: 'auth-store' }
  )
)
