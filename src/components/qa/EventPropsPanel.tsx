import { useMemo, useState } from 'react'
import { useQASessionStore } from '../../store/qaSessionStore'
import { useTrackingPlanStore } from '../../store/trackingPlanStore'
import { Card, Badge } from '../ui'

const ALL_STATUSES = '__all__'

/** Strip leading "N - " prefix and capitalize, e.g. "4 - done" → "Done" */
function shortLabel(raw: string): string {
  const stripped = raw.replace(/^\d+\s*[-–—]\s*/, '').trim()
  if (!stripped) return raw
  return stripped.charAt(0).toUpperCase() + stripped.slice(1)
}

export function EventPropsPanel() {
  const eventPropChecklist = useQASessionStore(s => s.eventPropChecklist)
  const unexpectedEventProps = useQASessionStore(s => s.unexpectedEventProps)
  const status = useQASessionStore(s => s.status)
  const master = useTrackingPlanStore(s => s.master)

  const [selectedStatus, setSelectedStatus] = useState(ALL_STATUSES)

  // All deduplicated event properties from master with their raw Excel status
  const allProperties = useMemo(() => {
    if (!master) return []
    const seen = new Set<string>()
    const result: { propertyName: string; excelStatus: string; displayStatus: string }[] = []
    for (const event of master.events) {
      for (const prop of event.properties) {
        if (!seen.has(prop.name)) {
          seen.add(prop.name)
          result.push({
            propertyName: prop.name,
            excelStatus: (prop.status || '').trim().toLowerCase() || 'active',
            displayStatus: prop.status || 'active',
          })
        }
      }
    }
    return result
  }, [master])

  // Unique statuses sorted alphabetically, with counts
  const statusOptions = useMemo(() => {
    const counts = new Map<string, { display: string; count: number }>()
    for (const p of allProperties) {
      const existing = counts.get(p.excelStatus)
      if (existing) existing.count++
      else counts.set(p.excelStatus, { display: p.displayStatus, count: 1 })
    }
    return [...counts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, val]) => ({ key, display: shortLabel(val.display), count: val.count }))
  }, [allProperties])

  const isPreview = status === 'idle' && eventPropChecklist.length === 0

  // Build checklist lookup for session mode
  const checklistByName = useMemo(() => {
    const map = new Map<string, { status: 'pending' | 'seen'; firstValue: string | null; firstSeenInEvent: string | null }>()
    for (const item of eventPropChecklist) map.set(item.propertyName, { status: item.status, firstValue: item.firstValue, firstSeenInEvent: item.firstSeenInEvent })
    return map
  }, [eventPropChecklist])

  // Filter properties by selected status
  const filteredProperties = selectedStatus === ALL_STATUSES
    ? allProperties
    : allProperties.filter(p => p.excelStatus === selectedStatus)

  const unsortedItems = filteredProperties.map(p => {
    const match = isPreview ? null : checklistByName.get(p.propertyName)
    return {
      propertyName: p.propertyName,
      status: match?.status ?? 'pending' as const,
      firstValue: match?.firstValue ?? null,
      firstSeenInEvent: match?.firstSeenInEvent ?? null,
      displayStatus: p.displayStatus,
    }
  })

  // Sort: pending first, seen sinks to bottom
  const displayItems = [...unsortedItems].sort((a, b) => {
    if (a.status === b.status) return 0
    return a.status === 'pending' ? -1 : 1
  })

  const seenCount = eventPropChecklist.filter(p => p.status === 'seen').length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Stats grid removed — the top-of-page StatBar owns these counts now. */}

      {/* Status filter dropdown */}
      {allProperties.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
            Filter by status
          </label>
          <select
            value={selectedStatus}
            onChange={e => setSelectedStatus(e.target.value)}
            style={{
              padding: '5px 8px',
              borderRadius: 6,
              border: '1px solid #cbd5e1',
              fontSize: 13,
              color: '#334155',
              backgroundColor: '#fff',
              cursor: 'pointer',
              outline: 'none',
            }}
          >
            <option value={ALL_STATUSES}>All ({allProperties.length})</option>
            {statusOptions.map(opt => (
              <option key={opt.key} value={opt.key}>
                {opt.display} ({opt.count})
              </option>
            ))}
          </select>
        </div>
      )}

      <Card
        title={`Event Properties${isPreview
          ? ` (${filteredProperties.length})`
          : ` (${seenCount}/${eventPropChecklist.length})`}`}
        padding={false}
      >
        <div style={{ maxHeight: 350, overflowY: 'auto' }}>
          {displayItems.length === 0 && (
            <div style={{
              color: '#94a3b8',
              fontSize: 14,
              padding: 24,
              textAlign: 'center'
            }}>
              {allProperties.length === 0
                ? 'Upload a tracking plan to see expected event properties.'
                : 'No properties match the selected filter.'}
            </div>
          )}

          {displayItems.map(item => (
            <div key={item.propertyName} style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 16px',
              borderBottom: '1px solid #f1f5f9',
              fontSize: 13,
            }}>
              <span style={{
                fontSize: 16,
                width: 20,
                textAlign: 'center',
                flexShrink: 0,
                color: item.status === 'seen' ? '#16a34a' : '#cbd5e1',
              }}>
                {item.status === 'seen' ? '\u2713' : '\u25CB'}
              </span>
              <span style={{
                fontFamily: 'monospace',
                fontSize: 13,
                color: item.status === 'seen' ? '#16a34a' : '#334155',
              }}>
                {item.propertyName}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto', flexShrink: 0 }}>
                {item.status === 'seen' && item.firstSeenInEvent && (
                  <span style={{
                    color: '#475569',
                    fontSize: 11,
                    maxWidth: 150,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }} title={`via ${item.firstSeenInEvent}`}>
                    via {item.firstSeenInEvent}
                  </span>
                )}
                {item.status === 'seen' && item.firstValue && (
                  <span style={{
                    color: '#475569',
                    fontSize: 12,
                    maxWidth: 150,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }} title={item.firstValue}>
                    {item.firstValue}
                  </span>
                )}
                <span style={{ fontSize: 11, color: '#94a3b8' }}>
                  {shortLabel(item.displayStatus)}
                </span>
                <Badge
                  variant={item.status === 'seen' ? 'success' : 'neutral'}
                  size="sm"
                >
                  {item.status === 'seen' ? 'seen' : 'pending'}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {unexpectedEventProps.length > 0 && (
        <Card
          title={`Unexpected Metadata Properties (${unexpectedEventProps.length})`}
          padding={false}
        >
          <div style={{ maxHeight: 200, overflowY: 'auto' }}>
            {unexpectedEventProps.map(prop => (
              <div key={prop.name} style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 16px',
                borderBottom: '1px solid #f1f5f9',
                fontSize: 13,
              }}>
                <span style={{
                  flex: 1,
                  fontFamily: 'monospace',
                  fontWeight: 600,
                  color: '#334155',
                }}>
                  {prop.name}
                </span>
                <span style={{
                  color: '#475569',
                  fontSize: 12,
                  maxWidth: 150,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }} title={prop.value}>
                  {prop.value}
                </span>
                <span style={{
                  color: '#94a3b8',
                  fontSize: 11,
                }} title={prop.firstSeenInEvent}>
                  via {prop.firstSeenInEvent}
                </span>
                <Badge variant="warning" size="sm">unexpected</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
