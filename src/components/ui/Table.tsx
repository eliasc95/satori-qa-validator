import { type ReactNode } from 'react'

type TableVariant = 'default' | 'error'

export interface TableColumn<T = any> {
  key: string
  header: string | ReactNode
  width?: string | number
  align?: 'left' | 'center' | 'right'
  render?: (value: any, row: T, index: number) => ReactNode
}

interface TableProps<T = any> {
  columns: TableColumn<T>[]
  data: T[]
  variant?: TableVariant
  loading?: boolean
  emptyMessage?: string
  showIndex?: boolean
  containerStyle?: React.CSSProperties
}

const variantStyles: Record<TableVariant, { headerBackground: string; headerColor: string; borderColor: string; containerBackground?: string }> = {
  default: {
    headerBackground: '#f8fafc',
    headerColor: '#475569',
    borderColor: '#e5e7eb',
  },
  error: {
    headerBackground: '#fee2e2',
    headerColor: '#475569',
    borderColor: '#fecaca',
    containerBackground: '#fef2f2',
  },
}

export function Table<T = any>({
  columns,
  data,
  variant = 'default',
  loading = false,
  emptyMessage = 'No data available',
  showIndex = false,
  containerStyle = {},
}: TableProps<T>) {
  const styles = variantStyles[variant]

  const tableColumns = showIndex
    ? [{ key: '#', header: '#', width: '40px', align: 'left' as const }, ...columns]
    : columns

  const containerStyles = {
    overflow: 'hidden',
    border: `1px solid ${styles.borderColor}`,
    borderRadius: 12,
    ...(variant === 'error' && { backgroundColor: styles.containerBackground }),
    ...containerStyle,
  }

  if (loading) {
    return (
      <div style={containerStyles}>
        <div style={{
          padding: 16,
          color: '#64748b',
          textAlign: 'center' as const,
          fontSize: 14
        }}>
          Loading...
        </div>
      </div>
    )
  }

  return (
    <div style={containerStyles}>
      <table style={{
        width: '100%',
        fontSize: 14,
        borderCollapse: 'collapse' as const
      }}>
        <thead style={{
          background: styles.headerBackground,
          color: styles.headerColor
        }}>
          <tr>
            {tableColumns.map((column) => (
              <th
                key={column.key}
                style={{
                  padding: '10px 12px',
                  textAlign: column.align || 'left',
                  width: column.width,
                }}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.length === 0 ? (
            <tr>
              <td
                colSpan={tableColumns.length}
                style={{
                  padding: 16,
                  color: '#64748b',
                  textAlign: 'center'
                }}
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row, rowIndex) => (
              <tr
                key={rowIndex}
                style={{
                  borderTop: rowIndex > 0 ? `1px solid ${variant === 'error' ? styles.borderColor : '#f1f5f9'}` : undefined
                }}
              >
                {tableColumns.map((column, colIndex) => {
                  let cellContent: ReactNode

                  if (showIndex && colIndex === 0) {
                    // Index column
                    cellContent = (
                      <span style={{ color: '#64748b', fontSize: 12 }}>
                        {rowIndex + 1}
                      </span>
                    )
                  } else {
                    const actualColumn = showIndex ? columns[colIndex - 1] : column
                    const value = (row as Record<string, unknown>)[actualColumn.key]

                    cellContent = actualColumn.render
                      ? actualColumn.render(value, row, rowIndex)
                      : value as ReactNode
                  }

                  return (
                    <td
                      key={column.key}
                      style={{
                        padding: '10px 12px',
                        color: '#334155',
                        textAlign: column.align || 'left',
                      }}
                    >
                      {cellContent}
                    </td>
                  )
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

// Convenience wrapper for error tables
export function ErrorTable<T = any>(props: Omit<TableProps<T>, 'variant'>) {
  return <Table variant="error" {...props} />
}