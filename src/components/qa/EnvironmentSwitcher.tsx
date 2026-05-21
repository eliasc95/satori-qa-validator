import { useEffect, useRef, useState } from 'react'
import { useQASessionStore } from '../../store/qaSessionStore'
import { isEnvironmentConfigured } from '../../services/environment'
import type { Environment } from '../../services/environment'

interface EnvOption {
  id: Environment
  label: string
  /** Color used for both the trigger pill and the active dropdown row. */
  accent: string
}

const OPTIONS: EnvOption[] = [
  { id: 'dev', label: 'Dev', accent: '#dc2626' },
  { id: 'prod', label: 'Prod', accent: '#16a34a' },
]

/**
 * Header-bar dropdown that swaps the runtime Satori environment. Reads the
 * current selection from the store and writes back through
 * setSelectedEnvironment, which also persists to localStorage. Disabled while
 * a session is active because switching mid-session would mix events from one
 * env with polls against the other — the engineer is required to Stop first.
 *
 * Each option is disabled (greyed) when its env var pair is unconfigured so
 * the engineer can't accidentally point at an empty URL. The component
 * collapses on outside click or Escape, behaving like a lightweight popover.
 */
export function EnvironmentSwitcher() {
  const selected = useQASessionStore(s => s.selectedEnvironment)
  const setSelectedEnvironment = useQASessionStore(s => s.setSelectedEnvironment)
  const status = useQASessionStore(s => s.status)
  const sessionRunning = status === 'running'

  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)

  // Close the popover on outside click / Escape so it doesn't linger after
  // the engineer's attention moves elsewhere.
  useEffect(() => {
    if (!open) return
    const onPointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const current = OPTIONS.find(o => o.id === selected) ?? OPTIONS[1]

  const handleSelect = (env: Environment) => {
    if (sessionRunning) return
    if (env !== selected && isEnvironmentConfigured(env)) {
      setSelectedEnvironment(env)
    }
    setOpen(false)
  }

  return (
    <div ref={rootRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        title={sessionRunning
          ? 'Stop the active session before switching environments'
          : 'Click to switch Satori environment'}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={sessionRunning}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '2px 8px',
          borderRadius: 4,
          border: '1px solid',
          borderColor: current.accent,
          backgroundColor: current.accent === '#dc2626' ? '#fecaca' : '#dcfce7',
          color: current.accent,
          fontSize: 12,
          fontWeight: 700,
          cursor: sessionRunning ? 'not-allowed' : 'pointer',
          opacity: sessionRunning ? 0.6 : 1,
          lineHeight: 1.3,
        }}
      >
        {current.label}
        <span style={{ fontSize: 9, opacity: 0.7 }}>{'▼'}</span>
      </button>

      {open && (
        <div
          role="listbox"
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            right: 0,
            minWidth: 160,
            backgroundColor: '#ffffff',
            border: '1px solid #e5e7eb',
            borderRadius: 8,
            boxShadow: '0 6px 20px rgba(15, 23, 42, 0.12)',
            padding: 4,
            zIndex: 50,
          }}
        >
          {OPTIONS.map(opt => {
            const isActive = opt.id === selected
            const configured = isEnvironmentConfigured(opt.id)
            const disabled = !configured
            return (
              <button
                key={opt.id}
                role="option"
                aria-selected={isActive}
                onClick={() => handleSelect(opt.id)}
                disabled={disabled}
                title={disabled
                  ? `${opt.label} environment is not configured. Set VITE_SATORI_${opt.id.toUpperCase()}_BASE in .env`
                  : `Switch to ${opt.label}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  width: '100%',
                  padding: '8px 10px',
                  border: 'none',
                  borderRadius: 6,
                  background: isActive ? '#f1f5f9' : 'transparent',
                  cursor: disabled ? 'not-allowed' : 'pointer',
                  textAlign: 'left',
                  fontSize: 13,
                  fontWeight: isActive ? 700 : 500,
                  color: disabled ? '#cbd5e1' : '#334155',
                }}
                onMouseEnter={e => {
                  if (!disabled && !isActive) e.currentTarget.style.background = '#f8fafc'
                }}
                onMouseLeave={e => {
                  if (!disabled && !isActive) e.currentTarget.style.background = 'transparent'
                }}
              >
                <span style={{
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  backgroundColor: disabled ? '#cbd5e1' : opt.accent,
                  flexShrink: 0,
                }} />
                <span style={{ flex: 1 }}>{opt.label}</span>
                {isActive && (
                  <span style={{ color: '#64748b', fontSize: 11, fontWeight: 600 }}>active</span>
                )}
                {disabled && (
                  <span style={{ color: '#cbd5e1', fontSize: 11 }}>not configured</span>
                )}
              </button>
            )
          })}
          {sessionRunning && (
            <div style={{
              padding: '8px 10px',
              fontSize: 11,
              color: '#94a3b8',
              borderTop: '1px solid #f1f5f9',
              marginTop: 4,
            }}>
              Stop the active session to switch.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
