import { useEffect, useRef, useCallback } from 'react'
import { useQASessionStore } from '../store/qaSessionStore'
import { useAuthStore } from '../store/authStore'
import { Satori } from '../services/satori'
import { AuthLostError } from '../services/http'
import type { ReceivedEvent } from '../types/qa'

/**
 * Module-level set tracking every distinct event name we've logged this page
 * session. Used by the diagnostic logger below — we only print a name the
 * first time it shows up, so a busy session doesn't flood the console.
 * Open DevTools while running a session to discover the canonical name Satori
 * assigns to identity-property syncs; once known, the EventFeedPanel
 * heuristic can be tightened to match that name directly.
 */
const loggedEventNames = new Set<string>()

export function useQAPolling() {
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const isPollingRef = useRef(false)

  const status = useQASessionStore(s => s.status)
  const identityId = useQASessionStore(s => s.identityId)
  const pollIntervalMs = useQASessionStore(s => s.pollIntervalMs)
  const paused = useQASessionStore(s => s.paused)
  // Gate polling on auth: when 'lost' (token expired and refresh failed) or
  // 'unauthenticated' (manual logout), the loop must stop so the overlay
  // can prompt for re-login without fetches firing in the background.
  const authStatus = useAuthStore(s => s.status)

  const poll = useCallback(async () => {
    // Prevent overlapping polls
    if (isPollingRef.current) return
    isPollingRef.current = true

    const { startedAt, processIncomingEvents, recordPoll, setError, clearError } = useQASessionStore.getState()
    const sessionStartTime = startedAt ? new Date(startedAt).getTime() : 0

    try {
      // Fetch latest events and identity in parallel (no cursor — always fetch most recent)
      const [eventsResponse, identityResponse] = await Promise.all([
        Satori.getIdentityEvents(identityId),
        Satori.getIdentity(identityId).catch(() => null), // Don't block on identity failure
      ])

      clearError()

      // Process identity properties (merge default + custom, exclude computed)
      if (identityResponse?.properties) {
        const allProperties = {
          ...identityResponse.properties.default,
          ...identityResponse.properties.custom,
        }
        useQASessionStore.getState().processIdentityProperties(allProperties)
      }

      // Diagnostic: log every new event name we've never seen before. Lets a
      // QA engineer identify the canonical Satori name for property-update
      // sync rows so we can later replace the heuristic in EventFeedPanel
      // with an exact match.
      if (Array.isArray(eventsResponse.events)) {
        for (const evt of eventsResponse.events) {
          const name = evt && typeof evt === 'object' && typeof evt.name === 'string'
            ? evt.name
            : null
          if (name && !loggedEventNames.has(name)) {
            loggedEventNames.add(name)
            console.log(`[satori-qa] new event name seen: ${name}`, evt)
          }
        }
      }

      // Process events — filter out anything before session start using unix seconds.
      // Defensively reject anything that can't render safely (e.g. malformed payloads
      // where `name` is missing or non-string), which previously crashed the feed panel.
      if (Array.isArray(eventsResponse.events) && eventsResponse.events.length > 0) {
        const received: ReceivedEvent[] = eventsResponse.events
          .filter(evt => {
            if (!evt || typeof evt !== 'object') return false
            if (typeof evt.name !== 'string' || evt.name.length === 0) return false
            const timeSec = Number(evt.client_time_sec || evt.receive_time_sec)
            if (!timeSec) return false
            return timeSec * 1000 >= sessionStartTime
          })
          .map((evt, i) => {
            const timeSec = Number(evt.client_time_sec || evt.receive_time_sec)
            const timestamp = timeSec
              ? new Date(timeSec * 1000).toISOString()
              : new Date().toISOString()
            // Normalize metadata: only accept a plain object; anything else (string,
            // number, array, null) becomes undefined so downstream Object.entries
            // can't produce garbage entries.
            const metadata =
              evt.metadata &&
              typeof evt.metadata === 'object' &&
              !Array.isArray(evt.metadata)
                ? (evt.metadata as Record<string, unknown>)
                : undefined
            return {
              id: typeof evt.id === 'string' && evt.id
                ? evt.id
                : `${evt.name}-${timeSec || Date.now()}-${i}`,
              name: evt.name,
              timestamp,
              metadata,
              raw: evt as Record<string, unknown>,
            }
          })

        processIncomingEvents(received)
      }

      recordPoll()
    } catch (err: unknown) {
      // Auth-lost is handled by the http layer (it flips the auth store to
      // 'lost', the AuthLostOverlay mounts). Don't surface it as a generic
      // session error too — that would double-up the messaging.
      if (err instanceof AuthLostError) {
        // No-op here. The effect below will tear down the interval as soon
        // as the auth-store update propagates.
      } else {
        const message = err instanceof Error ? err.message : 'Failed to fetch identity events'
        setError(message)
      }
    } finally {
      isPollingRef.current = false
    }
  }, [identityId])

  useEffect(() => {
    // Only poll when both the QA session is active AND auth is healthy.
    // 'lost' and 'unauthenticated' both halt polling; the loop resumes
    // automatically once auth flips back to 'authenticated' because that
    // state is in the effect's dependency list.
    const authHealthy = authStatus === 'authenticated'
    if (status === 'running' && identityId && !paused && authHealthy) {
      poll()
      intervalRef.current = setInterval(poll, pollIntervalMs)
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [status, identityId, poll, pollIntervalMs, paused, authStatus])
}
