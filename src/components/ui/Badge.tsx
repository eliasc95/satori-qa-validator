import { type ReactNode } from 'react'

type BadgeVariant = 'success' | 'danger' | 'warning' | 'info' | 'neutral'
type BadgeSize = 'sm' | 'md'

interface BadgeProps {
  variant?: BadgeVariant
  size?: BadgeSize
  children: ReactNode
}

const variantStyles: Record<BadgeVariant, any> = {
  success: {
    backgroundColor: '#dcfce7',
    color: '#16a34a',
  },
  danger: {
    backgroundColor: '#fecaca',
    color: '#dc2626',
  },
  warning: {
    backgroundColor: '#fef3c7',
    color: '#f59e0b',
  },
  info: {
    backgroundColor: '#dbeafe',
    color: '#2563eb',
  },
  neutral: {
    backgroundColor: '#f3f4f6',
    color: '#6b7280',
  },
}

const sizeStyles: Record<BadgeSize, any> = {
  sm: {
    padding: '1px 4px',
    borderRadius: 3,
    fontSize: 11,
    fontWeight: 600,
  },
  md: {
    padding: '2px 6px',
    borderRadius: 4,
    fontSize: 12,
    fontWeight: 600,
  },
}

export function Badge({
  variant = 'neutral',
  size = 'md',
  children,
}: BadgeProps) {
  const baseStyles = {
    display: 'inline-block',
    whiteSpace: 'nowrap' as const,
  }

  const variantStyle = variantStyles[variant]
  const sizeStyle = sizeStyles[size]

  const finalStyle = {
    ...baseStyles,
    ...variantStyle,
    ...sizeStyle,
  }

  return (
    <span style={finalStyle}>
      {children}
    </span>
  )
}

// Convenience components for common patterns
export function SuccessBadge(props: Omit<BadgeProps, 'variant'>) {
  return <Badge variant="success" {...props} />
}

export function DangerBadge(props: Omit<BadgeProps, 'variant'>) {
  return <Badge variant="danger" {...props} />
}

export function WarningBadge(props: Omit<BadgeProps, 'variant'>) {
  return <Badge variant="warning" {...props} />
}

export function InfoBadge(props: Omit<BadgeProps, 'variant'>) {
  return <Badge variant="info" {...props} />
}