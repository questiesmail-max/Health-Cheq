import { useEffect, useState } from 'react'
import { ErrorNote, Header, Input, OnlineBadge } from '../components.tsx'
import { unlock } from '../lib/session.ts'

type Props = { onUnlocked: (key: CryptoKey) => void; onForgot: () => void }

export function Unlock({ onUnlocked, onForgot }: Props) {
  const [passphrase, setPassphrase] = useState('')
  const [busy, setBusy] = useState(false)
  // shortcut: the delay restarts when the app is reopened; PBKDF2 is the real brake on guessing.
  const [wrongTries, setWrongTries] = useState(0)
  const [wait, setWait] = useState(0)
  const [failure, setFailure] = useState<unknown>()

  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  async function submit() {
    setBusy(true)
    setFailure(undefined)
    try {
      const key = await unlock(passphrase)
      if (key) return onUnlocked(key)
      setPassphrase('')
      setWait(Math.min(2 ** wrongTries, 30))
      setWrongTries(wrongTries + 1)
    } catch (error) {
      setFailure(error)
    }
    setBusy(false)
  }

  return (
    <main>
      <Header title="Health Cheq" />
      <OnlineBadge />
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <Input
          id="passphrase"
          label="Clinic passphrase"
          type="password"
          autoComplete="off"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
          error={wrongTries > 0 && !passphrase ? `Wrong passphrase.${wait > 0 ? ` Try again in ${wait} s.` : ' Try again.'}` : undefined}
        />
        {failure !== undefined && <ErrorNote message="Couldn't unlock. Close the app and try again." cause={failure} />}
        <button className="primary" disabled={busy || wait > 0 || !passphrase}>
          {busy ? (
            <>
              <span className="spinner" aria-hidden="true" /> Unlocking…
            </>
          ) : (
            'Unlock'
          )}
        </button>
      </form>
      <button type="button" className="link" onClick={onForgot}>
        Forgot passphrase?
      </button>
    </main>
  )
}
