import { type ReactNode, type ButtonHTMLAttributes } from 'react'

type ButtonVariant = 'primary' | 'secondary' | 'success' | 'danger' | 'tab'
type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'style'> {
  variant?: ButtonVariant
  size?: ButtonSize
  active?: boolean
  icon?: ReactNode
  children: ReactNode
}

const variantStyles: Record<ButtonVariant, any> = {
  primary: {
    backgroundColor: '#111827',
    color: '#ffffff',
    border: '1px solid #111827',
    borderRadius: 12,
    fontWeight: 700,
  },
  secondary: {
    backgroundColor: '#f8fafc',
    color: '#334155',
    border: '1px solid #e5e7eb',
    borderRadius: 12,
    fontWeight: 600,
  },
  success: {
    backgroundColor: '#059669',
    color: '#ffffff',
    border: '1px solid #059669',
    borderRadius: 12,
    fontWeight: 700,
  },
  danger: {
    backgroundColor: '#ef4444',
    color: '#ffffff',
    border: 'none',
    borderRadius: 8,
    fontWeight: 600,
  },
  tab: {
    padding: '10px 14px',
    border: '1px solid #e5e7eb',
    borderRadius: '8px 8px 0 0',
    fontWeight: 700,
  },
}

const sizeStyles: Record<ButtonSize, any> = {
  sm: {
    padding: '6px 12px',
    fontSize: 12,
  },
  md: {
    padding: '8px 16px',
    fontSize: 14,
  },
  lg: {
    padding: '10px 14px',
    fontSize: 14,
  },
}

export function Button({
  variant = 'secondary',
  size = 'md',
  active = false,
  icon,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const baseStyles = {
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.6 : 1,
    display: 'flex',
    alignItems: 'center',
    gap: icon ? 6 : 0,
    transition: 'all 0.2s ease',
  }

  const variantStyle = variantStyles[variant]
  const sizeStyle = sizeStyles[size]

  // Special handling for tab variant
  const tabStyles = variant === 'tab' ? {
    borderBottom: active ? '2px solid #111827' : '1px solid #e5e7eb',
    background: active ? '#ffffff' : '#f8fafc',
    color: active ? '#111827' : '#64748b',
  } : {}

  const finalStyle = {
    ...baseStyles,
    ...variantStyle,
    ...sizeStyle,
    ...tabStyles,
  }

  return (
    <button
      style={finalStyle}
      disabled={disabled}
      {...props}
    >
      {icon && <span>{icon}</span>}
      {children}
    </button>
  )
}

// Convenience components for common patterns
export function PrimaryButton(props: Omit<ButtonProps, 'variant'>) {
  return <Button variant="primary" {...props} />
}

export function SecondaryButton(props: Omit<ButtonProps, 'variant'>) {
  return <Button variant="secondary" {...props} />
}

export function SuccessButton(props: Omit<ButtonProps, 'variant'>) {
  return <Button variant="success" {...props} />
}

export function DangerButton(props: Omit<ButtonProps, 'variant'>) {
  return <Button variant="danger" {...props} />
}

export function TabButton(props: Omit<ButtonProps, 'variant'>) {
  return <Button variant="tab" {...props} />
}