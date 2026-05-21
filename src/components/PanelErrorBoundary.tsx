import { Component, type ErrorInfo, type ReactNode } from 'react'

interface PanelErrorBoundaryProps {
  /** Short, human label used in the fallback message ("Event Feed", etc.). */
  label: string
  children: ReactNode
}

interface PanelErrorBoundaryState {
  error: Error | null
}

/**
 * Contains a render-time exception to a single panel so a malformed payload
 * can't blank the entire QA validator UI. Before this existed, a single bad
 * analytics event flowing through the polling pipeline could throw inside
 * EventFeedPanel and unmount the whole app (no boundary in main.tsx). Now the
 * surrounding panels keep working and the QA engineer sees a concrete error
 * message with a "Try Again" affordance to re-mount the panel.
 */
export class PanelErrorBoundary extends Component<PanelErrorBoundaryProps, PanelErrorBoundaryState> {
  state: PanelErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): PanelErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Log to console so the underlying cause is still discoverable in DevTools
    // even though we suppress the unmount.
    console.error(`[PanelErrorBoundary:${this.props.label}]`, error, info.componentStack)
  }

  handleRetry = () => {
    this.setState({ error: null })
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{
          border: '1px solid #fecaca',
          backgroundColor: '#fef2f2',
          borderRadius: 12,
          padding: 16,
          color: '#991b1b',
          fontSize: 13,
          lineHeight: 1.5,
        }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>
            {this.props.label} crashed while rendering.
          </div>
          <div style={{ fontFamily: 'monospace', fontSize: 12, color: '#7f1d1d', wordBreak: 'break-word' }}>
            {this.state.error.message || String(this.state.error)}
          </div>
          <div style={{ marginTop: 10, color: '#7f1d1d', fontSize: 12 }}>
            This usually means a malformed event or property arrived from the API.
            The rest of the session keeps running — open DevTools console for the full
            stack, then click below to remount the panel.
          </div>
          <button
            onClick={this.handleRetry}
            style={{
              marginTop: 10,
              backgroundColor: '#dc2626',
              color: '#ffffff',
              border: 'none',
              borderRadius: 8,
              padding: '6px 12px',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Try Again
          </button>
        </div>
      )
    }

    return this.props.children
  }
}
