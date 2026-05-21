import { isBottom } from './validators'

export type StatusVariant = 'success' | 'danger' | 'warning' | 'info' | 'neutral'

export const getStatusVariant = (status?: string): StatusVariant => {
  const normalized = (status || '').trim().toLowerCase()

  if (isBottom(normalized)) return 'danger'
  if (normalized.startsWith('4') || normalized.includes('done')) return 'success'
  if (normalized.startsWith('2') || normalized.includes('implement')) return 'info'
  if (
    normalized.startsWith('3') ||
    normalized.includes('qa') ||
    normalized.includes('test')
  ) return 'info'
  if (
    normalized.startsWith('1') ||
    normalized.includes('progress')
  ) return 'info'
  if (
    normalized.startsWith('0') ||
    normalized.includes('to do') ||
    normalized.includes('todo')
  ) return 'warning'

  return 'neutral'
}
