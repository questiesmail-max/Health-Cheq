import { useState } from 'react'
import { ErrorNote, Header, Input } from '../components.tsx'
import { setUp } from '../lib/session.ts'

const MIN = 8

function strengthHint(passphrase: string) {
  if (passphrase.length < MIN) return `At least ${MIN} characters. Three or four random words work well.`
  if (passphrase.length < 16) return 'OK. Longer is stronger: try adding another word.'
  return 'Good length.'
}

export function SetUp({ onUnlocked }: { onUnlocked: (key: CryptoKey) => void }) {
  const [passphrase, setPassphrase] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [mismatch, setMismatch] = useState(false)
  const [failure, setFailure] = useState<unknown>()

  async function submit() {
    if (passphrase !== repeat) return setMismatch(true)
    setBusy(true)
    setFailure(undefined)
    try {
      onUnlocked(await setUp(passphrase))
    } catch (error) {
      setFailure(error)
      setBusy(false)
    }
  }

  return (
    <main>
      <Header title="Health Cheq" />
      <p>Create the clinic passphrase. It encrypts every record on this phone.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <Input
          id="passphrase"
          label="Passphrase"
          type="password"
          autoComplete="off"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
          hint={strengthHint(passphrase)}
        />
        <Input
          id="repeat"
          label="Type it again"
          type="password"
          autoComplete="off"
          value={repeat}
          onChange={(e) => {
            setRepeat(e.target.value)
            setMismatch(false)
          }}
          error={mismatch ? 'The two passphrases are different. Type them again.' : undefined}
        />
        <p className="warning">Nobody can recover a forgotten passphrase. Without it, the records can't be read.</p>
        {failure !== undefined && <ErrorNote message="Setup didn't finish. Try again." cause={failure} />}
        <button className="primary" disabled={busy || passphrase.length < MIN}>
          {busy ? 'Setting up…' : 'Create passphrase'}
        </button>
      </form>
    </main>
  )
}
