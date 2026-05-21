import { useQAPolling } from '../hooks/useQAPolling'
import { QASessionHeader } from '../components/qa/QASessionHeader'
import { EventFeedPanel } from '../components/qa/EventFeedPanel'
import { StatBar } from '../components/qa/StatBar'
import { InspectorTabs } from '../components/qa/InspectorTabs'
import { PanelErrorBoundary } from '../components/PanelErrorBoundary'
import { AuthGate } from '../components/auth/AuthGate'
import { AuthLostOverlay } from '../components/auth/AuthLostOverlay'

export default function QAValidation() {
  // Activate polling (no-ops when session is idle, or when auth is anything
  // other than 'authenticated' — see useQAPolling's auth gating).
  useQAPolling()

  // 1800px cap fills a 1920 monitor cleanly while keeping pretty-printed JSON
  // lines around 110 chars wide — that's the upper edge of comfortable reading
  // before the eye has to track too far horizontally between a property and
  // its value. On wider monitors (2560+, 4K) the centering produces modest
  // intentional-looking gutters rather than the old 1280px tight column.
  return (
    <AuthGate>
      <div style={{ maxWidth: 1800, margin: '0 auto', padding: '24px 40px' }}>
        <QASessionHeader />

        {/* Consolidated stats across the top — replaces the three scattered
            per-panel stat grids the previous layout used. */}
        <StatBar />

        {/*
          Feed-dominant two-column layout. The event feed is the primary canvas
          because that's where the QA engineer spends their time inspecting
          payloads, so it gets the larger column. The right column is a tabbed
          inspector that toggles between Expected Events, Identity Properties,
          and Event Properties — replacing the old layout where each lived in
          its own narrow column (and the event-properties panel sat below the
          fold). `minWidth: 0` on each side prevents long property values from
          forcing the grid to overflow.
        */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)',
          gap: 16,
          marginTop: 16,
          alignItems: 'start',
        }}>
          <PanelErrorBoundary label="Event Feed">
            <EventFeedPanel />
          </PanelErrorBoundary>

          <InspectorTabs />
        </div>
      </div>

      {/* Modal that mounts when an auth-lost event happens mid-session.
          Lives outside the page container so the dimming overlay covers the
          full viewport, but renders nothing until status === 'lost'. */}
      <AuthLostOverlay />
    </AuthGate>
  )
}
