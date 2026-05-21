import { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Card, StatsGrid, Badge, Table, ErrorTable, SecondaryButton } from '../ui'
import type { TableColumn } from '../ui'
import { Stat } from '../stat'
import { ToastContainer } from '../toast'
import { useToast } from '../../hooks/useToast'
import { downloadQAReport } from '../../utils/qaExport'
import {
  computeVerdict,
  computeDuration,
  formatReportTimestamp,
  generateClipboardSummary,
  downloadQAReportCSV,
  type Verdict,
} from '../../utils/qaReportExport'
import type {
  SessionSummary,
  ChecklistItem,
  FlaggedEventProp,
  PropertyChecklistItem,
  EventPropChecklistItem,
  UnexpectedEvent,
  UnexpectedProperty,
  UnexpectedEventProp,
  ReceivedEvent,
} from '../../types/qa'

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function ProgressBar({ percent, style }: { percent: number; style?: React.CSSProperties }) {
  const barColor = percent === 100 ? '#16a34a' : percent >= 50 ? '#f59e0b' : '#dc2626'
  return (
    <div style={{ height: 6, borderRadius: 3, backgroundColor: '#f3f4f6', overflow: 'hidden', ...style }}>
      <div style={{ height: '100%', width: `${percent}%`, backgroundColor: barColor, borderRadius: 3 }} />
    </div>
  )
}

