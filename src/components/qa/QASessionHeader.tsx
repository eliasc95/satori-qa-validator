import { useState } from 'react'
import { PrimaryButton, DangerButton, SecondaryButton, SuccessButton, Badge } from '../ui'
import { QAReportOverlay } from './QAReportOverlay'
import { ExcelDropzone } from '../excel_drop_zone'
import { useQASessionStore } from '../../store/qaSessionStore'
import { useTrackingPlanStore } from '../../store/trackingPlanStore'
import { useAuthStore } from '../../store/authStore'
import { getActiveEnv } from '../../services/auth'
import type { SessionStatus } from '../../types/qa'

const statusConfig: Record<SessionStatus, { label: string; variant: 'neutral' | 'info' | 'success' }> = {
  idle: { label: 'Ready', variant: 'neutral' },
  running: { label: 'Recording...', variant: 'info' },
  completed: { label: 'Completed', variant: 'success' },
}

export function QASessionHeader() {
  const [inputIdentityId, setInputIdentityId] = useState('')
  const [showReport, setShowReport] = useState(false)
  const {
    status, error, paused, receivedEvents, getSummary,
    initSession, startSession, stopSession, pauseSession, resumeSession, resetSession,
  } = useQASessionStore()
  const { master, setMaster } = useTrackingPlanStore()
  const hasTrackingPlan = !!master

  const handleStart = () => {
    if (!inputIdentityId.trim() || !master) return
    initSession(inputIdentityId.trim(), master.events, master.identityProperties)
    startSession()
  }

  const handleStop = () => {
    stopSession()
  }

  const handleReset = () => {
    resetSession()
    setInputIdentityId('')
  }

  const canStart = hasTrackingPlan && inputIdentityId.trim().length > 0 && status !== 'running'
  const { label, variant } = statusConfig[status]
  const showActions = status === 'running' || status === 'completed' || receivedEvents.length > 0

  // Active env comes from the auth service now (set at login). Switching
  // means signing out, so the header chip is read-only — the Logout button
  // beside it is the path to a different env.
  const activeEnv = getActiveEnv()
  const sessionRunning = status === 'running'
  const logout = useAuthStore(s => s.logout)
  const handleLogout = () => {
    // Manual logout (engineer intent) wipes the QA session too — clean break.
    // Distinct from the involuntary 'lost' flow which preserves session data.
    resetSession()
    logout()
  }

  return (
    <div>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
      }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>
          QA Event Validation
        </h1>
        {/* Status cluster: env badge (read-only — switching means logging
            out), run-state badges, and the Logout affordance. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {activeEnv && (
            <Badge variant={activeEnv === 'dev' ? 'danger' : 'success'}>
              {activeEnv === 'dev' ? 'Dev' : 'Prod'}
            </Badge>
          )}
          {status === 'running' && paused && (
            <Badge variant="warning">Paused</Badge>
          )}
          <Badge variant={variant}>{label}</Badge>
          <button
            type="button"
            onClick={handleLogout}
            disabled={sessionRunning}
            title={sessionRunning
              ? 'Stop the active session before signing out'
              : 'Sign out (clears QA session)'}
            style={{
              marginLeft: 4,
              padding: '4px 10px',
              border: '1px solid #e5e7eb',
              borderRadius: 6,
              background: '#ffffff',
              color: sessionRunning ? '#cbd5e1' : '#475569',
              fontSize: 12,
              fontWeight: 600,
              cursor: sessionRunning ? 'not-allowed' : 'pointer',
            }}
          >
            Sign out
          </button>
        </div>
      </div>

      {/* Row 1: Identity ID + Excel upload */}
      <div style={{
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        padding: '12px 16px',
        border: '1px solid #e5e7eb',
        borderRadius: '12px 12px 0 0',
        borderBottom: 'none',
        backgroundColor: '#f8fafc',
      }}>
        <label style={{ fontSize: 13, fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
          Identity ID
        </label>
        <input
          value={inputIdentityId}
          onChange={e => setInputIdentityId(e.target.value)}
          disabled={status === 'running'}
          placeholder="Enter identity ID to monitor"
          style={{
            flex: 1,
            padding: '8px 12px',
            border: '1px solid #cbd5e1',
            borderRadius: 8,
            fontSize: 14,
            outline: 'none',
          }}
        />
        <ExcelDropzone onLoaded={setMaster} />
      </div>

      {/* Row 2: Session controls */}
      <div style={{
        display: 'flex',
        gap: 8,
        alignItems: 'center',
        padding: '10px 16px',
        border: '1px solid #e5e7eb',
        borderRadius: '0 0 12px 12px',
        backgroundColor: '#f8fafc',
      }}>
        {status === 'running' ? (
          <>
            <DangerButton onClick={handleStop} size="md">Stop Session</DangerButton>
            {paused ? (
              <PrimaryButton onClick={resumeSession} size="md">Resume Polling</PrimaryButton>
            ) : (
              <SecondaryButton onClick={pauseSession} size="md">Pause Polling</SecondaryButton>
            )}
          </>
        ) : (
          <PrimaryButton onClick={handleStart} disabled={!canStart} size="md">
            {status === 'completed' ? 'New Session' : 'Start Session'}
          </PrimaryButton>
        )}

        {status === 'completed' && (
          <SecondaryButton onClick={handleReset} size="md">Reset</SecondaryButton>
        )}

        {showActions && (
          <SuccessButton onClick={() => setShowReport(true)} size="md">
            View Report
          </SuccessButton>
        )}
      </div>

      {error && (
        <div style={{ marginTop: 8, color: '#ef4444', fontSize: 13 }}>{error}</div>
      )}

      {showReport && (
        <QAReportOverlay
          summary={getSummary()}
          onClose={() => setShowReport(false)}
        />
      )}
    </div>
  )
}
