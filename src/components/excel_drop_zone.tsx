import { useState } from 'react'
import { buildMasterJsonFromFile } from '../excel/masterJson'
import type { MasterJson } from '../types/master'

export function ExcelDropzone({ onLoaded }: { onLoaded: (m: MasterJson) => void }) {
  const [error, setError] = useState('')
  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return
    try { setError(''); onLoaded(await buildMasterJsonFromFile(f)) }
    catch (err: any) { setError(err?.message || String(err)) }
  }
  return (
    <label style={{border:'1px solid #ddd', padding:12, borderRadius:12, cursor:'pointer'}}>
      <span>Upload analytics.xlsx</span>
      <input type="file" accept=".xlsx,.xls" onChange={onChange} style={{display:'none'}} />
      {error && <div style={{color:'crimson', marginTop:8}}>{error}</div>}
    </label>
  )
}