function CollapsibleSection({
  title,
  count,
  defaultOpen = false,
  children,
}: {
  title: string
  count: number
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div style={{ marginTop: 16 }}>
      <div
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: 8,
          cursor: 'pointer', userSelect: 'none',
          padding: '10px 0',
          borderBottom: '1px solid #e5e7eb',
        }}
      >
        <span style={{
          fontSize: 10, color: '#94a3b8',
          transition: 'transform 0.15s',
          transform: open ? 'rotate(90deg)' : 'rotate(0deg)',
          display: 'inline-block',
        }}>
          {'\u25B6'}
        </span>
        <h3 style={{ fontSize: 15, fontWeight: 600, color: '#475569', margin: 0 }}>
          {title}
        </h3>
        <Badge variant="neutral" size="sm">{count}</Badge>
      </div>
      {open && <div style={{ marginTop: 12 }}>{children}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Verdict styling
// ---------------------------------------------------------------------------

const verdictConfig: Record<Verdict, { bg: string; border: string; color: string; label: string }> = {
  pass: { bg: '#dcfce7', border: '#bbf7d0', color: '#16a34a', label: 'All validations passed' },
  fail: { bg: '#fef2f2', border: '#fecaca', color: '#dc2626', label: 'Validation issues detected' },
  incomplete: { bg: '#fef3c7', border: '#fde68a', color: '#f59e0b', label: 'Incomplete — missing expected items' },
}

// ---------------------------------------------------------------------------
// Column definitions
// ---------------------------------------------------------------------------

const failedEventsColumns: TableColumn<ChecklistItem>[] = [
  {
    key: 'eventName', header: 'Event Name',
    render: (_, row) => <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{row.eventName}</span>,
  },
  {
    key: 'status', header: 'Status', width: 80,
    render: () => <Badge variant="danger" size="sm">FAIL</Badge>,
  },
  {
    key: 'failNote', header: 'Fail Note',
    render: (_, row) => row.failNote || <span style={{ color: '#94a3b8' }}>-</span>,
  },
  {
    key: 'when', header: 'When',
    render: (_, row) => row.excelEvent.when,
  },
  {
    key: 'feature', header: 'Feature',
    render: (_, row) => row.excelEvent.feature,
  },
]

const flaggedPropsColumns: TableColumn<FlaggedEventProp>[] = [
  {
    key: 'eventName', header: 'Event',
    render: (_, row) => <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{row.eventName}</span>,
  },
  {
    key: 'propertyKey', header: 'Property',
    render: (_, row) => <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{row.propertyKey}</span>,
  },
  {
    key: 'actualValue', header: 'Actual',
    render: (_, row) => <span style={{ color: '#dc2626', fontFamily: 'monospace', fontSize: 13 }}>{row.actualValue}</span>,
  },
  {
    key: 'expectedValue', header: 'Expected',
    render: (_, row) => <span style={{ color: '#16a34a', fontFamily: 'monospace', fontSize: 13 }}>{row.expectedValue}</span>,
  },
]

const checklistColumns: TableColumn<ChecklistItem>[] = [
  {
    key: 'status', header: 'Status', width: 90,
    render: (_, row) => {
      const v = row.status === 'pass' ? 'success' : row.status === 'fail' ? 'danger' : 'warning'
      return <Badge variant={v} size="sm">{row.status.toUpperCase()}</Badge>
    },
  },
  {
    key: 'eventName', header: 'Event Name',
    render: (_, row) => <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{row.eventName}</span>,
  },
  { key: 'when', header: 'When', render: (_, row) => row.excelEvent.when },
  { key: 'feature', header: 'Feature', render: (_, row) => row.excelEvent.feature },
  { key: 'action', header: 'Action', render: (_, row) => row.excelEvent.action },
  {
    key: 'failNote', header: 'Note',
    render: (_, row) => row.failNote
      ? <span style={{ color: '#dc2626' }}>{row.failNote}</span>
      : <span style={{ color: '#94a3b8' }}>-</span>,
  },
  {
    key: 'matchedAt', header: 'Matched At', width: 110,
    render: (_, row) => row.matchedAt
      ? new Date(row.matchedAt).toLocaleTimeString()
      : <span style={{ color: '#94a3b8' }}>-</span>,
  },
]

const propertyColumns: TableColumn<PropertyChecklistItem>[] = [
  {
    key: 'status', header: 'Status', width: 90,
    render: (_, row) => (
      <Badge variant={row.status === 'set' ? 'success' : 'danger'} size="sm">
        {row.status === 'set' ? 'SET' : 'NOT SET'}
      </Badge>
    ),
  },
  {
    key: 'propertyName', header: 'Property',
    render: (_, row) => <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{row.propertyName}</span>,
  },
  {
    key: 'value', header: 'Current Value',
    render: (_, row) => row.value ?? <span style={{ color: '#94a3b8' }}>-</span>,
  },
  {
    key: 'matchedAt', header: 'Matched At', width: 110,
    render: (_, row) => row.matchedAt
      ? new Date(row.matchedAt).toLocaleTimeString()
      : <span style={{ color: '#94a3b8' }}>-</span>,
  },
]

const eventPropColumns: TableColumn<EventPropChecklistItem>[] = [
  {
    key: 'status', header: 'Status', width: 90,
    render: (_, row) => (
      <Badge variant={row.status === 'seen' ? 'success' : 'warning'} size="sm">
        {row.status === 'seen' ? 'SEEN' : 'PENDING'}
      </Badge>
    ),
  },
  {
    key: 'propertyName', header: 'Property',
    render: (_, row) => <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{row.propertyName}</span>,
  },
  {
    key: 'firstValue', header: 'First Value',
    render: (_, row) => row.firstValue ?? <span style={{ color: '#94a3b8' }}>-</span>,
  },
  {
    key: 'firstSeenInEvent', header: 'First Seen In',
    render: (_, row) => row.firstSeenInEvent
      ? <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{row.firstSeenInEvent}</span>
      : <span style={{ color: '#94a3b8' }}>-</span>,
  },
  {
    key: 'matchedAt', header: 'Matched At', width: 110,
    render: (_, row) => row.matchedAt
      ? new Date(row.matchedAt).toLocaleTimeString()
      : <span style={{ color: '#94a3b8' }}>-</span>,
  },
]

const unexpectedEventColumns: TableColumn<UnexpectedEvent>[] = [
  {
    key: 'name', header: 'Event Name',
    render: (_, row) => <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{row.name}</span>,
  },
  {
    key: 'count', header: 'Count', width: 70,
    render: (_, row) => <Badge variant="warning" size="sm">{row.count}x</Badge>,
  },
  {
    key: 'firstSeenAt', header: 'First Seen', width: 110,
    render: (_, row) => new Date(row.firstSeenAt).toLocaleTimeString(),
  },
  {
    key: 'lastSeenAt', header: 'Last Seen', width: 110,
    render: (_, row) => new Date(row.lastSeenAt).toLocaleTimeString(),
  },
]

const unexpectedPropertyColumns: TableColumn<UnexpectedProperty>[] = [
  {
    key: 'name', header: 'Property',
    render: (_, row) => <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{row.name}</span>,
  },
  { key: 'value', header: 'Value' },
  {
    key: 'firstSeenAt', header: 'First Seen', width: 110,
    render: (_, row) => new Date(row.firstSeenAt).toLocaleTimeString(),
  },
]

const unexpectedEventPropColumns: TableColumn<UnexpectedEventProp>[] = [
  {
    key: 'name', header: 'Property',
    render: (_, row) => <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{row.name}</span>,
  },
  { key: 'value', header: 'Value' },
  {
    key: 'firstSeenInEvent', header: 'Seen In',
    render: (_, row) => <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{row.firstSeenInEvent}</span>,
  },
  {
    key: 'firstSeenAt', header: 'First Seen', width: 110,
    render: (_, row) => new Date(row.firstSeenAt).toLocaleTimeString(),
  },
]

const timelineColumns: TableColumn<ReceivedEvent>[] = [
  {
    key: 'timestamp', header: 'Time', width: 110,
    render: (_, row) => <span style={{ fontSize: 12, color: '#64748b' }}>{new Date(row.timestamp).toLocaleTimeString()}</span>,
  },
  {
    key: 'name', header: 'Event Name',
    render: (_, row) => <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{row.name}</span>,
  },
]

// ---------------------------------------------------------------------------
// Sort helpers
// ---------------------------------------------------------------------------

const STATUS_SORT: Record<string, number> = { fail: 0, pending: 1, pass: 2 }
const PROP_SORT: Record<string, number> = { not_set: 0, set: 1 }
const EPROP_SORT: Record<string, number> = { pending: 0, seen: 1 }

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

interface QAReportOverlayProps {
  summary: SessionSummary
  onClose: () => void
}

export function QAReportOverlay({ summary, onClose }: QAReportOverlayProps) {
  const { toasts, removeToast, success, error: toastError } = useToast()

  // Lock body scroll
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  // Escape to close
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  // Derived data
  const verdict = computeVerdict(summary)
  const vc = verdictConfig[verdict]
  const duration = computeDuration(summary.startedAt, summary.completedAt)

  const failedEvents = useMemo(
    () => summary.checklist.filter(c => c.status === 'fail'),
    [summary.checklist],
  )

  const sortedChecklist = useMemo(
    () => [...summary.checklist].sort((a, b) => (STATUS_SORT[a.status] ?? 1) - (STATUS_SORT[b.status] ?? 1)),
    [summary.checklist],
  )

  const sortedProperties = useMemo(
    () => [...summary.propertyChecklist].sort((a, b) => (PROP_SORT[a.status] ?? 1) - (PROP_SORT[b.status] ?? 1)),
    [summary.propertyChecklist],
  )

  const sortedEventProps = useMemo(
    () => [...summary.eventPropChecklist].sort((a, b) => (EPROP_SORT[a.status] ?? 1) - (EPROP_SORT[b.status] ?? 1)),
    [summary.eventPropChecklist],
  )

  const hasIssues = failedEvents.length > 0 || summary.flaggedEventProps.length > 0
  const hasUnexpected = summary.unexpectedEvents.length > 0 || summary.unexpectedPropertyList.length > 0 || summary.unexpectedEventPropList.length > 0

  // Actions
  const handlePrint = () => window.print()
  const handleJSON = () => downloadQAReport(summary)
  const handleCSV = () => downloadQAReportCSV(summary)
  const handleCopy = async () => {
    const text = generateClipboardSummary(summary)
    try {
      await navigator.clipboard.writeText(text)
      success('Summary copied to clipboard', 2500)
    } catch {
      toastError('Failed to copy to clipboard')
    }
  }

  return createPortal(
    <div
      className="qa-report-overlay"
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        zIndex: 1000,
        display: 'flex', justifyContent: 'center',
      }}
    >
      <div
        className="qa-report-content"
        style={{
          width: '100%', height: '100%',
          backgroundColor: '#ffffff',
          overflowY: 'auto',
        }}
      >
        <div className="qa-report-inner" style={{ maxWidth: 1200, margin: '0 auto', padding: '0 40px 48px' }}>

          {/* ---------------------------------------------------------------- */}
          {/* Sticky Header                                                     */}
          {/* ---------------------------------------------------------------- */}
          <div
            className="qa-report-header"
            style={{
              position: 'sticky', top: 0, zIndex: 10,
              backgroundColor: '#ffffff',
              borderBottom: '1px solid #e5e7eb',
              padding: '20px 0 16px',
              marginBottom: 4,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h1 style={{ fontSize: 22, fontWeight: 800, color: '#111827', margin: 0 }}>
                  QA Validation Report
                </h1>
                <div style={{ fontSize: 13, color: '#64748b', marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span>
                    Identity: <span style={{ fontFamily: 'monospace', color: '#334155', fontWeight: 600 }}>{summary.identityId}</span>
                  </span>
                  <span style={{ color: '#cbd5e1' }}>|</span>
                  <span>Started: {formatReportTimestamp(summary.startedAt)}</span>
                  {summary.completedAt && (
                    <>
                      <span style={{ color: '#cbd5e1' }}>|</span>
                      <span>Ended: {formatReportTimestamp(summary.completedAt)}</span>
                    </>
                  )}
                  {duration && (
                    <>
                      <span style={{ color: '#cbd5e1' }}>|</span>
                      <span>Duration: {duration}</span>
                    </>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }} className="qa-report-actions">
                <SecondaryButton onClick={handlePrint} size="sm">Print / PDF</SecondaryButton>
                <SecondaryButton onClick={handleJSON} size="sm">JSON</SecondaryButton>
                <SecondaryButton onClick={handleCopy} size="sm">Copy Summary</SecondaryButton>
                <SecondaryButton onClick={handleCSV} size="sm">CSV</SecondaryButton>
                <button
                  onClick={onClose}
                  className="qa-report-close"
                  style={{
                    background: 'none', border: '1px solid #e5e7eb', borderRadius: 8,
                    width: 32, height: 32, cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 16, color: '#64748b',
                  }}
                >
                  {'\u2715'}
                </button>
              </div>
            </div>
          </div>

          {/* ---------------------------------------------------------------- */}
          {/* Verdict Banner                                                    */}
          {/* ---------------------------------------------------------------- */}
          <div style={{
            padding: '14px 20px', borderRadius: 12, marginTop: 16,
            textAlign: 'center', fontSize: 15, fontWeight: 700,
            backgroundColor: vc.bg, color: vc.color,
            border: `1px solid ${vc.border}`,
          }}>
            {vc.label}
          </div>

          {/* ---------------------------------------------------------------- */}
          {/* Summary Stats                                                     */}
          {/* ---------------------------------------------------------------- */}
          <div className="qa-report-stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginTop: 20 }}>
            <Card title="Events">
              <StatsGrid columns={2} gap={8}>
                <Stat label="Passed" value={summary.passed} color="#16a34a" />
                <Stat label="Failed" value={summary.failed} color={summary.failed > 0 ? '#dc2626' : '#6b7280'} />
                <Stat label="Missing" value={summary.missing} color={summary.missing > 0 ? '#f59e0b' : '#6b7280'} />
                <Stat label="Unexpected" value={summary.unexpected} color={summary.unexpected > 0 ? '#f59e0b' : '#6b7280'} />
              </StatsGrid>
              <div style={{ padding: '12px 0 4px', fontSize: 12, color: '#64748b', textAlign: 'right' }}>
                {summary.completionPercent}% complete
              </div>
              <ProgressBar percent={summary.completionPercent} />
            </Card>

            <Card title="Identity Properties">
              <StatsGrid columns={2} gap={8}>
                <Stat label="Set" value={summary.propertiesSet} color="#16a34a" />
                <Stat label="Missing" value={summary.propertiesMissing} color={summary.propertiesMissing > 0 ? '#dc2626' : '#6b7280'} />
                <Stat label="Unexpected" value={summary.unexpectedProperties} color={summary.unexpectedProperties > 0 ? '#f59e0b' : '#6b7280'} />
                <Stat label="Total Expected" value={summary.totalExpectedProperties} />
              </StatsGrid>
              <div style={{ padding: '12px 0 4px', fontSize: 12, color: '#64748b', textAlign: 'right' }}>
                {summary.propertyCompletionPercent}% complete
              </div>
              <ProgressBar percent={summary.propertyCompletionPercent} />
            </Card>

            <Card title="Event Metadata">
              <StatsGrid columns={2} gap={8}>
                <Stat label="Seen" value={summary.eventPropsSeen} color="#16a34a" />
                <Stat label="Missing" value={summary.eventPropsMissing} color={summary.eventPropsMissing > 0 ? '#dc2626' : '#6b7280'} />
                <Stat label="Unexpected" value={summary.unexpectedEventProps} color={summary.unexpectedEventProps > 0 ? '#f59e0b' : '#6b7280'} />
                <Stat label="Total Expected" value={summary.totalExpectedEventProps} />
              </StatsGrid>
              <div style={{ padding: '12px 0 4px', fontSize: 12, color: '#64748b', textAlign: 'right' }}>
                {summary.eventPropCompletionPercent}% complete
              </div>
              <ProgressBar percent={summary.eventPropCompletionPercent} />
            </Card>
          </div>

          {/* ---------------------------------------------------------------- */}
          {/* Failures & Data Issues                                            */}
          {/* ---------------------------------------------------------------- */}
          {hasIssues && (
            <div style={{ marginTop: 28 }} className="qa-report-section">
              <h2 style={{ fontSize: 18, fontWeight: 700, color: '#dc2626', margin: '0 0 12px' }}>
                Failures & Data Issues
              </h2>

              {failedEvents.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                  <h3 style={{ fontSize: 14, fontWeight: 600, color: '#475569', margin: '0 0 8px' }}>
                    Failed Events ({failedEvents.length})
                  </h3>
                  <ErrorTable columns={failedEventsColumns} data={failedEvents} showIndex />
                </div>
              )}

              {summary.flaggedEventProps.length > 0 && (
                <div>
                  <h3 style={{ fontSize: 14, fontWeight: 600, color: '#475569', margin: '0 0 8px' }}>
                    Flagged Properties ({summary.flaggedEventProps.length})
                  </h3>
                  <ErrorTable columns={flaggedPropsColumns} data={summary.flaggedEventProps} showIndex />
                </div>
              )}
            </div>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* Events Checklist                                                  */}
          {/* ---------------------------------------------------------------- */}
          <div style={{ marginTop: 28 }} className="qa-report-section">
            <CollapsibleSection title="Events Checklist" count={summary.checklist.length} defaultOpen>
              <Table
                columns={checklistColumns}
                data={sortedChecklist}
                showIndex
                emptyMessage="No expected events in tracking plan"
              />
            </CollapsibleSection>
          </div>

          {/* ---------------------------------------------------------------- */}
          {/* Identity Properties                                               */}
          {/* ---------------------------------------------------------------- */}
          <div style={{ marginTop: 28 }} className="qa-report-section">
            <CollapsibleSection title="Identity Properties" count={summary.propertyChecklist.length} defaultOpen>
              <Table
                columns={propertyColumns}
                data={sortedProperties}
                showIndex
                emptyMessage="No expected identity properties in tracking plan"
              />
            </CollapsibleSection>
          </div>

          {/* ---------------------------------------------------------------- */}
          {/* Event Metadata Properties                                         */}
          {/* ---------------------------------------------------------------- */}
          <div style={{ marginTop: 28 }} className="qa-report-section">
            <CollapsibleSection title="Event Metadata Properties" count={summary.eventPropChecklist.length} defaultOpen>
              <Table
                columns={eventPropColumns}
                data={sortedEventProps}
                showIndex
                emptyMessage="No expected event metadata properties in tracking plan"
              />
            </CollapsibleSection>
          </div>

          {/* ---------------------------------------------------------------- */}
          {/* Unexpected Items (collapsible)                                     */}
          {/* ---------------------------------------------------------------- */}
          {hasUnexpected && (
            <div style={{ marginTop: 28 }} className="qa-report-section">
              <h2 style={{ fontSize: 18, fontWeight: 700, color: '#334155', margin: '0 0 4px' }}>
                Unexpected Items
              </h2>

              {summary.unexpectedEvents.length > 0 && (
                <CollapsibleSection title="Unexpected Events" count={summary.unexpectedEvents.length}>
                  <Table columns={unexpectedEventColumns} data={summary.unexpectedEvents} />
                </CollapsibleSection>
              )}

              {summary.unexpectedPropertyList.length > 0 && (
                <CollapsibleSection title="Unexpected Identity Properties" count={summary.unexpectedPropertyList.length}>
                  <Table columns={unexpectedPropertyColumns} data={summary.unexpectedPropertyList} />
                </CollapsibleSection>
              )}

              {summary.unexpectedEventPropList.length > 0 && (
                <CollapsibleSection title="Unexpected Event Metadata Properties" count={summary.unexpectedEventPropList.length}>
                  <Table columns={unexpectedEventPropColumns} data={summary.unexpectedEventPropList} />
                </CollapsibleSection>
              )}
            </div>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* Event Timeline (collapsible)                                      */}
          {/* ---------------------------------------------------------------- */}
          {summary.receivedEvents.length > 0 && (
            <div style={{ marginTop: 28 }} className="qa-report-section">
              <CollapsibleSection title="Event Timeline" count={summary.receivedEvents.length}>
                <Table columns={timelineColumns} data={summary.receivedEvents} showIndex />
              </CollapsibleSection>
            </div>
          )}
        </div>
      </div>

      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </div>,
    document.body,
  )
}
