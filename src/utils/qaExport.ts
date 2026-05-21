import type { SessionSummary } from '../types/qa'

export interface QAReportExport {
  metadata: {
    exportedAt: string
    source: string
    sessionId: string
  }
  summary: {
    identityId: string
    environment: string
    startedAt: string
    completedAt: string | null
    status: string
    totalExpected: number
    passed: number
    failed: number
    missing: number
    unexpected: number
    completionPercent: number
    totalExpectedProperties: number
    propertiesSet: number
    propertiesMissing: number
    unexpectedProperties: number
    propertyCompletionPercent: number
    totalExpectedEventProps: number
    eventPropsSeen: number
    eventPropsMissing: number
    unexpectedEventProps: number
    eventPropCompletionPercent: number
  }
  checklist: SessionSummary['checklist']
  unexpectedEvents: SessionSummary['unexpectedEvents']
  receivedEvents: SessionSummary['receivedEvents']
  identityProperties: Record<string, string>
  propertyChecklist: SessionSummary['propertyChecklist']
  unexpectedPropertyList: SessionSummary['unexpectedPropertyList']
  eventPropChecklist: SessionSummary['eventPropChecklist']
  unexpectedEventPropList: SessionSummary['unexpectedEventPropList']
  flaggedEventProps: SessionSummary['flaggedEventProps']
}

export function createQAReportExport(summary: SessionSummary): QAReportExport {
  return {
    metadata: {
      exportedAt: new Date().toISOString(),
      source: 'Satori Analytics Audit Tool - QA Validation',
      sessionId: summary.sessionId,
    },
    summary: {
      identityId: summary.identityId,
      environment: summary.environment,
      startedAt: summary.startedAt,
      completedAt: summary.completedAt,
      status: summary.status,
      totalExpected: summary.totalExpected,
      passed: summary.passed,
      failed: summary.failed,
      missing: summary.missing,
      unexpected: summary.unexpected,
      completionPercent: summary.completionPercent,
      totalExpectedProperties: summary.totalExpectedProperties,
      propertiesSet: summary.propertiesSet,
      propertiesMissing: summary.propertiesMissing,
      unexpectedProperties: summary.unexpectedProperties,
      propertyCompletionPercent: summary.propertyCompletionPercent,
      totalExpectedEventProps: summary.totalExpectedEventProps,
      eventPropsSeen: summary.eventPropsSeen,
      eventPropsMissing: summary.eventPropsMissing,
      unexpectedEventProps: summary.unexpectedEventProps,
      eventPropCompletionPercent: summary.eventPropCompletionPercent,
    },
    checklist: summary.checklist,
    unexpectedEvents: summary.unexpectedEvents,
    receivedEvents: summary.receivedEvents,
    identityProperties: summary.identityProperties,
    propertyChecklist: summary.propertyChecklist,
    unexpectedPropertyList: summary.unexpectedPropertyList,
    eventPropChecklist: summary.eventPropChecklist,
    unexpectedEventPropList: summary.unexpectedEventPropList,
    flaggedEventProps: summary.flaggedEventProps,
  }
}

export function downloadQAReport(summary: SessionSummary): void {
  const report = createQAReportExport(summary)
  const jsonString = JSON.stringify(report, null, 2)
  const blob = new Blob([jsonString], { type: 'application/json' })
  const url = URL.createObjectURL(blob)

  const link = document.createElement('a')
  link.href = url
  link.download = `qa-report-${summary.identityId}-${new Date().toISOString().split('T')[0]}.json`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
