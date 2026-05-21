import { type ReactNode } from 'react'
import { useAuthStore } from '../../store/authStore'
import { LoginScreen } from './LoginScreen'

interface AuthGateProps {
  children: ReactNode
}

/**
 * Top-level gate that decides whether to render the LoginScreen or the
 * authenticated app. Unmounts the children entirely when unauthenticated,
 * which guarantees no panel can attempt to hit the API without a token.
 *
 * `status === 'lost'` is handled differently: we DO render the children so
 * the QA session state (received events, checklist, flags) stays mounted
 * and visible. The AuthLostOverlay (rendered alongside the children, not
 * here) covers them with a re-login modal until status flips back to
 * 'authenticated'.
 */
export function AuthGate({ children }: AuthGateProps) {
  const status = useAuthStore(s => s.status)
  if (status === 'unauthenticated') return <LoginScreen />
  return <>{children}</>
}
