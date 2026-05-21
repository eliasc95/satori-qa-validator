import { useMemo } from 'react'
import { useQASessionStore } from '../../store/qaSessionStore'

/**
 * Consolidated metrics strip across the top of the QA validator. Replaces the
 * three separate StatsGrid blocks that used to live above each checklist
 * panel — keeping them all in one row reclaims vertical space and lets the QA
 * engineer see overall session health at a glance regardless of which tab is
 * active in the inspector pane.
 */
export function StatBar() {
  const checklist = useQASessionStore(s => s.checklist)
  const unexpectedEvents = useQASessionStore(s => s.unexpectedEvents)
  const propertyChecklist = useQASessionStore(s => s.propertyChecklist)
  const unexpectedProperties = useQASessionStore(s => s.unexpectedProperties)
  const eventPropChecklist = useQASessionStore(s => s.eventPropChecklist)
  const unexpectedEventProps = useQASessionStore(s => s.unexpectedEventProps)

  const eventMetrics = useMemo(() => {
    const pass = checklist.filter(c => c.status === 'pass').length
    const fail = checklist.filter(c => c.status === 'fail').length
    const pending = checklist.filter(c => c.status === 'pending').length
    const total = checklist.length
    const completion = total > 0 ? Math.round(((pass + fail) / total) * 100) : 0
    return { pass, fail, pending, total, unexpected: unexpectedEvents.length, completion }
  }, [checklist, unexpectedEvents])

  const identityMetrics = useMemo(() => {
    const set = propertyChecklist.filter(p => p.status === 'set').length
    const total = propertyChecklist.length
    const notSet = total - set
    const completion = total > 0 ? Math.round((set / total) * 100) : 0
    return { set, notSet, total, unexpected: unexpectedProperties.length, completion }
  }, [propertyChecklist, unexpectedProperties])

  const propMetrics = useMemo(() => {
    const seen = eventPropChecklist.filter(p => p.status === 'seen').length
    const total = eventPropChecklist.length
    const pending = total - seen
    const completion = total > 0 ? Math.round((seen / total) * 100) : 0
    return { seen, pending, total, unexpected: unexpectedEventProps.length, completion }
  }, [eventPropChecklist, unexpectedEventProps])

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
      gap: 12,
      marginTop: 16,
    }}>
      <SummaryCard
        title="Events"
        completion={eventMetrics.completion}
        accent="#16a34a"
        cells={[
          { label: 'Pass', value: eventMetrics.pass, color: '#16a34a' },
          { label: 'Fail', value: eventMetrics.fail, color: eventMetrics.fail > 0 ? '#dc2626' : '#6b7280' },
          { label: 'Pending', value: eventMetrics.pending, color: eventMetrics.pending > 0 ? '#f59e0b' : '#6b7280' },
          { label: 'Unexpected', value: eventMetrics.unexpected, color: eventMetrics.unexpected > 0 ? '#f59e0b' : '#6b7280' },
        ]}
      />
      <SummaryCard
        title="Identity Properties"
        completion={identityMetrics.completion}
        accent="#2563eb"
        cells={[
          { label: 'Set', value: identityMetrics.set, color: '#16a34a' },
          { label: 'Not Set', value: identityMetrics.notSet, color: identityMetrics.notSet > 0 ? '#dc2626' : '#6b7280' },
          { label: 'Unexpected', value: identityMetrics.unexpected, color: identityMetrics.unexpected > 0 ? '#f59e0b' : '#6b7280' },
        ]}
      />
      <SummaryCard
        title="Event Properties"
        completion={propMetrics.completion}
        accent="#2563eb"
        cells={[
          { label: 'Seen', value: propMetrics.seen, color: '#16a34a' },
          { label: 'Pending', value: propMetrics.pending, color: propMetrics.pending > 0 ? '#dc2626' : '#6b7280' },
          { label: 'Unexpected', value: propMetrics.unexpected, color: propMetrics.unexpected > 0 ? '#f59e0b' : '#6b7280' },
        ]}
      />
    </div>
  )
}

interface SummaryCardCell {
  label: string
  value: number | string
  color: string
}

interface SummaryCardProps {
  title: string
  completion: number
  accent: string
  cells: SummaryCardCell[]
}

/**
 * One of the three top-of-page summary cards. Pulls together a title, a
 * compact metric grid, and a progress bar so the engineer can see both the
 * raw counts and overall completion in one glance per area.
 */
function SummaryCard({ title, completion, accent, cells }: SummaryCardProps) {
  return (
    <div style={{
      border: '1px solid #e5e7eb',
      borderRadius: 12,
      backgroundColor: '#ffffff',
      padding: 12,
      display: 'flex',
      flexDirection: 'column',
      gap: 10,
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 8,
      }}>
        <div style={{
          fontSize: 12,
          fontWeight: 700,
          color: '#475569',
          textTransform: 'uppercase',
          letterSpacing: 0.4,
        }}>
          {title}
        </div>
        <div style={{
          fontSize: 18,
          fontWeight: 800,
          color: accent,
          fontVariantNumeric: 'tabular-nums',
        }}>
          {completion}%
        </div>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))`,
        gap: 8,
      }}>
        {cells.map(cell => (
          <div key={cell.label} style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}>
            <div style={{ fontSize: 11, color: '#6b7280' }}>{cell.label}</div>
            <div style={{
              fontSize: 18,
              fontWeight: 700,
              color: cell.color,
              fontVariantNumeric: 'tabular-nums',
            }}>
              {cell.value}
            </div>
          </div>
        ))}
      </div>

      <div
        role="progressbar"
        aria-valuenow={completion}
        aria-valuemin={0}
        aria-valuemax={100}
        style={{
          height: 4,
          backgroundColor: '#f1f5f9',
          borderRadius: 2,
          overflow: 'hidden',
        }}
      >
        <div style={{
          width: `${completion}%`,
          height: '100%',
          backgroundColor: accent,
          transition: 'width 0.2s ease',
        }} />
      </div>
    </div>
  )
}
