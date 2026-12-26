import { useState } from 'react'
import { ErrorNote, Header } from '../components.tsx'
import { forgetAllData } from '../lib/session.ts'

export function Forgot({ onBack }: { onBack: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>()

  async function forget() {
    setBusy(true)
    try {
      await forgetAllData()
      location.reload()
    } catch (error) {
      setFailure(error)
      setBusy(false)
    }
  }

  return (
    <main>
      <Header title="Forgot passphrase" onBack={onBack} />
      <p>The records on this phone can't be recovered without the passphrase. We have no copy of it, and no other way in.</p>
      <p>If someone else at the clinic knows it, go back and use it. Otherwise you can forget all data and start again.</p>
      {failure !== undefined && <ErrorNote message="Some data is still here. Try again." cause={failure} />}
      {confirming ? (
        <section className="card" aria-label="Confirm">
          <p>
            <strong>Forget every patient and visit on this phone?</strong> This can't be undone.
          </p>
          <button type="button" className="primary danger" disabled={busy} onClick={() => void forget()}>
            {busy ? 'Forgetting…' : 'Yes, forget all data'}
          </button>
          <button type="button" className="link" disabled={busy} onClick={() => setConfirming(false)}>
            Keep the data
          </button>
        </section>
      ) : (
        <button type="button" className="primary danger" onClick={() => setConfirming(true)}>
          Forget all data
        </button>
      )}
    </main>
  )
}
