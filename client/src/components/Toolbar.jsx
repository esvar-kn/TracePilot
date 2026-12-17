import { useRef, useState } from 'react'
import { Moon, Sun, Upload, FileJson, X } from 'lucide-react'
import { readSnapshot } from '../snapshot'
import { date } from './Report'

export function ThemeSwitch() {
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark')
  const label = dark ? 'Switch to light theme' : 'Switch to dark theme'
  function toggle() {
    const theme = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = theme
    setDark(!dark)
    try { localStorage.setItem('tracepilot-theme', theme) } catch { /* Private storage may be disabled. */ }
  }
  return <button className="icon-button" title={label} aria-label={label} onClick={toggle}>
    {dark ? <Sun size={18}/> : <Moon size={18}/>}
  </button>
}

export function ImportButton({ onImport }) {
  const dialog = useRef(null)
  const sequence = useRef(0)
  const [state, setState] = useState({})
  const { preview, error, loading } = state
  async function inspect(file) {
    if (!file) return
    const id = ++sequence.current
    setState({ loading: true })
    try {
      const result = await readSnapshot(file)
      if (id === sequence.current) setState({ preview: result })
    } catch (err) {
      if (id === sequence.current) setState({ error: err.message })
    }
  }
  const close = () => dialog.current.close()
  return <>
    <button className="import-action" onClick={() => dialog.current.showModal()}><Upload size={16}/>Import JSON</button>
    <dialog ref={dialog} aria-labelledby="import-title" onClose={() => {
      sequence.current++
      setState({})
    }}>
      <div className="row"><h2 id="import-title">Import usage data</h2>
        <button className="icon-button" aria-label="Close import" onClick={close}><X size={18}/></button>
      </div>
      <p>Explore a JSON file in this tab. Your file stays on this device and the default data remains unchanged.</p>
      <label className="drop" onDragOver={e => e.preventDefault()} onDrop={e => {
        e.preventDefault()
        inspect(e.dataTransfer.files[0])
      }}>
        <FileJson size={26}/><strong>{preview?.name || 'Choose a JSON file or drop it here'}</strong>
        <small>{preview ? 'Choose another file' : 'Up to 5 MB · 10,000 service-days'}</small>
        <input type="file" aria-label="Choose JSON file" accept=".json,application/json"
          onChange={e => { inspect(e.target.files[0]); e.target.value = '' }}/>
      </label>
      <div aria-live="polite">
        {loading && <p>Checking records…</p>}
        {error && <p role="alert">{error}</p>}
        {preview && <div className="preview">
          <strong>{date(preview.catalog.from, true)} – {date(preview.catalog.to, true)}</strong>
          <p>Services: {preview.summary.services} · Accepted records: {preview.summary.accepted} · Quality issues: {preview.summary.issues}</p>
        </div>}
      </div>
      <details><summary>Expected JSON format</summary>
        <p>Use one record per service per day, with one region per service. Include 14 consecutive days for weekly comparisons.</p>
        <pre>{JSON.stringify([{ date: '2026-10-01', service: 'orders', region: 'us-east-1',
          requests: 12000, errors: 36, p95_ms: 180, cost_usd: 8.25 }], null, 2)}</pre>
      </details>
      <div className="dialog-actions"><button onClick={close}>Cancel</button>
        <button className="import-action" disabled={!preview} onClick={() => { onImport(preview); close() }}>View insights</button>
      </div>
    </dialog>
  </>
}
