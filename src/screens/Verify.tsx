import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ErrorNote, Icon, ProofBadges } from '../components.tsx'
import { formatDate, shortId } from '../format.ts'
import { checkAnchors, headsNotOnChain, syncStatus } from '../lib/anchor.ts'
import { verifyChain, type Status } from '../lib/chain.ts'
import { db, type Rec } from '../lib/db.ts'
import { checkMessage } from '../lib/mesh.ts'
import { network } from '../lib/network.ts'
import { isSimulatedOffline, simulateOffline } from '../lib/online.ts'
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
  anchor: "Doesn't match the anchor",
  unverified: 'Unverified (chain broken above)',
}

const look = (status: Status) => (status === 'intact' || status === 'unverified' ? status : 'broken')
const MARK = { intact: 'check', broken: 'cross', unverified: 'bang' } as const
const START = { done: 0, total: 1 }
const short = (hash: string) => `${String(hash).slice(0, 6)}…${String(hash).slice(-4)}` // String: a changed record can lack a hash

type Result = {
  recs: Rec[]
  statuses: Status[]
  missing?: number // an anchored record that is no longer on this phone
  witnesses: Map<number, string>
  anchorCount: number
  anchoredSeq: number
  onChain: 'checking' | 'confirmed' | 'unreachable'
}

async function describeWitness({ seq, ct }: Rec): Promise<[number, string]> {
  const message = await checkMessage(ct)
  return [seq, message ? `Saw ${shortId(message.deviceId)} at record #${message.seq}. Its signature is valid.` : "The other phone's signature is invalid."]
}

async function checkAll(onProgress: (progress: { done: number; total: number }) => void, onResult: (result: Result) => void) {
  const [recs, { anchors, anchoredSeq }] = await Promise.all([db.records.toArray(), syncStatus()])
  const statuses = await verifyChain(recs, (done) => onProgress({ done, total: recs.length }))
  const witnesses = new Map(await Promise.all(recs.filter((rec) => rec.kind === 'witness').map(describeWitness)))
  const local = { recs, witnesses, anchorCount: anchors.filter((a) => a.status === 'anchored').length, anchoredSeq }
  // The phone's own copy of the anchors is enough offline, so show that first.
  onResult({ ...local, ...checkAnchors(recs, statuses, anchors), onChain: 'checking' })
  if (anchors.length === 0) return
  const unknown = await headsNotOnChain(network, anchors)
  onResult({ ...local, ...checkAnchors(recs, statuses, anchors, unknown), onChain: unknown ? 'confirmed' : 'unreachable' })
}

const ON_CHAIN = {
  checking: 'match this phone. Checking Base Sepolia…',
  confirmed: 'confirmed on Base Sepolia',
  unreachable: "match this phone's copy. Base Sepolia couldn't be reached to confirm.",
}

