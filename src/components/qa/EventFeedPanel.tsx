import { useMemo, useState } from 'react'
import { useQASessionStore } from '../../store/qaSessionStore'
import { Card, Badge } from '../ui'
import { PollRing } from './PollRing'

function valueColor(val: unknown): string {
  if (val === null || val === undefined) return '#94a3b8' // gray
  if (typeof val === 'boolean') return '#d946ef'          // purple
  if (typeof val === 'number') return '#2563eb'            // blue
  if (typeof val === 'string') return '#16a34a'            // green
  return '#475569'                                         // default
}

/**
 * Trims a string and reports whether it looks structurally like a JSON object
 * or array. Used as a cheap gate before attempting a parse — the Satori SDK
 * serializes property updates as stringified JSON in the `value` field, often
 * with another stringified JSON nested inside.
 */
function looksLikeJson(s: string): boolean {
  const t = s.trim()
  if (t.length < 2) return false
  const head = t[0]
  const tail = t[t.length - 1]
  return (head === '{' && tail === '}') || (head === '[' && tail === ']')
}

/**
 * Recursively decode JSON strings inside `val`. The Flutter analytics service
 * frequently pre-stringifies map-typed properties before handing them to the
 * SDK, and the SDK then stringifies the outer envelope a second time — so a
 * single property update arrives at the QA tool wrapped twice. This walker
 * unwraps every layer it can parse, leaving primitives untouched and bailing
 * out cleanly on any parse failure.
 */
function deepParseJson(val: unknown, depth = 0): unknown {
  if (depth > 6) return val // guard against pathological nesting
  if (typeof val === 'string') {
    if (!looksLikeJson(val)) return val
    try {
      return deepParseJson(JSON.parse(val), depth + 1)
    } catch {
      return val
    }
  }
  if (Array.isArray(val)) return val.map(v => deepParseJson(v, depth + 1))
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(val)) out[k] = deepParseJson(v, depth + 1)
    return out
  }
  return val
}

/**
 * Render-safe stringifier with optional pretty-printing. Returns a `multiline`
 * flag so the caller can switch rendering to a wrapped <pre>-style cell when
 * the payload is structural. We never throw — exotic values (Symbol, BigInt,
 * function, circular refs) all fall back to a plain String() coercion.
 */
function formatValue(val: unknown): { text: string; multiline: boolean } {
  const decoded = deepParseJson(val)

  if (decoded === null) return { text: 'null', multiline: false }
  if (decoded === undefined) return { text: 'undefined', multiline: false }
  if (typeof decoded === 'string') return { text: `"${decoded}"`, multiline: false }
  if (typeof decoded === 'number' || typeof decoded === 'boolean') {
    return { text: String(decoded), multiline: false }
  }
  if (typeof decoded === 'bigint') return { text: `${decoded}n`, multiline: false }
  if (typeof decoded === 'symbol' || typeof decoded === 'function') {
    return { text: String(decoded), multiline: false }
  }

  // Object or array — pretty print and signal multi-line rendering.
  try {
    const pretty = JSON.stringify(decoded, null, 2)
    if (pretty === undefined) return { text: String(decoded), multiline: false }
    return { text: pretty, multiline: pretty.includes('\n') }
  } catch {
    return { text: String(decoded), multiline: false }
  }
}

/**
 * Heuristic: detect property-update sync rows that the Satori SDK ships
 * through the events endpoint. They typically carry a stringified JSON in
 * `value` whose parsed shape contains a top-level `custom` or `default` key —
 * the same envelope shape the identity endpoint returns. We can't pin this to
 * an event name yet because the SDK's wire name isn't documented in-tree; the
 * polling layer logs unique event names to the console so a QA engineer can
 * tell us the canonical name and we can tighten this later.
 */
function isPropertySync(event: { name: string; raw?: Record<string, unknown> }): boolean {
  const value = event.raw?.value
  if (typeof value !== 'string' || !looksLikeJson(value)) return false
  try {
    const parsed = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false
    return 'custom' in parsed || 'default' in parsed
  } catch {
    return false
  }
}

/** Visibility filter applied to the feed. */
type FeedFilter = 'all' | 'expected' | 'unexpected' | 'hideSyncs'

