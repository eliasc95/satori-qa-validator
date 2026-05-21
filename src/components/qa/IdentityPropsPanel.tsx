import { useMemo, useState } from 'react'
import { useQASessionStore } from '../../store/qaSessionStore'
import { useTrackingPlanStore } from '../../store/trackingPlanStore'
import { Card, Badge } from '../ui'
import { getStatusVariant } from '../../utils/statusVariants'
import type { StatusVariant } from '../../utils/statusVariants'

const variantColor: Record<StatusVariant, string> = {
  success: '#16a34a',
  danger: '#dc2626',
  warning: '#f59e0b',
  info: '#2563eb',
  neutral: '#94a3b8',
}

const ALL_STATUSES = '__all__'

/** Strip leading "N - " prefix and capitalize, e.g. "4 - done" → "Done" */
function shortLabel(raw: string): string {
  const stripped = raw.replace(/^\d+\s*[-–—]\s*/, '').trim()
  if (!stripped) return raw
  return stripped.charAt(0).toUpperCase() + stripped.slice(1)
}

export function IdentityPropsPanel() {
  const propertyChecklist = useQASessionStore(s => s.propertyChecklist)
  const unexpectedProperties = useQASessionStore(s => s.unexpectedProperties)
  const propertyChanges = useQASessionStore(s => s.propertyChanges)
  const status = useQASessionStore(s => s.status)
  const master = useTrackingPlanStore(s => s.master)

  const [selectedStatus, setSelectedStatus] = useState(ALL_STATUSES)

  // All identity properties from master with their raw Excel status
  const allProperties = useMemo(() => {
    if (!master) return []
    return master.identityProperties.map(p => ({
      propertyName: p.name,
      excelStatus: (p.status || '').trim().toLowerCase() || 'active',
      displayStatus: p.status || 'active',
    }))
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

  const isPreview = status === 'idle' && propertyChecklist.length === 0

  // Build checklist lookup for session mode
  const checklistByName = useMemo(() => {
    const map = new Map<string, { status: 'not_set' | 'set'; value: string | null }>()
    for (const item of propertyChecklist) map.set(item.propertyName, { status: item.status, value: item.value })
    return map
  }, [propertyChecklist])

  // Filter properties by selected status
  const filteredProperties = selectedStatus === ALL_STATUSES
    ? allProperties
    : allProperties.filter(p => p.excelStatus === selectedStatus)

  const unsortedItems = filteredProperties.map(p => {
    const match = isPreview ? null : checklistByName.get(p.propertyName)
    return {
      propertyName: p.propertyName,
      status: match?.status ?? 'not_set' as const,
      value: match?.value ?? null,
      displayStatus: p.displayStatus,
    }
  })

  // Sort: not_set items first, set items sink to bottom
  const displayItems = [...unsortedItems].sort((a, b) => {
    if (a.status === b.status) return 0
    return a.status === 'not_set' ? -1 : 1
  })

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
        title={`Expected Identity Properties${isPreview ? ` (${filteredProperties.length})` : ''}`}
        padding={false}
      >
        <div style={{ maxHeight: 300, overflowY: 'auto' }}>
          {displayItems.length === 0 && (
            <div style={{
              color: '#94a3b8',
              fontSize: 14,
              padding: 24,
              textAlign: 'center'
            }}>
              {allProperties.length === 0
                ? 'Upload a tracking plan to see expected identity properties.'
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
                color: item.status === 'set' ? '#16a34a' : '#cbd5e1',
              }}>
                {item.status === 'set' ? '\u2713' : '\u25CB'}
              </span>
              <span style={{
                fontFamily: 'monospace',
                fontSize: 13,
                color: item.status === 'set' ? '#16a34a' : '#334155',
              }}>
                {item.propertyName}
              </span>
              <span style={{ fontSize: 10, color: variantColor[getStatusVariant(item.displayStatus)] }}>
                ({shortLabel(item.displayStatus)})
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto', flexShrink: 0 }}>
                {item.status === 'set' && item.value && (
                  <span style={{
                    color: '#475569',
                    fontSize: 12,
                    maxWidth: 200,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }} title={item.value}>
                    {item.value}
                  </span>
                )}
                <Badge
                  variant={item.status === 'set' ? 'success' : 'neutral'}
                  size="sm"
                >
                  {item.status === 'set' ? 'set' : 'not set'}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {propertyChanges.length > 0 && (
        <Card
          title={`Property Changes (${propertyChanges.length})`}
          padding={false}
        >
          <div style={{ maxHeight: 200, overflowY: 'auto' }}>
            {[...propertyChanges].reverse().map((change, i) => (
              <div key={`${change.propertyName}-${change.changedAt}-${i}`} style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 16px',
                borderBottom: '1px solid #f1f5f9',
                fontSize: 13,
              }}>
                <span style={{
                  fontFamily: 'monospace',
                  fontWeight: 600,
                  color: '#334155',
                  minWidth: 120,
                }}>
                  {change.propertyName}
                </span>
                <span style={{ color: '#94a3b8', fontSize: 12 }}>
                  {change.oldValue}
                </span>
                <span style={{ color: '#64748b', fontSize: 12 }}>
                  {'\u2192'}
                </span>
                <span style={{ color: '#2563eb', fontSize: 12, fontWeight: 600 }}>
                  {change.newValue}
                </span>
                <span style={{ color: '#94a3b8', fontSize: 11, marginLeft: 'auto' }}>
                  {new Date(change.changedAt).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {unexpectedProperties.length > 0 && (
        <Card
          title={`Unexpected Properties (${unexpectedProperties.length})`}
          padding={false}
        >
          <div style={{ maxHeight: 200, overflowY: 'auto' }}>
            {unexpectedProperties.map(prop => (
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
                  maxWidth: 250,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }} title={prop.value}>
                  {prop.value}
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
