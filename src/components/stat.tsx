export function Stat({ label, value, color }: { label: string; value: number | string; color?: string }) {
    return (
      <div style={{border:'1px solid #e5e7eb', borderRadius:12, padding:16}}>
        <div style={{color:'#6b7280', fontSize:12}}>{label}</div>
        <div style={{fontWeight:700, fontSize:20, color: color || '#111827'}}>{value}</div>
      </div>
    )
  }