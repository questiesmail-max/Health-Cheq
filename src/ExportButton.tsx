import { useRef, useState } from 'react'
import { ErrorNote } from './components.tsx'

/** Asks first, because the file is plain text, then says what was exported. */
export function ExportButton({ label, onExport }: { label: string; onExport: () => Promise<string> }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const [failure, setFailure] = useState<unknown>()

  async function run() {
    dialog.current?.close()
    setBusy(true)
    setResult('')
    setFailure(undefined)
    try {
      setResult(await onExport())
    } catch (error) {
      setFailure(error)
    }
    setBusy(false)
  }

  return (
    <>
      <button type="button" className="link" disabled={busy} onClick={() => dialog.current?.showModal()}>
        {busy ? 'Exporting…' : label}
      </button>
      <p role="status">{result}</p>
      {failure !== undefined && <ErrorNote message="Couldn't export. Your records are safe on this phone. Try again." cause={failure} />}
      <dialog ref={dialog} className="confirm" aria-labelledby="export-warning">
        <p id="export-warning">
          This file shows names and readings in plain text. Anyone who gets the file can read it. Share it only with the clinic.
        </p>
        <div className="actions">
          <button type="button" className="link" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button type="button" className="primary" onClick={() => void run()}>
            Export
          </button>
        </div>
      </dialog>
    </>
  )
}
