import { useMemo, useState } from 'react'
import { useQASessionStore } from '../../store/qaSessionStore'
import { useTrackingPlanStore } from '../../store/trackingPlanStore'
import { Card, Badge } from '../ui'
import type { MatchStatus } from '../../types/qa'

const ALL_STATUSES = '__all__'

/** Sort priority: fail first, pending second, pass last */
const STATUS_SORT_ORDER: Record<MatchStatus, number> = {
  fail: 0,
  pending: 1,
  pass: 2,
}

/** Strip leading "N - " prefix and capitalize, e.g. "4 - done" → "Done" */
function shortLabel(raw: string): string {
  const stripped = raw.replace(/^\d+\s*[-–—]\s*/, '').trim()
  if (!stripped) return raw
  return stripped.charAt(0).toUpperCase() + stripped.slice(1)
}

export function ChecklistPanel() {
  const checklist = useQASessionStore(s => s.checklist)
  const unexpectedEvents = useQASessionStore(s => s.unexpectedEvents)
  const status = useQASessionStore(s => s.status)
  const setEventValidation = useQASessionStore(s => s.setEventValidation)
  const flaggedEventProps = useQASessionStore(s => s.flaggedEventProps)
  const master = useTrackingPlanStore(s => s.master)


  const [selectedStatus, setSelectedStatus] = useState(ALL_STATUSES)
  const [editingNote, setEditingNote] = useState<string | null>(null)
  const [noteText, setNoteText] = useState('')

  // All events from master with their raw Excel status
  const allEvents = useMemo(() => {
    if (!master) return []
    return master.events.map(e => ({
      eventName: e.name,
      excelStatus: (e.status || '').trim().toLowerCase() || 'active',
      displayStatus: e.status || 'active',
    }))
  }, [master])

  // Unique statuses sorted alphabetically, with counts
  const statusOptions = useMemo(() => {
    const counts = new Map<string, { display: string; count: number }>()
    for (const e of allEvents) {
      const existing = counts.get(e.excelStatus)
      if (existing) existing.count++
      else counts.set(e.excelStatus, { display: e.displayStatus, count: 1 })
    }
    return [...counts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, val]) => ({ key, display: shortLabel(val.display), count: val.count }))
  }, [allEvents])

  const isPreview = status === 'idle' && checklist.length === 0

  // Build checklist lookup for session mode
  const checklistByName = useMemo(() => {
    const map = new Map<string, { status: MatchStatus; failNote: string }>()
    for (const item of checklist) map.set(item.eventName, { status: item.status, failNote: item.failNote })
    return map
  }, [checklist])

  // Event names that have flagged properties (for data issue indicator)
  const eventNamesWithFlags = useMemo(() => {
    const names = new Set<string>()
    for (const f of flaggedEventProps) names.add(f.eventName)
    return names
  }, [flaggedEventProps])

  // Filter events by selected status
  const filteredEvents = selectedStatus === ALL_STATUSES
    ? allEvents
    : allEvents.filter(e => e.excelStatus === selectedStatus)

  const unsortedItems = filteredEvents.map(e => {
    const match = isPreview ? null : checklistByName.get(e.eventName)
    const matchStatus = match?.status ?? 'pending' as const
    const hasDataIssue = eventNamesWithFlags.has(e.eventName)
    return {
      eventName: e.eventName,
      status: matchStatus,
      failNote: match?.failNote ?? '',
      displayStatus: e.displayStatus,
      hasDataIssue,
    }
  })

  // Sort: fail/data issue first → pending → pass last
  const displayItems = [...unsortedItems].sort((a, b) => {
    const aOrder = (a.hasDataIssue && a.status === 'pass') ? STATUS_SORT_ORDER.fail : STATUS_SORT_ORDER[a.status]
    const bOrder = (b.hasDataIssue && b.status === 'pass') ? STATUS_SORT_ORDER.fail : STATUS_SORT_ORDER[b.status]
    return aOrder - bOrder
  })

  const passCount = checklist.filter(c => c.status === 'pass').length
  const failCount = checklist.filter(c => c.status === 'fail').length

  const handleFail = (eventName: string) => {
    setEditingNote(eventName)
    setNoteText('')
  }

  const handlePass = (eventName: string) => {
    setEventValidation(eventName, 'pass')
    if (editingNote === eventName) {
      setEditingNote(null)
      setNoteText('')
    }
  }

  const handleSaveNote = (eventName: string) => {
    setEventValidation(eventName, 'fail', noteText)
    setEditingNote(null)
    setNoteText('')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Stats grid removed — the top-of-page StatBar owns these counts now. */}

      {/* Status filter dropdown */}
      {allEvents.length > 0 && (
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
            <option value={ALL_STATUSES}>All ({allEvents.length})</option>
            {statusOptions.map(opt => (
              <option key={opt.key} value={opt.key}>
                {opt.display} ({opt.count})
              </option>
            ))}
          </select>
        </div>
      )}

      <Card title={`Expected Events Checklist${isPreview ? ` (${filteredEvents.length})` : ` (${passCount + failCount}/${checklist.length})`}`} padding={false}>
        <div style={{ maxHeight: 420, overflowY: 'auto' }}>
          {displayItems.length === 0 && (
            <div style={{ color: '#94a3b8', fontSize: 14, padding: 24, textAlign: 'center' }}>
              {allEvents.length === 0
                ? 'Upload a tracking plan to see expected events.'
                : 'No events match the selected filter.'}
            </div>
          )}

          {displayItems.map(item => {
            const isReceived = item.status !== 'pending'
            const isEditing = editingNote === item.eventName

            return (
              <div key={item.eventName} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 16px',
                  fontSize: 13,
                }}>
                  {/* Status icon */}
                  <span style={{
                    fontSize: 16,
                    width: 20,
                    textAlign: 'center',
                    flexShrink: 0,
                    color: item.status === 'pass' ? '#16a34a'
                      : item.status === 'fail' ? '#dc2626'
                      : '#cbd5e1',
                  }}>
                    {item.status === 'pass' ? '\u2713'
                      : item.status === 'fail' ? '\u2717'
                      : '\u25CB'}
                  </span>

                  {/* Event name */}
                  <span style={{
                    fontFamily: 'monospace',
                    fontSize: 13,
                    color: item.status === 'pass' ? '#16a34a'
                      : item.status === 'fail' ? '#dc2626'
                      : '#334155',
                  }}>
                    {item.eventName}
                  </span>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto', flexShrink: 0 }}>
                    {/* Pass/Fail toggle buttons — only for received events */}
                    {isReceived && !isPreview && (
                      <>
                        <button
                          onClick={() => handlePass(item.eventName)}
                          title="Mark as pass"
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: 14,
                            padding: '0 2px',
                            color: item.status === 'pass' ? '#16a34a' : '#cbd5e1',
                          }}
                        >
                          {'\u2713'}
                        </button>
                        <button
                          onClick={() => item.status === 'fail' ? handlePass(item.eventName) : handleFail(item.eventName)}
                          title={item.status === 'fail' ? 'Clear fail' : 'Mark as fail'}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: 14,
                            padding: '0 2px',
                            color: item.status === 'fail' ? '#dc2626' : '#cbd5e1',
                          }}
                        >
                          {'\u2717'}
                        </button>
                      </>
                    )}

                    <span style={{ fontSize: 11, color: '#94a3b8' }}>
                      {shortLabel(item.displayStatus)}
                    </span>
                    {item.hasDataIssue && item.status === 'pass' && (
                      <Badge variant="warning" size="sm">data issue</Badge>
                    )}
                    <Badge
                      variant={item.status === 'pass' ? 'success'
                        : item.status === 'fail' ? 'danger'
                        : 'neutral'}
                      size="sm"
                    >
                      {item.status}
                    </Badge>
                  </div>
                </div>

                {/* Fail note display */}
                {item.status === 'fail' && item.failNote && !isEditing && (
                  <div
                    onClick={() => { setEditingNote(item.eventName); setNoteText(item.failNote) }}
                    style={{
                      padding: '2px 16px 8px 44px',
                      fontSize: 12,
                      color: '#dc2626',
                      cursor: 'pointer',
                    }}
                    title="Click to edit note"
                  >
                    {item.failNote}
                  </div>
                )}

                {/* Fail note editor */}
                {isEditing && (
                  <div style={{
                    display: 'flex',
                    gap: 6,
                    padding: '2px 16px 8px 44px',
                    alignItems: 'center',
                  }}>
                    <input
                      autoFocus
                      value={noteText}
                      onChange={e => setNoteText(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') handleSaveNote(item.eventName) }}
                      placeholder="Why did this fail?"
                      style={{
                        flex: 1,
                        padding: '4px 8px',
                        border: '1px solid #fca5a5',
                        borderRadius: 6,
                        fontSize: 12,
                        outline: 'none',
                      }}
                    />
                    <button
                      onClick={() => handleSaveNote(item.eventName)}
                      style={{
                        background: '#dc2626',
                        color: '#fff',
                        border: 'none',
                        borderRadius: 6,
                        padding: '4px 10px',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Save
                    </button>
                    <button
                      onClick={() => { setEditingNote(null); setNoteText('') }}
                      style={{
                        background: 'none',
                        color: '#94a3b8',
                        border: '1px solid #e5e7eb',
                        borderRadius: 6,
                        padding: '4px 10px',
                        fontSize: 12,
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
      </Card>

      {unexpectedEvents.length > 0 && (
        <Card title={`Unexpected Events (${unexpectedEvents.length})`} padding={false}>
          <div style={{ maxHeight: 200, overflowY: 'auto' }}>
            {unexpectedEvents.map(evt => (
              <div key={evt.name} style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 16px',
                borderBottom: '1px solid #f1f5f9',
                fontSize: 13,
              }}>
                <span style={{ flex: 1, fontFamily: 'monospace' }}>{evt.name}</span>
                <Badge variant="warning" size="sm">{evt.count}x</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
