import { useCallback, useEffect, useRef, useState } from 'react'
import { ErrorNote } from '../components.tsx'
import { formatDate } from '../format.ts'
import { verifyChain, type Status } from '../lib/chain.ts'
import { db, type Rec } from '../lib/db.ts'
import { isTampered, tamper, undoTamper } from '../lib/tamper.ts'

const KIND: Record<Rec['kind'], string> = {
  genesis: 'Device key',
  patient: 'Patient',
  visit: 'Visit',
  correction: 'Correction',
  witness: 'Witness',
}

const RESULT: Record<Status, string> = {
  intact: 'Intact',
  content: 'Content changed',
  signature: 'Signature invalid',
  order: 'Record missing or out of order',
  unverified: 'Unverified (chain broken above)',
}

const look = (status: Status) => (status === 'intact' || status === 'unverified' ? status : 'broken')
const MARK = { intact: '✓', broken: '✕', unverified: '!' }
const START = { done: 0, total: 1 }
const short = (hash: string) => `${hash.slice(0, 6)}…${hash.slice(-4)}`

async function checkAll(onProgress: (progress: { done: number; total: number }) => void) {
  const recs = await db.records.toArray()
  return { recs, statuses: await verifyChain(recs, (done) => onProgress({ done, total: recs.length })) }
}

export function Verify({ onRecordsChanged }: { onRecordsChanged: () => Promise<void> }) {
  const [progress, setProgress] = useState<{ done: number; total: number } | undefined>(START)
  const [result, setResult] = useState<{ recs: Rec[]; statuses: Status[] }>()
  const [failure, setFailure] = useState<unknown>()
  const [panelOpen, setPanelOpen] = useState(false)
  const [tampered, setTampered] = useState(false)
  const taps = useRef<number[]>([])
  const breakRow = useRef<HTMLLIElement>(null)

  const check = useCallback(
    () =>
      checkAll(setProgress)
        .then(setResult, setFailure)
        .finally(() => setProgress(undefined)),
    [],
  )

  useEffect(() => {
    void check()
    isTampered().then(setTampered, setFailure)
  }, [check])

  function verifyNow() {
    setFailure(undefined)
    setResult(undefined)
    setProgress(START)
    void check()
  }

  // Braces matter: newer browsers return a promise here, and React would treat it as a cleanup function.
  const showBreak = () => {
    breakRow.current?.scrollIntoView({ block: 'center' })
  }
  useEffect(showBreak, [result])

  function tapLogo() {
    const now = Date.now()
    taps.current = [...taps.current.filter((t) => now - t < 2000), now]
    if (taps.current.length >= 5) setPanelOpen(true)
  }

  async function change(action: () => Promise<void>) {
    try {
      await action()
      setTampered(await isTampered())
      await onRecordsChanged()
    } catch (error) {
      setFailure(error)
    }
  }

  const breakAt = result ? result.statuses.findIndex((s) => look(s) === 'broken') : -1

  return (
    <main className="with-bottom-button">
      <header className="title-row">
        <h1>Chain Inspector</h1>
        <button type="button" className="logo" aria-label="Health Cheq" onClick={tapLogo}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 13 L10 18 L19 7" />
          </svg>
        </button>
      </header>

      {panelOpen && (
        <section className="card" aria-label="Demo controls">
          {tampered ? (
            <button type="button" className="primary" onClick={() => void change(undoTamper).then(verifyNow)}>
              Undo tamper
            </button>
          ) : (
            <button type="button" className="primary danger" onClick={() => void change(tamper)}>
              Tamper (demo)
            </button>
          )}
          <button type="button" className="link" onClick={() => setPanelOpen(false)}>
            Close
          </button>
        </section>
      )}

      {failure !== undefined && <ErrorNote message="The check didn't finish. Tap Verify now to try again." cause={failure} />}
      {progress && <progress aria-label="Checking records" value={progress.done} max={progress.total} />}

      {result && breakAt >= 0 && (
        <div role="alert" className="alert">
          <strong>Integrity alert</strong>
          <button type="button" className="link" onClick={showBreak}>
            Record #{result.recs[breakAt].seq}: {RESULT[result.statuses[breakAt]]}
          </button>
        </div>
      )}
      {result && result.recs.length === 0 && <ErrorNote message="No records found. Even a new phone should have one." />}
      {result && result.recs.length > 0 && breakAt < 0 && (
        <p role="status" className="all-intact">
          All {result.recs.length} records intact
        </p>
      )}

      {result && (
        <ol className="timeline">
          {result.recs.map((rec, i) => {
            const status = result.statuses[i]
            return (
              <li key={rec.seq} className={look(status)} ref={i === breakAt ? breakRow : undefined}>
                <span className="mark" aria-hidden="true">
                  {MARK[look(status)]}
                </span>
                <div className="record">
                  <strong>
                    #{rec.seq} {KIND[rec.kind]}
                  </strong>
                  <p className="result">{RESULT[status]}</p>
                  <p className="meta">{formatDate(rec.ts)}</p>
                  <p className="hash">
                    {short(rec.prevHash)} → {short(rec.hash)}
                  </p>
                  <details>
                    <summary>Proof details</summary>
                    <dl>
                      <dt>Hash</dt>
                      <dd className="hash">{rec.hash}</dd>
                      <dt>Previous hash</dt>
                      <dd className="hash">{rec.prevHash}</dd>
                      <dt>Signature</dt>
                      <dd className="hash">{rec.sig}</dd>
                      <dt>Device public key</dt>
                      <dd className="hash">{result.recs[0].ct}</dd>
                    </dl>
                  </details>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      <div className="bottom-bar">
        <button type="button" className="primary" disabled={progress !== undefined} onClick={verifyNow}>
          {progress ? 'Checking…' : 'Verify now'}
        </button>
      </div>
    </main>
  )
}
