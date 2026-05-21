import { create } from 'zustand'
import { devtools } from 'zustand/middleware'
import type {
  SessionStatus,
  ReceivedEvent,
  ChecklistItem,
  UnexpectedEvent,
  SessionSummary,
  PropertyChecklistItem,
  UnexpectedProperty,
  PropertyChange,
  EventPropChecklistItem,
  UnexpectedEventProp,
  FlaggedEventProp,
} from '../types/qa'
import type { ExcelEvent, ExcelIdentityProperty } from '../types/master'
import type { Environment } from '../services/environment'
import { loadInitialEnvironment, persistEnvironment } from '../services/environment'

/** Default metadata properties sent with every event — excluded from unexpected tracking */
const DEFAULT_META_PROPS = new Set([
  'buildNumber',
  'language',
  'platform',
  'userId',
  'userRole',
  'version',
])

/**
 * Coerce any identity-property value coming back from the Satori API into a
 * stable, render-safe string. The API contract says values are strings, but in
 * practice we've seen nested objects/arrays slip through and crash the React
 * tree. JSON.stringify gives us a readable representation for those, and we
 * fall back to String(...) if stringify itself throws (e.g. on circular data).
 */
function stringifyPropertyValue(value: unknown): string {
  if (value === null) return 'null'
  if (value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value)
  }
  try {
    return JSON.stringify(value) ?? String(value)
  } catch {
    return String(value)
  }
}

interface QASessionStore {
  // Session metadata
  sessionId: string
  identityId: string
  status: SessionStatus
  startedAt: string | null
  completedAt: string | null
  error: string

  // Polling state
  pollIntervalMs: number
  lastPollAt: string | null
  paused: boolean

  // Data
  receivedEvents: ReceivedEvent[]
  checklist: ChecklistItem[]
  unexpectedEvents: UnexpectedEvent[]

  // Dedup set
  seenEventIds: Set<string>

  // Identity properties
  identityProperties: Record<string, string>
  propertyChecklist: PropertyChecklistItem[]
  unexpectedProperties: UnexpectedProperty[]
  propertyChanges: PropertyChange[]

  // Event metadata properties
  eventPropChecklist: EventPropChecklistItem[]
  unexpectedEventProps: UnexpectedEventProp[]

  // Flagged event metadata properties
  flaggedEventProps: FlaggedEventProp[]

  // Runtime-selected API environment (dev or prod). Persisted to localStorage
  // so the QA engineer's choice survives page reloads, and read by http.ts on
  // every request so a switch takes effect without a rebuild.
  selectedEnvironment: Environment

  // Actions
  setSelectedEnvironment: (env: Environment) => void
  initSession: (identityId: string, expectedEvents: ExcelEvent[], expectedProperties: ExcelIdentityProperty[]) => void
  startSession: () => void
  stopSession: () => void
  pauseSession: () => void
  resumeSession: () => void
  processIncomingEvents: (events: ReceivedEvent[]) => void
  recordPoll: () => void
  setError: (error: string) => void
  clearError: () => void
  setEventValidation: (eventName: string, status: 'pass' | 'fail', failNote?: string) => void
  flagEventProp: (eventId: string, eventName: string, propertyKey: string, actualValue: string, expectedValue: string) => void
  unflagEventProp: (eventId: string, propertyKey: string) => void
  processIdentityProperties: (properties: Record<string, unknown>) => void
  resetSession: () => void

  // Computed
  getSummary: () => SessionSummary
  getEnvironmentInfo: () => { isDev: boolean; environment: string }
}

