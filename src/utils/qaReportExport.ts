import type { SessionSummary } from '../types/qa'

export type Verdict = 'pass' | 'fail' | 'incomplete'

export function computeVerdict(summary: SessionSummary): Verdict {
  if (summary.failed > 0 || summary.flaggedEventProps.length > 0) return 'fail'
  if (summary.missing > 0 || summary.propertiesMissing > 0 || summary.eventPropsMissing > 0) return 'incomplete'
  return 'pass'
}

export function computeDuration(startedAt: string, completedAt: string | null): string | null {
  if (!startedAt || !completedAt) return null
  const diffMs = new Date(completedAt).getTime() - new Date(startedAt).getTime()
  const totalSec = Math.floor(diffMs / 1000)
  const minutes = Math.floor(totalSec / 60)
  const seconds = totalSec % 60
  if (minutes === 0) return `${seconds}s`
  return `${minutes}m ${seconds}s`
}

export function formatReportTimestamp(iso: string): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString()
}

export function generateClipboardSummary(summary: SessionSummary): string {
  const verdict = computeVerdict(summary)
  const verdictLabel = verdict === 'pass' ? 'ALL PASS' : verdict === 'fail' ? 'FAIL' : 'INCOMPLETE'
  const duration = computeDuration(summary.startedAt, summary.completedAt)

  const lines: string[] = [
    `QA Validation Report — ${verdictLabel}`,
    `Identity: ${summary.identityId}`,
    `Started: ${formatReportTimestamp(summary.startedAt)}`,
    ...(summary.completedAt ? [`Completed: ${formatReportTimestamp(summary.completedAt)}`] : []),
    ...(duration ? [`Duration: ${duration}`] : []),
    '',
    '--- Events ---',
    `Total Expected: ${summary.totalExpected}`,
    `Passed: ${summary.passed}  |  Failed: ${summary.failed}  |  Missing: ${summary.missing}  |  Unexpected: ${summary.unexpected}`,
    `Completion: ${summary.completionPercent}%`,
    '',
    '--- Identity Properties ---',
    `Total Expected: ${summary.totalExpectedProperties}`,
    `Set: ${summary.propertiesSet}  |  Missing: ${summary.propertiesMissing}  |  Unexpected: ${summary.unexpectedProperties}`,
    `Completion: ${summary.propertyCompletionPercent}%`,
    '',
    '--- Event Metadata Properties ---',
    `Total Expected: ${summary.totalExpectedEventProps}`,
    `Seen: ${summary.eventPropsSeen}  |  Missing: ${summary.eventPropsMissing}  |  Unexpected: ${summary.unexpectedEventProps}`,
    `Completion: ${summary.eventPropCompletionPercent}%`,
  ]

  const failedEvents = summary.checklist.filter(c => c.status === 'fail')
  if (failedEvents.length > 0) {
    lines.push('', '--- Failed Events ---')
    failedEvents.forEach(c =>
      lines.push(`  [FAIL] ${c.eventName}${c.failNote ? ` — ${c.failNote}` : ''}`)
    )
  }

  if (summary.flaggedEventProps.length > 0) {
    lines.push('', '--- Flagged Properties ---')
    summary.flaggedEventProps.forEach(f =>
      lines.push(`  ${f.eventName}.${f.propertyKey}: actual="${f.actualValue}" expected="${f.expectedValue}"`)
    )
  }

  return lines.join('\n')
}

function csvEscape(val: unknown): string {
  const str = val == null ? '' : String(val)
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function csvRow(values: unknown[]): string {
  return values.map(csvEscape).join(',')
}

export function generateCombinedCSV(summary: SessionSummary): string {
  const sections: string[] = []

  // Events checklist
  sections.push('=== EVENTS CHECKLIST ===')
  sections.push(csvRow(['Status', 'Event Name', 'When', 'Feature', 'Action', 'Notes', 'Fail Note', 'Matched At']))
  summary.checklist.forEach(c =>
    sections.push(csvRow([c.status.toUpperCase(), c.eventName, c.excelEvent.when, c.excelEvent.feature, c.excelEvent.action, c.excelEvent.notes, c.failNote, c.matchedAt || '']))
  )

  // Identity properties
  sections.push('')
  sections.push('=== IDENTITY PROPERTIES ===')
  sections.push(csvRow(['Status', 'Property Name', 'Value', 'Matched At']))
  summary.propertyChecklist.forEach(p =>
    sections.push(csvRow([p.status === 'set' ? 'SET' : 'NOT SET', p.propertyName, p.value || '', p.matchedAt || '']))
  )

  // Event metadata properties
  sections.push('')
  sections.push('=== EVENT METADATA PROPERTIES ===')
  sections.push(csvRow(['Status', 'Property Name', 'First Value', 'First Seen In Event', 'Matched At']))
  summary.eventPropChecklist.forEach(p =>
    sections.push(csvRow([p.status === 'seen' ? 'SEEN' : 'PENDING', p.propertyName, p.firstValue || '', p.firstSeenInEvent || '', p.matchedAt || '']))
  )

  // Flagged properties
  if (summary.flaggedEventProps.length > 0) {
    sections.push('')
    sections.push('=== FLAGGED PROPERTIES ===')
    sections.push(csvRow(['Event', 'Property', 'Actual Value', 'Expected Value', 'Flagged At']))
    summary.flaggedEventProps.forEach(f =>
      sections.push(csvRow([f.eventName, f.propertyKey, f.actualValue, f.expectedValue, f.flaggedAt]))
    )
  }

  return sections.join('\n')
}

export function downloadQAReportCSV(summary: SessionSummary): void {
  const csv = generateCombinedCSV(summary)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `qa-report-${summary.identityId}-${new Date().toISOString().split('T')[0]}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