const FILTER_OPTIONS: { id: FeedFilter; label: string; title: string }[] = [
  { id: 'all', label: 'All', title: 'Show every received event' },
  { id: 'expected', label: 'Expected only', title: 'Only events present in the uploaded tracking plan' },
  { id: 'unexpected', label: 'Unexpected', title: 'Only events not present in the tracking plan' },
  { id: 'hideSyncs', label: 'Hide syncs', title: 'Hide identity-property sync rows so real events are easier to scan' },
]

export function EventFeedPanel() {
  const receivedEvents = useQASessionStore(s => s.receivedEvents)
  const checklist = useQASessionStore(s => s.checklist)
  const status = useQASessionStore(s => s.status)
  const flaggedEventProps = useQASessionStore(s => s.flaggedEventProps)
  const flagEventProp = useQASessionStore(s => s.flagEventProp)
  const unflagEventProp = useQASessionStore(s => s.unflagEventProp)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())
  const [editingFlag, setEditingFlag] = useState<{ eventId: string; key: string } | null>(null)
  const [expectedText, setExpectedText] = useState('')
  const [filter, setFilter] = useState<FeedFilter>('all')

  // Build lookup: eventName → checklist status
  const checklistStatus = useMemo(() => {
    const map = new Map<string, 'pending' | 'pass' | 'fail'>()
    for (const c of checklist) map.set(c.eventName, c.status)
    return map
  }, [checklist])

  // Build lookup: "eventId:key" → flagged prop
  const flaggedLookup = useMemo(() => {
    const map = new Map<string, { expectedValue: string }>()
    for (const f of flaggedEventProps) {
      map.set(`${f.eventId}:${f.propertyKey}`, { expectedValue: f.expectedValue })
    }
    return map
  }, [flaggedEventProps])

  // Event IDs that have at least one flagged property
  const eventIdsWithFlags = useMemo(() => {
    const ids = new Set<string>()
    for (const f of flaggedEventProps) ids.add(f.eventId)
    return ids
  }, [flaggedEventProps])

  const toggleExpand = (id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleFlag = (eventId: string, key: string) => {
    setEditingFlag({ eventId, key })
    setExpectedText('')
  }

  const handleSaveFlag = (eventId: string, eventName: string, key: string, actualValue: string) => {
    flagEventProp(eventId, eventName, key, actualValue, expectedText)
    setEditingFlag(null)
    setExpectedText('')
  }

  const handleUnflag = (eventId: string, key: string) => {
    unflagEventProp(eventId, key)
    if (editingFlag?.eventId === eventId && editingFlag?.key === key) {
      setEditingFlag(null)
      setExpectedText('')
    }
  }

  function getBadge(event: { id: string; name: string }) {
    const clStatus = checklistStatus.get(event.name)
    const isExpected = clStatus !== undefined

    if (!isExpected) return <Badge variant="warning" size="sm">unexpected</Badge>
    if (clStatus === 'fail') return <Badge variant="danger" size="sm">fail</Badge>
    if (eventIdsWithFlags.has(event.id)) return <Badge variant="warning" size="sm">data issue</Badge>
    if (clStatus === 'pass') return <Badge variant="success" size="sm">pass</Badge>
    return <Badge variant="neutral" size="sm">pending</Badge>
  }

  // Apply the active filter to the raw event stream. We compute this once per
  // filter/event change so the render loop below doesn't have to re-check each
  // event's expectedness on every keystroke in the flag editor.
  const visibleEvents = useMemo(() => {
    if (filter === 'all') return receivedEvents
    return receivedEvents.filter(event => {
      const isSync = isPropertySync(event)
      if (filter === 'hideSyncs') return !isSync
      const isExpected = checklistStatus.has(event.name)
      if (filter === 'expected') return isExpected
      if (filter === 'unexpected') return !isExpected
      return true
    })
  }, [receivedEvents, filter, checklistStatus])

  // Track whether the current visible set is fully expanded so we can flip the
  // toggle button label accordingly.
  const allVisibleExpanded =
    visibleEvents.length > 0 && visibleEvents.every(e => expandedIds.has(e.id))

  const handleToggleExpandAll = () => {
    if (allVisibleExpanded) {
      setExpandedIds(new Set())
    } else {
      setExpandedIds(new Set(visibleEvents.map(e => e.id)))
    }
  }

  return (
    <Card padding={false}>
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: '16px 16px 12px 16px',
        borderBottom: '1px solid #f1f5f9',
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}>
          <h3 style={{ fontWeight: 700, fontSize: 16, color: '#334155', margin: 0 }}>
            Event Feed
            <span style={{ color: '#94a3b8', fontWeight: 500, marginLeft: 6 }}>
              ({visibleEvents.length}
              {visibleEvents.length !== receivedEvents.length && (
                <> of {receivedEvents.length}</>
              )})
            </span>
          </h3>
          <button
            onClick={handleToggleExpandAll}
            disabled={visibleEvents.length === 0}
            title={allVisibleExpanded ? 'Collapse every visible event' : 'Expand every visible event'}
            style={{
              marginLeft: 8,
              fontSize: 12,
              fontWeight: 600,
              color: visibleEvents.length === 0 ? '#cbd5e1' : '#475569',
              border: '1px solid #e5e7eb',
              borderRadius: 6,
              padding: '4px 8px',
              background: '#f8fafc',
              cursor: visibleEvents.length === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            {allVisibleExpanded ? 'Collapse all' : 'Expand all'}
          </button>
          <div style={{ marginLeft: 'auto' }}>
            <PollRing />
          </div>
        </div>

        {/* Filter chips — let the QA engineer suppress noisy property-sync rows
            or narrow to just (un)expected events when scanning. */}
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {FILTER_OPTIONS.map(opt => {
            const isActive = filter === opt.id
            return (
              <button
                key={opt.id}
                onClick={() => setFilter(opt.id)}
                title={opt.title}
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: '3px 10px',
                  borderRadius: 999,
                  border: '1px solid',
                  borderColor: isActive ? '#111827' : '#e5e7eb',
                  background: isActive ? '#111827' : '#ffffff',
                  color: isActive ? '#ffffff' : '#475569',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>
      <div style={{
        maxHeight: 600,
        overflowY: 'auto',
      }}>
        {status === 'idle' && receivedEvents.length === 0 && (
          <div style={{ color: '#94a3b8', fontSize: 14, padding: 24, textAlign: 'center' }}>
            Start a session to begin capturing events.
          </div>
        )}

        {status === 'running' && receivedEvents.length === 0 && (
          <div style={{ color: '#94a3b8', fontSize: 14, padding: 24, textAlign: 'center' }}>
            Waiting for events...
          </div>
        )}

        {/* Filter narrowed the feed to nothing — explain rather than going blank. */}
        {receivedEvents.length > 0 && visibleEvents.length === 0 && (
          <div style={{ color: '#94a3b8', fontSize: 14, padding: 24, textAlign: 'center' }}>
            No events match the current filter.
          </div>
        )}

        {visibleEvents.map(event => {
          const isExpanded = expandedIds.has(event.id)
          const raw = event.raw || {}
          const value = raw.value as string | undefined
          const metadata = (raw.metadata ?? event.metadata) as Record<string, unknown> | undefined
          const metaEntries = metadata ? Object.entries(metadata) : []
          // Detect property-update sync rows so we can visually demote them.
          // They're not user-meaningful events; the IdentityPropsPanel already
          // surfaces the underlying state changes.
          const propSync = isPropertySync(event)

          return (
            <div key={event.id} style={{
              borderBottom: '1px solid #f1f5f9',
              // Subtle wash on property-sync rows so they recede visually.
              backgroundColor: propSync ? '#f8fafc' : 'transparent',
            }}>
              <div
                onClick={() => toggleExpand(event.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 16px',
                  fontSize: 13,
                  cursor: 'pointer',
                  userSelect: 'none',
                  opacity: propSync ? 0.75 : 1,
                }}
              >
                <span style={{
                  color: '#94a3b8',
                  fontSize: 10,
                  minWidth: 12,
                  transition: 'transform 0.15s',
                  transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                }}>
                  {'\u25B6'}
                </span>
                <span style={{
                  color: '#94a3b8',
                  fontSize: 11,
                  whiteSpace: 'nowrap',
                  minWidth: 70,
                }}>
                  {new Date(event.timestamp).toLocaleTimeString()}
                </span>
                <span style={{
                  fontWeight: 600,
                  flex: 1,
                  fontFamily: 'monospace',
                  fontSize: 13,
                  // Mute the name for property-sync rows so real analytics
                  // events remain the visually dominant rows.
                  color: propSync ? '#94a3b8' : 'inherit',
                  fontStyle: propSync ? 'italic' : 'normal',
                }}>
                  {/* Coerce defensively — polling already filters non-string
                      names, but rendering an object here would crash the panel. */}
                  {typeof event.name === 'string' ? event.name : String(event.name ?? '')}
                </span>
                {propSync
                  ? <Badge variant="neutral" size="sm">property sync</Badge>
                  : getBadge(event)}
              </div>

              {isExpanded && (
                <div style={{
                  padding: '4px 16px 10px 36px',
                  fontSize: 12,
                  color: '#475569',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}>
                  {value !== undefined && (() => {
                    const valueFlag = flaggedLookup.get(`${event.id}:value`)
                    const isValueFlagged = !!valueFlag
                    const isEditingValue = editingFlag?.eventId === event.id && editingFlag?.key === 'value'
                    const formatted = formatValue(value)

                    return (
                      <div>
                        <div style={{
                          display: 'flex',
                          // When the rendered value spans multiple lines, switch
                          // the row to top-align so the label stays anchored to
                          // the first line of the pretty-printed JSON block.
                          alignItems: formatted.multiline ? 'flex-start' : 'center',
                          gap: 12,
                        }}>
                          <span style={{
                            color: isValueFlagged ? '#dc2626' : '#94a3b8',
                            fontFamily: 'monospace',
                            whiteSpace: 'nowrap',
                          }}>
                            value
                          </span>
                          <span style={{
                            fontFamily: 'monospace',
                            flex: 1,
                            // Right-aligned single-line values stay compact; pretty
                            // JSON left-aligns and preserves indentation via pre-wrap.
                            textAlign: formatted.multiline ? 'left' : 'right',
                            whiteSpace: formatted.multiline ? 'pre-wrap' : 'normal',
                            wordBreak: 'break-word',
                            color: isValueFlagged ? '#dc2626' : valueColor(value),
                            textDecoration: isValueFlagged ? 'line-through' : 'none',
                          }}>
                            {formatted.text}
                          </span>
                          <button
                            onClick={e => {
                              e.stopPropagation()
                              if (isValueFlagged) handleUnflag(event.id, 'value')
                              else handleFlag(event.id, 'value')
                            }}
                            title={isValueFlagged ? 'Remove flag' : 'Flag as incorrect'}
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              fontSize: 12,
                              padding: '0 2px',
                              color: isValueFlagged ? '#dc2626' : '#cbd5e1',
                              flexShrink: 0,
                            }}
                          >
                            {'\u2691'}
                          </button>
                        </div>
                        {isValueFlagged && !isEditingValue && valueFlag.expectedValue && (
                          <div
                            onClick={e => {
                              e.stopPropagation()
                              setEditingFlag({ eventId: event.id, key: 'value' })
                              setExpectedText(valueFlag.expectedValue)
                            }}
                            style={{
                              paddingLeft: 12,
                              fontSize: 11,
                              color: '#16a34a',
                              cursor: 'pointer',
                              fontFamily: 'monospace',
                            }}
                            title="Click to edit expected value"
                          >
                            Expected: {valueFlag.expectedValue}
                          </div>
                        )}
                        {isEditingValue && (
                          <div
                            onClick={e => e.stopPropagation()}
                            style={{
                              display: 'flex',
                              gap: 4,
                              paddingLeft: 12,
                              marginTop: 2,
                              alignItems: 'center',
                            }}
                          >
                            <span style={{ fontSize: 11, color: '#16a34a', whiteSpace: 'nowrap' }}>Expected:</span>
                            <input
                              autoFocus
                              value={expectedText}
                              onChange={e => setExpectedText(e.target.value)}
                              onKeyDown={e => { if (e.key === 'Enter') handleSaveFlag(event.id, event.name, 'value', String(value)) }}
                              placeholder="Expected value"
                              style={{
                                flex: 1,
                                padding: '2px 6px',
                                border: '1px solid #bbf7d0',
                                borderRadius: 4,
                                fontSize: 11,
                                fontFamily: 'monospace',
                                outline: 'none',
                              }}
                            />
                            <button
                              onClick={() => handleSaveFlag(event.id, event.name, 'value', String(value))}
                              style={{
                                background: '#16a34a',
                                color: '#fff',
                                border: 'none',
                                borderRadius: 4,
                                padding: '2px 8px',
                                fontSize: 11,
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              Save
                            </button>
                            <button
                              onClick={() => { setEditingFlag(null); setExpectedText('') }}
                              style={{
                                background: 'none',
                                color: '#94a3b8',
                                border: '1px solid #e5e7eb',
                                borderRadius: 4,
                                padding: '2px 8px',
                                fontSize: 11,
                                cursor: 'pointer',
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })()}
                  {metaEntries.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 2 }}>
                      {metaEntries.map(([key, val]) => {
                        const flagKey = `${event.id}:${key}`
                        const flag = flaggedLookup.get(flagKey)
                        const isFlagged = !!flag
                        const isEditingThis = editingFlag?.eventId === event.id && editingFlag?.key === key
                        const formattedMeta = formatValue(val)

                        return (
                          <div key={key}>
                            <div style={{
                              display: 'flex',
                              alignItems: formattedMeta.multiline ? 'flex-start' : 'center',
                              gap: 12,
                            }}>
                              <span style={{
                                color: isFlagged ? '#dc2626' : '#94a3b8',
                                fontFamily: 'monospace',
                                whiteSpace: 'nowrap',
                              }}>
                                {key}
                              </span>
                              <span style={{
                                fontFamily: 'monospace',
                                wordBreak: 'break-word',
                                flex: 1,
                                textAlign: formattedMeta.multiline ? 'left' : 'right',
                                whiteSpace: formattedMeta.multiline ? 'pre-wrap' : 'normal',
                                color: isFlagged ? '#dc2626' : valueColor(val),
                                textDecoration: isFlagged ? 'line-through' : 'none',
                              }}>
                                {formattedMeta.text}
                              </span>
                              <button
                                onClick={e => {
                                  e.stopPropagation()
                                  if (isFlagged) handleUnflag(event.id, key)
                                  else handleFlag(event.id, key)
                                }}
                                title={isFlagged ? 'Remove flag' : 'Flag as incorrect'}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  cursor: 'pointer',
                                  fontSize: 12,
                                  padding: '0 2px',
                                  color: isFlagged ? '#dc2626' : '#cbd5e1',
                                  flexShrink: 0,
                                }}
                              >
                                {'\u2691'}
                              </button>
                            </div>

                            {/* Flagged: show expected value */}
                            {isFlagged && !isEditingThis && flag.expectedValue && (
                              <div
                                onClick={e => {
                                  e.stopPropagation()
                                  setEditingFlag({ eventId: event.id, key })
                                  setExpectedText(flag.expectedValue)
                                }}
                                style={{
                                  paddingLeft: 12,
                                  fontSize: 11,
                                  color: '#16a34a',
                                  cursor: 'pointer',
                                  fontFamily: 'monospace',
                                }}
                                title="Click to edit expected value"
                              >
                                Expected: {flag.expectedValue}
                              </div>
                            )}

                            {/* Expected value editor */}
                            {isEditingThis && (
                              <div
                                onClick={e => e.stopPropagation()}
                                style={{
                                  display: 'flex',
                                  gap: 4,
                                  paddingLeft: 12,
                                  marginTop: 2,
                                  alignItems: 'center',
                                }}
                              >
                                <span style={{ fontSize: 11, color: '#16a34a', whiteSpace: 'nowrap' }}>Expected:</span>
                                <input
                                  autoFocus
                                  value={expectedText}
                                  onChange={e => setExpectedText(e.target.value)}
                                  onKeyDown={e => { if (e.key === 'Enter') handleSaveFlag(event.id, event.name, key, String(val ?? '')) }}
                                  placeholder="Expected value"
                                  style={{
                                    flex: 1,
                                    padding: '2px 6px',
                                    border: '1px solid #bbf7d0',
                                    borderRadius: 4,
                                    fontSize: 11,
                                    fontFamily: 'monospace',
                                    outline: 'none',
                                  }}
                                />
                                <button
                                  onClick={() => handleSaveFlag(event.id, event.name, key, String(val ?? ''))}
                                  style={{
                                    background: '#16a34a',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: 4,
                                    padding: '2px 8px',
                                    fontSize: 11,
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Save
                                </button>
                                <button
                                  onClick={() => { setEditingFlag(null); setExpectedText('') }}
                                  style={{
                                    background: 'none',
                                    color: '#94a3b8',
                                    border: '1px solid #e5e7eb',
                                    borderRadius: 4,
                                    padding: '2px 8px',
                                    fontSize: 11,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Cancel
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                  {!value && metaEntries.length === 0 && (
                    <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>No additional details</span>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}
