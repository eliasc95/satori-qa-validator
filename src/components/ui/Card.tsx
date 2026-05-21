import { type ReactNode } from 'react'

interface CardProps {
  title?: string
  subtitle?: string
  children: ReactNode
  className?: string
  style?: React.CSSProperties
  padding?: boolean
}

export function Card({
  title,
  subtitle,
  children,
  className = '',
  style = {},
  padding = true,
}: CardProps) {
  const baseStyles = {
    border: '1px solid #e5e7eb',
    borderRadius: 12,
    backgroundColor: '#ffffff',
    overflow: 'hidden' as const,
    ...style,
  }

  const contentPadding = padding ? '16px' : '0'

  return (
    <div style={baseStyles} className={className}>
      {title && (
        <div style={{
          padding: '16px 16px 8px 16px',
          borderBottom: subtitle ? 'none' : '1px solid #f1f5f9'
        }}>
          <h3 style={{
            fontWeight: 700,
            fontSize: 16,
            color: '#334155',
            margin: 0
          }}>
            {title}
          </h3>
          {subtitle && (
            <p style={{
              color: '#64748b',
              fontSize: 14,
              margin: '4px 0 0 0',
              paddingBottom: '8px',
              borderBottom: '1px solid #f1f5f9'
            }}>
              {subtitle}
            </p>
          )}
        </div>
      )}
      <div style={{ padding: contentPadding }}>
        {children}
      </div>
    </div>
  )
}

// Stats grid card component
interface StatsGridProps {
  children: ReactNode
  columns?: number
  gap?: number
}

export function StatsGrid({
  children,
  columns = 4,
  gap = 12
}: StatsGridProps) {
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
      gap: gap,
    }}>
      {children}
    </div>
  )
}

// Section card for grouping content
interface SectionCardProps {
  title: string
  badge?: ReactNode
  children: ReactNode
  style?: React.CSSProperties
}

export function SectionCard({
  title,
  badge,
  children,
  style = {}
}: SectionCardProps) {
  return (
    <div style={style}>
      <h4 style={{
        fontSize: 14,
        fontWeight: 600,
        color: '#16a34a',
        marginBottom: 8,
        display: 'flex',
        alignItems: 'center',
        gap: 8
      }}>
        {title} {badge}
      </h4>
      {children}
    </div>
  )
}