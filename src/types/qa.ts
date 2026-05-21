import type { ExcelEvent, ExcelIdentityProperty, ExcelProperty } from './master'

/** States of a QA validation session */
export type SessionStatus = 'idle' | 'running' | 'completed'

/** A single raw event received from the identity events API */
export interface ReceivedEvent {
  id: string
  name: string
  timestamp: string
  metadata?: Record<string, unknown>
  raw: Record<string, unknown>
}

/** Validation status for a checklist item */
export type MatchStatus = 'pending' | 'pass' | 'fail'

/** An item in the expected-events checklist */
export interface ChecklistItem {
  eventName: string
  status: MatchStatus
  matchedAt: string | null
  failNote: string
  excelEvent: ExcelEvent
}

/** A metadata property flagged as incorrect on a specific received event */
export interface FlaggedEventProp {
  eventId: string
  eventName: string
  propertyKey: string
  actualValue: string
  expectedValue: string
  flaggedAt: string
}

/** An event received that does not appear in the tracking plan */
export interface UnexpectedEvent {
  name: string
  count: number
  firstSeenAt: string
  lastSeenAt: string
}

/** Match status for an identity property checklist item */
export type PropertyMatchStatus = 'not_set' | 'set'

/** An item in the expected identity properties checklist */
export interface PropertyChecklistItem {
  propertyName: string
  status: PropertyMatchStatus
  value: string | null
  matchedAt: string | null
  excelProperty: ExcelIdentityProperty
}

/** A recorded change in an identity property value during the session */
export interface PropertyChange {
  propertyName: string
  oldValue: string
  newValue: string
  changedAt: string
}

/** Match status for an event metadata property checklist item */
export type EventPropMatchStatus = 'pending' | 'seen'

/** An item in the expected event-properties checklist (deduplicated across events) */
export interface EventPropChecklistItem {
  propertyName: string
  status: EventPropMatchStatus
  firstValue: string | null
  firstSeenInEvent: string | null
  matchedAt: string | null
  excelProperty: ExcelProperty
  expectedInEvents: string[]
}

/** A metadata property key observed that is not in any tracking plan event's properties */
export interface UnexpectedEventProp {
  name: string
  value: string
  firstSeenInEvent: string
  firstSeenAt: string
}

/** An identity property that does not appear in the tracking plan */
export interface UnexpectedProperty {
  name: string
  value: string
  firstSeenAt: string
}

/** Session summary for export */
export interface SessionSummary {
  sessionId: string
  identityId: string
  environment: string
  startedAt: string
  completedAt: string | null
  status: SessionStatus
  totalExpected: number
  passed: number
  failed: number
  missing: number
  unexpected: number
  completionPercent: number
  checklist: ChecklistItem[]
  unexpectedEvents: UnexpectedEvent[]
  receivedEvents: ReceivedEvent[]
  flaggedEventProps: FlaggedEventProp[]
  identityProperties: Record<string, string>
  totalExpectedProperties: number
  propertiesSet: number
  propertiesMissing: number
  unexpectedProperties: number
  propertyCompletionPercent: number
  propertyChecklist: PropertyChecklistItem[]
  unexpectedPropertyList: UnexpectedProperty[]
  totalExpectedEventProps: number
  eventPropsSeen: number
  eventPropsMissing: number
  unexpectedEventProps: number
  eventPropCompletionPercent: number
  eventPropChecklist: EventPropChecklistItem[]
  unexpectedEventPropList: UnexpectedEventProp[]
}

/** Shape of the identity events API response */
export interface IdentityEventsResponse {
  events: Array<{
    name: string
    id?: string
    metadata?: Record<string, unknown>
    value?: string
    source?: string
    client_time_sec?: string
    receive_time_sec?: string
    session_id?: string
    [key: string]: unknown
  }>
  cursor_next?: string
  cursor_prev?: string
}

/** Shape of the GET /v1/console/identity/{id} API response */
export interface IdentityResponse {
  id: string
  properties?: {
    default?: Record<string, string>
    computed?: Record<string, string>
    custom?: Record<string, string>
  }
  create_time?: string
  update_time?: string
}
