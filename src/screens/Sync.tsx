import { Browser } from '@capacitor/browser'
import { useEffect, useState } from 'react'
import { ErrorNote, Header, OnlineBadge } from '../components.tsx'
import { formatDate } from '../format.ts'
import type { Anchor } from '../lib/db.ts'
import { burnerAddress, burnerFunds, explorerUrl } from '../lib/network.ts'
import { storageIsProtected } from '../lib/session.ts'
import type { Sync as SyncProps } from '../useSync.ts'

type Funds = Awaited<ReturnType<typeof burnerFunds>>

const OFFLINE = 'No internet yet. Your records are safe and will sync later.'
const FAILED = "Couldn't anchor yet. Your records are safe on this phone. Check the anchor account below, then tap Anchor now."

function BasescanLink({ anchor, label }: { anchor: Anchor; label: string }) {
  if (!anchor.txHash) return <p className="meta">Already on Base Sepolia from an earlier try.</p>
  const url = explorerUrl(anchor.txHash)
  return (
    <a
      className="link"
      href={url}
      onClick={(e) => {
        e.preventDefault()
        void Browser.open({ url })
      }}
    >
      {label}
    </a>
  )
}

export function Sync({ anchors, pending, busy, error, trigger }: SyncProps) {
  const [funds, setFunds] = useState<Funds>()
  const [protectedStorage, setProtectedStorage] = useState<boolean>()
  const done = anchors.filter((a) => a.status === 'anchored').sort((a, b) => b.seq - a.seq)
  const [latest, ...earlier] = done

  useEffect(() => {
    storageIsProtected().then(setProtectedStorage, () => setProtectedStorage(undefined))
  }, [])

  // Read again after every anchor and every failure; offline it simply stays unknown.
  useEffect(() => {
    burnerFunds().then(setFunds, () => setFunds(undefined))
  }, [done.length, error])

  return (
    <main className="with-bottom-button">
      <Header title="Sync" />
      <OnlineBadge />
      <section className="card" aria-live="polite">
        <h2>Pending: {pending}</h2>
        <p className="meta">
          {busy
            ? 'Anchoring on Base Sepolia…'
            : pending === 0
              ? 'Every record is anchored.'
              : 'Saved on this phone. They anchor by themselves when internet returns.'}
        </p>
      </section>
      {error && <ErrorNote message={error.offline ? OFFLINE : FAILED} cause={error.cause} />}

      {latest?.status === 'anchored' && (
        <section className="card">
          <h2>Last anchor</h2>
          <p>
            Records up to #{latest.seq} · {formatDate(latest.ts)}
          </p>
          <BasescanLink anchor={latest} label="View on Basescan" />
          <p>32 bytes on-chain, zero patient data</p>
          {latest.gasUsed && (
            <p className="meta">
              Gas used {latest.gasUsed} · Paid {latest.paid} test ETH
            </p>
          )}
        </section>
      )}

      {earlier.length > 0 && (
        <details className="card">
          <summary>Earlier anchors ({earlier.length})</summary>
          <ul className="list">
            {earlier.map((a) => (
              <li key={a.seq}>
                <BasescanLink anchor={a} label={`Up to #${a.seq} · ${formatDate(a.ts)}`} />
              </li>
            ))}
          </ul>
        </details>
      )}

      <section className="card">
        <h2>Anchor account</h2>
        <p className="meta">Pays the network fee. Test money only.</p>
        <p className="hash selectable">{burnerAddress()}</p>
        <p>Balance: {funds ? `${funds.balance} test ETH` : 'unknown until online'}</p>
        {funds?.low && <p className="field-error">Too low for one more anchor. Send test ETH to this address.</p>}
      </section>

      {protectedStorage !== undefined && (
        <p className="meta">
          {protectedStorage
            ? 'Storage: protected. The phone keeps these records until you delete the app.'
            : 'Storage: not protected. The phone may clear these records if it runs out of space.'}
        </p>
      )}

      <div className="bottom-bar">
        <button type="button" className="primary" disabled={busy || pending === 0} onClick={() => trigger(true)}>
          {busy ? 'Anchoring…' : 'Anchor now'}
        </button>
      </div>
    </main>
  )
}