export const useQASessionStore = create<QASessionStore>()(
  devtools(
    (set, get) => ({
      // Initial state
      sessionId: '',
      identityId: '',
      status: 'idle' as SessionStatus,
      startedAt: null,
      completedAt: null,
      error: '',
      pollIntervalMs: 6000,
      lastPollAt: null,
      paused: false,
      // Hydrate the selection synchronously from localStorage so the first
      // satoriFetch (which reads this) hits the right environment.
      selectedEnvironment: loadInitialEnvironment(),
      receivedEvents: [],
      checklist: [],
      unexpectedEvents: [],
      seenEventIds: new Set<string>(),
      identityProperties: {},
      propertyChecklist: [],
      unexpectedProperties: [],
      propertyChanges: [],
      eventPropChecklist: [],
      unexpectedEventProps: [],
      flaggedEventProps: [],

      initSession: (identityId: string, expectedEvents: ExcelEvent[], expectedProperties: ExcelIdentityProperty[]) => {
        const checklist: ChecklistItem[] = expectedEvents
          .map(e => ({
            eventName: e.name,
            status: 'pending' as const,
            matchedAt: null,
            failNote: '',
            excelEvent: e,
          }))

        const propertyChecklist: PropertyChecklistItem[] = expectedProperties
          .map(p => ({
            propertyName: p.name,
            status: 'not_set' as const,
            value: null,
            matchedAt: null,
            excelProperty: p,
          }))

        // Build deduplicated event metadata properties checklist
        const propToEvents = new Map<string, string[]>()
        const seenPropNames = new Set<string>()
        const uniqueProps: { prop: typeof expectedEvents[0]['properties'][0]; eventName: string }[] = []

        for (const event of expectedEvents) {
          for (const prop of event.properties) {
            const existing = propToEvents.get(prop.name)
            if (existing) {
              existing.push(event.name)
            } else {
              propToEvents.set(prop.name, [event.name])
            }
            if (!seenPropNames.has(prop.name)) {
              seenPropNames.add(prop.name)
              uniqueProps.push({ prop, eventName: event.name })
            }
          }
        }

        const eventPropChecklist: EventPropChecklistItem[] = uniqueProps.map(({ prop }) => ({
          propertyName: prop.name,
          status: 'pending' as const,
          firstValue: null,
          firstSeenInEvent: null,
          matchedAt: null,
          excelProperty: prop,
          expectedInEvents: propToEvents.get(prop.name) || [],
        }))

        set({
          sessionId: `qa-${Date.now()}`,
          identityId,
          status: 'idle',
          startedAt: null,
          completedAt: null,
          error: '',
          lastPollAt: null,
          receivedEvents: [],
          checklist,
          unexpectedEvents: [],
          seenEventIds: new Set<string>(),
          identityProperties: {},
          propertyChecklist,
          unexpectedProperties: [],
          propertyChanges: [],
          eventPropChecklist,
          unexpectedEventProps: [],
          flaggedEventProps: [],
        }, false, 'initSession')
      },

      startSession: () => {
        set({
          status: 'running',
          startedAt: new Date().toISOString(),
        }, false, 'startSession')
      },

      pauseSession: () => {
        set({ paused: true }, false, 'pauseSession')
      },

      resumeSession: () => {
        set({ paused: false }, false, 'resumeSession')
      },

      stopSession: () => {
        set({
          status: 'completed',
          paused: false,
          completedAt: new Date().toISOString(),
        }, false, 'stopSession')
      },

      setEventValidation: (eventName: string, status: 'pass' | 'fail', failNote?: string) => {
        const state = get()
        const updatedChecklist = state.checklist.map(item =>
          item.eventName === eventName && item.status !== 'pending'
            ? { ...item, status, failNote: status === 'fail' ? (failNote ?? '') : '' }
            : item
        )
        set({ checklist: updatedChecklist }, false, 'setEventValidation')
      },

      flagEventProp: (eventId: string, eventName: string, propertyKey: string, actualValue: string, expectedValue: string) => {
        const state = get()
        set({
          flaggedEventProps: [
            ...state.flaggedEventProps,
            { eventId, eventName, propertyKey, actualValue, expectedValue, flaggedAt: new Date().toISOString() },
          ],
        }, false, 'flagEventProp')
      },

      unflagEventProp: (eventId: string, propertyKey: string) => {
        const state = get()
        set({
          flaggedEventProps: state.flaggedEventProps.filter(
            f => !(f.eventId === eventId && f.propertyKey === propertyKey)
          ),
        }, false, 'unflagEventProp')
      },

      processIncomingEvents: (events: ReceivedEvent[]) => {
        const state = get()
        const seenEventIds = new Set(state.seenEventIds)
        const newEvents: ReceivedEvent[] = []

        // Build lookup maps
        const checklistByName = new Map<string, number>()
        state.checklist.forEach((item, index) => {
          checklistByName.set(item.eventName, index)
        })

        const eventPropByName = new Map<string, number>()
        state.eventPropChecklist.forEach((item, index) => {
          eventPropByName.set(item.propertyName, index)
        })

        // Clone mutable arrays
        const updatedChecklist = [...state.checklist]
        const updatedUnexpected = [...state.unexpectedEvents]
        const updatedEventPropChecklist = [...state.eventPropChecklist]
        const updatedUnexpectedEventProps = [...state.unexpectedEventProps]
        const seenUnexpectedPropNames = new Set(updatedUnexpectedEventProps.map(p => p.name))

        for (const event of events) {
          if (seenEventIds.has(event.id)) continue
          seenEventIds.add(event.id)
          newEvents.push(event)

          // Try to match against event checklist
          const checklistIndex = checklistByName.get(event.name)
          if (checklistIndex !== undefined && updatedChecklist[checklistIndex].status === 'pending') {
            updatedChecklist[checklistIndex] = {
              ...updatedChecklist[checklistIndex],
              status: 'pass',
              matchedAt: event.timestamp,
            }
          } else if (checklistIndex === undefined) {
            // Unexpected event — replace the matching entry immutably rather than
            // mutating the existing object in place (the prior code shared the
            // reference with state, which can suppress downstream re-renders).
            const existingIdx = updatedUnexpected.findIndex(u => u.name === event.name)
            if (existingIdx >= 0) {
              const existing = updatedUnexpected[existingIdx]
              updatedUnexpected[existingIdx] = {
                ...existing,
                count: existing.count + 1,
                lastSeenAt: event.timestamp,
              }
            } else {
              updatedUnexpected.push({
                name: event.name,
                count: 1,
                firstSeenAt: event.timestamp,
                lastSeenAt: event.timestamp,
              })
            }
          }

          // Match metadata properties against event property checklist. Only
          // iterate when metadata is a plain object; the polling layer already
          // normalizes it, but we double-check here to keep this store usable
          // from any future caller.
          if (event.metadata && typeof event.metadata === 'object' && !Array.isArray(event.metadata)) {
            for (const [metaKey, metaVal] of Object.entries(event.metadata)) {
              const safeVal = stringifyPropertyValue(metaVal)
              const propIndex = eventPropByName.get(metaKey)
              if (propIndex !== undefined) {
                if (updatedEventPropChecklist[propIndex].status === 'pending') {
                  updatedEventPropChecklist[propIndex] = {
                    ...updatedEventPropChecklist[propIndex],
                    status: 'seen',
                    firstValue: safeVal,
                    firstSeenInEvent: event.name,
                    matchedAt: event.timestamp,
                  }
                }
              } else if (!seenUnexpectedPropNames.has(metaKey) && !DEFAULT_META_PROPS.has(metaKey)) {
                seenUnexpectedPropNames.add(metaKey)
                updatedUnexpectedEventProps.push({
                  name: metaKey,
                  value: safeVal,
                  firstSeenInEvent: event.name,
                  firstSeenAt: event.timestamp,
                })
              }
            }
          }
        }

        if (newEvents.length > 0) {
          set({
            receivedEvents: [...newEvents, ...state.receivedEvents],
            checklist: updatedChecklist,
            unexpectedEvents: updatedUnexpected,
            seenEventIds,
            eventPropChecklist: updatedEventPropChecklist,
            unexpectedEventProps: updatedUnexpectedEventProps,
          }, false, 'processIncomingEvents')
        }
      },

      recordPoll: () => {
        set({ lastPollAt: new Date().toISOString() }, false, 'recordPoll')
      },

      setError: (error: string) => {
        set({ error }, false, 'setError')
      },

      clearError: () => {
        set({ error: '' }, false, 'clearError')
      },

      processIdentityProperties: (properties: Record<string, unknown>) => {
        const state = get()
        const now = new Date().toISOString()

        const checklistByName = new Map<string, number>()
        state.propertyChecklist.forEach((item, index) => {
          checklistByName.set(item.propertyName, index)
        })

        const updatedPropertyChecklist = [...state.propertyChecklist]
        const updatedUnexpectedProperties = [...state.unexpectedProperties]
        const newChanges: PropertyChange[] = []

        // Coerce every value to a render-safe string up front. The API is typed
        // as Record<string, string>, but in practice it can return numbers,
        // booleans, or nested objects/arrays — rendering any of those directly
        // would throw "Objects are not valid as a React child" and unmount the
        // panel that consumed them.
        const normalized: Record<string, string> = {}
        for (const [propName, rawValue] of Object.entries(properties)) {
          normalized[propName] = stringifyPropertyValue(rawValue)
        }

        for (const [propName, propValue] of Object.entries(normalized)) {
          const checklistIndex = checklistByName.get(propName)

          // Track value changes for any property we've seen before. Comparing
          // the normalized string (not the raw reference) prevents object-typed
          // values from being flagged as "changed" on every poll, which would
          // otherwise grow propertyChanges unboundedly.
          const prevValue = state.identityProperties[propName]
          if (prevValue !== undefined && prevValue !== propValue) {
            newChanges.push({
              propertyName: propName,
              oldValue: prevValue,
              newValue: propValue,
              changedAt: now,
            })
          }

          if (checklistIndex !== undefined) {
            // Expected property
            const currentItem = updatedPropertyChecklist[checklistIndex]
            if (currentItem.status === 'not_set') {
              updatedPropertyChecklist[checklistIndex] = {
                ...currentItem,
                status: 'set',
                value: propValue,
                matchedAt: now,
              }
            } else if (currentItem.value !== propValue) {
              updatedPropertyChecklist[checklistIndex] = {
                ...currentItem,
                value: propValue,
              }
            }
          } else {
            // Unexpected property — replace immutably instead of mutating the
            // existing entry in place (same reasoning as updatedUnexpected).
            const existingIdx = updatedUnexpectedProperties.findIndex(u => u.name === propName)
            if (existingIdx < 0) {
              updatedUnexpectedProperties.push({
                name: propName,
                value: propValue,
                firstSeenAt: now,
              })
            } else if (updatedUnexpectedProperties[existingIdx].value !== propValue) {
              updatedUnexpectedProperties[existingIdx] = {
                ...updatedUnexpectedProperties[existingIdx],
                value: propValue,
              }
            }
          }
        }

        set({
          identityProperties: normalized,
          propertyChecklist: updatedPropertyChecklist,
          unexpectedProperties: updatedUnexpectedProperties,
          ...(newChanges.length > 0
            ? { propertyChanges: [...state.propertyChanges, ...newChanges] }
            : {}),
        }, false, 'processIdentityProperties')
      },

      resetSession: () => {
        set({
          sessionId: '',
          identityId: '',
          status: 'idle',
          paused: false,
          startedAt: null,
          completedAt: null,
          error: '',
          lastPollAt: null,
          receivedEvents: [],
          checklist: [],
          unexpectedEvents: [],
          seenEventIds: new Set<string>(),
          identityProperties: {},
          propertyChecklist: [],
          unexpectedProperties: [],
          propertyChanges: [],
          eventPropChecklist: [],
          unexpectedEventProps: [],
          flaggedEventProps: [],
        }, false, 'resetSession')
      },

      setSelectedEnvironment: (env: Environment) => {
        // Persist to localStorage so reloads remember the choice, then update
        // store state so the badge + any future satoriFetch see it.
        persistEnvironment(env)
        set({ selectedEnvironment: env }, false, 'setSelectedEnvironment')
      },

      getEnvironmentInfo: () => {
        // Reads from the runtime selection, not the env-var URL. Kept as a
        // method (rather than a derived field) so existing call-sites that
        // call getEnvironmentInfo() don't need to change.
        const env = get().selectedEnvironment
        return { isDev: env === 'dev', environment: env }
      },

      getSummary: (): SessionSummary => {
        const state = get()
        const passed = state.checklist.filter(c => c.status === 'pass').length
        const failed = state.checklist.filter(c => c.status === 'fail').length
        const totalExpected = state.checklist.length
        const missing = state.checklist.filter(c => c.status === 'pending').length

        const propertiesSet = state.propertyChecklist.filter(p => p.status === 'set').length
        const totalExpectedProperties = state.propertyChecklist.length
        const propertiesMissing = totalExpectedProperties - propertiesSet

        return {
          sessionId: state.sessionId,
          identityId: state.identityId,
          environment: get().getEnvironmentInfo().environment,
          startedAt: state.startedAt || '',
          completedAt: state.completedAt,
          status: state.status,
          totalExpected,
          passed,
          failed,
          missing,
          unexpected: state.unexpectedEvents.length,
          completionPercent: totalExpected > 0 ? Math.round(((passed + failed) / totalExpected) * 100) : 0,
          checklist: state.checklist,
          unexpectedEvents: state.unexpectedEvents,
          receivedEvents: state.receivedEvents,
          flaggedEventProps: state.flaggedEventProps,
          identityProperties: state.identityProperties,
          totalExpectedProperties,
          propertiesSet,
          propertiesMissing,
          unexpectedProperties: state.unexpectedProperties.length,
          propertyCompletionPercent: totalExpectedProperties > 0
            ? Math.round((propertiesSet / totalExpectedProperties) * 100)
            : 0,
          propertyChecklist: state.propertyChecklist,
          unexpectedPropertyList: state.unexpectedProperties,
          totalExpectedEventProps: state.eventPropChecklist.length,
          eventPropsSeen: state.eventPropChecklist.filter(p => p.status === 'seen').length,
          eventPropsMissing: state.eventPropChecklist.length - state.eventPropChecklist.filter(p => p.status === 'seen').length,
          unexpectedEventProps: state.unexpectedEventProps.length,
          eventPropCompletionPercent: state.eventPropChecklist.length > 0
            ? Math.round((state.eventPropChecklist.filter(p => p.status === 'seen').length / state.eventPropChecklist.length) * 100)
            : 0,
          eventPropChecklist: state.eventPropChecklist,
          unexpectedEventPropList: state.unexpectedEventProps,
        }
      },
    }),
    { name: 'qa-session-store' }
  )
)
