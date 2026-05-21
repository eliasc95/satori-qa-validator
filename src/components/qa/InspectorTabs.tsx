import { useState, type ReactNode } from 'react'
import { ChecklistPanel } from './ChecklistPanel'
import { IdentityPropsPanel } from './IdentityPropsPanel'
import { EventPropsPanel } from './EventPropsPanel'
import { PanelErrorBoundary } from '../PanelErrorBoundary'

type InspectorTab = 'events' | 'identity' | 'eventProps'

interface TabDef {
  id: InspectorTab
  label: string
  /** Label rendered inside the active panel's error boundary. */
  boundaryLabel: string
  render: () => ReactNode
}

const TABS: TabDef[] = [
  {
    id: 'events',
    label: 'Expected Events',
    boundaryLabel: 'Checklist',
    render: () => <ChecklistPanel />,
  },
  {
    id: 'identity',
    label: 'Identity Properties',
    boundaryLabel: 'Identity Properties',
    render: () => <IdentityPropsPanel />,
  },
  {
    id: 'eventProps',
    label: 'Event Properties',
    boundaryLabel: 'Event Properties',
    render: () => <EventPropsPanel />,
  },
]

/**
 * Right-column tabbed inspector. Replaces the three side-by-side / stacked
 * panels with a single shared region the QA engineer toggles between. Each
 * panel is mounted only while its tab is active, which keeps event-prop
 * filtering work cheap and avoids the previous layout's tall thin columns.
 */
export function InspectorTabs() {
  const [active, setActive] = useState<InspectorTab>('events')

  const activeTab = TABS.find(t => t.id === active) ?? TABS[0]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
      <div
        role="tablist"
        style={{
          display: 'flex',
          gap: 4,
          borderBottom: '1px solid #e5e7eb',
        }}
      >
        {TABS.map(tab => {
          const isActive = tab.id === active
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => setActive(tab.id)}
              style={{
                padding: '10px 14px',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                fontWeight: isActive ? 700 : 600,
                fontSize: 13,
                color: isActive ? '#111827' : '#64748b',
                borderBottom: isActive ? '2px solid #111827' : '2px solid transparent',
                marginBottom: -1,
                transition: 'color 0.15s ease, border-color 0.15s ease',
              }}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      <PanelErrorBoundary label={activeTab.boundaryLabel}>
        {activeTab.render()}
      </PanelErrorBoundary>
    </div>
  )
}