export function Verify({ onRecordsChanged }: { onRecordsChanged: () => Promise<void> }) {
  const [progress, setProgress] = useState<{ done: number; total: number } | undefined>(START)
  const [result, setResult] = useState<Result>()
  const [failure, setFailure] = useState<unknown>()
  const [panelOpen, setPanelOpen] = useState(false)
  const [tampered, setTampered] = useState(false)
  const [offline, setOffline] = useState(isSimulatedOffline)
  const taps = useRef<number[]>([])
  const breakRow = useRef<HTMLLIElement>(null)

  const latest = useRef(0)

  const check = useCallback(() => {
    const run = ++latest.current
    // The online part can finish late; it must never replace the result of a newer check.
    const ifLatest = (next: Result) => {
      if (run !== latest.current) return
      setResult(next)
      setProgress(undefined)
    }
    return checkAll(setProgress, ifLatest).catch((error: unknown) => {
      setFailure(error)
      setProgress(undefined)
    })
  }, [])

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

  const breakAt = result ? result.statuses.findIndex((s) => look(s) === 'broken') : -1
  const missing = breakAt < 0 ? result?.missing : undefined
  const intact = result !== undefined && breakAt < 0 && missing === undefined

  // Braces matter: newer browsers return a promise here, and React would treat it as a cleanup function.
  const showBreak = () => {
    breakRow.current?.scrollIntoView({ block: 'center' })
  }
  useEffect(showBreak, [breakAt, missing])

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

  return (
    <main>
      <header className="title-row">
        <h1>Chain Inspector</h1>
        <button type="button" className="logo" aria-label="Health Cheq" onClick={tapLogo}>
          <Icon name="check" />
        </button>
      </header>

      {failure !== undefined && <ErrorNote message="The check didn't finish. Tap Verify now to try again." cause={failure} />}
      {progress && <progress aria-label="Checking records" value={progress.done} max={progress.total} />}

      {result && (breakAt >= 0 || missing !== undefined) && (
        <div role="alert" className="alert">
          <strong>
            <Icon name="notice" /> Integrity alert
          </strong>
          <button type="button" className="link" onClick={showBreak}>
            Record #{missing ?? result.recs[breakAt].seq}: {RESULT[missing === undefined ? result.statuses[breakAt] : 'anchor']}
          </button>
        </div>
      )}
      {result && result.recs.length === 0 && <ErrorNote message="No records found. Even a new phone should have one." />}
      {intact && result.recs.length > 0 && (
        <div role="status" className="all-intact">
          <p className="headline">
            <Icon name="seal" /> All {result.recs.length} records intact
          </p>
          {result.anchorCount > 0 && (
            <p className="meta">
              {result.anchorCount} {result.anchorCount === 1 ? 'anchor' : 'anchors'} {ON_CHAIN[result.onChain]}
            </p>
          )}
        </div>
      )}

      {result && (
        <ol className="timeline">
          {result.recs.map((rec, i) => {
            const status = result.statuses[i]
            return (
              <li key={rec.seq} className={look(status)} ref={i === breakAt ? breakRow : undefined}>
                <span className="mark" aria-hidden="true">
                  <Icon name={MARK[look(status)]} />
                </span>
                <div className="record">
                  <div className="record-head">
                    <strong>
                      #{rec.seq} {KIND[rec.kind]}
                    </strong>
                    <span className="result">{RESULT[status]}</span>
                  </div>
                  <p className="meta">{formatDate(rec.ts)}</p>
                  {result.witnesses.has(rec.seq) && <p>{result.witnesses.get(rec.seq)}</p>}
                  {status === 'anchor' && <p>This record, or one before it, was replaced after it was anchored.</p>}
                  {status === 'intact' && <ProofBadges encrypted={rec.iv !== ''} anchored={rec.seq <= result.anchoredSeq} />}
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
          {missing !== undefined && (
            <li className="broken" ref={breakRow}>
              <span className="mark" aria-hidden="true">
                <Icon name={MARK.broken} />
              </span>
              <div className="record">
                <strong>#{missing}</strong>
                <p className="result">{RESULT.anchor}</p>
                <p>This record was anchored, but it is no longer on this phone.</p>
              </div>
            </li>
          )}
        </ol>
      )}

      <div className="bottom-bar">
        {/* In the fixed bar, so Undo stays in reach after the list scrolls to the changed record. */}
        {panelOpen && (
          <section className="demo-controls" aria-label="Demo controls">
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
            {!Capacitor.isNativePlatform() && (
              <label className="choice">
                <input
                  type="checkbox"
                  checked={offline}
                  onChange={(e) => {
                    setOffline(e.target.checked)
                    simulateOffline(e.target.checked)
                  }}
                />
                Simulate offline
              </label>
            )}
          </section>
        )}
        <button type="button" className="primary" disabled={progress !== undefined} onClick={verifyNow}>
          {progress ? 'Checking…' : 'Verify now'}
        </button>
      </div>
    </main>
  )
}
