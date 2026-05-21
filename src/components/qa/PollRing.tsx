import { useState, useEffect } from 'react'
import { useQASessionStore } from '../../store/qaSessionStore'

const SIZE = 20
const STROKE = 2.5
const RADIUS = (SIZE - STROKE) / 2
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

export function PollRing() {
  const status = useQASessionStore(s => s.status)
  const paused = useQASessionStore(s => s.paused)
  const pollIntervalMs = useQASessionStore(s => s.pollIntervalMs)
  const lastPollAt = useQASessionStore(s => s.lastPollAt)
  const [secondsLeft, setSecondsLeft] = useState(pollIntervalMs / 1000)

  useEffect(() => {
    if (status !== 'running') return

    const origin = lastPollAt ? new Date(lastPollAt).getTime() : Date.now()

    const tick = () => {
      const elapsed = Date.now() - origin
      const remaining = Math.max(0, Math.ceil((pollIntervalMs - elapsed) / 1000))
      setSecondsLeft(remaining)
    }

    tick()
    const id = setInterval(tick, 500)
    return () => clearInterval(id)
  }, [status, lastPollAt, pollIntervalMs])

  if (status !== 'running') return null

  if (paused) {
    return (
      <span style={{ fontSize: 12, color: '#f59e0b', whiteSpace: 'nowrap' }}>
        Polling paused
      </span>
    )
  }

  const animationId = 'poll-ring-fill'
  const durationSec = pollIntervalMs / 1000

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        style={{ display: 'block' }}
      >
        <style>{`
          @keyframes ${animationId} {
            from { stroke-dashoffset: ${CIRCUMFERENCE}; }
            to   { stroke-dashoffset: 0; }
          }
        `}</style>

        {/* Background track */}
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={STROKE}
        />

        {/* Animated fill — key resets animation on each poll */}
        <circle
          key={lastPollAt}
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="#3b82f6"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE}
          transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          style={{
            animation: `${animationId} ${durationSec}s linear forwards`,
          }}
        />
      </svg>
      <span style={{ fontSize: 12, color: '#94a3b8', whiteSpace: 'nowrap' }}>
        Next poll in {secondsLeft}s
      </span>
    </div>
  )
}
