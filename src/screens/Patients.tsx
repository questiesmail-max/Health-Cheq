import { useState } from 'react'
import { ErrorNote, Flag, Header, Icon } from '../components.tsx'
import { formatDate } from '../format.ts'
import { UNREADABLE, type Records } from '../lib/patients.ts'
import { vitalFlags } from '../lib/vitals.ts'

type Props = { records: Records; onOpen: (id: string) => void; onLoadDemo: () => Promise<void> }

export function Patients({ records: { patients, unreadable }, onOpen, onLoadDemo }: Props) {
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [failure, setFailure] = useState<unknown>()
  const wanted = search.trim().toLowerCase()
  // An unreadable visit can't say whose it is, so never claim there were none.
  const noVisits = unreadable.some((rec) => rec.kind !== 'patient') ? 'No readable visits' : 'No visits yet'
  const shown = patients.filter((p) => p.fullName.toLowerCase().includes(wanted))

  async function loadDemo() {
    setLoading(true)
    setFailure(undefined)
    await onLoadDemo().catch(setFailure)
    setLoading(false)
  }

  return (
    <main>
      <Header title="Patients" />
      {patients.length > 0 && (
        <input
          type="search"
          aria-label="Search by name"
          placeholder="Search by name"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      )}
      {failure !== undefined && <ErrorNote message="The demo data didn't finish loading. Forget all data, then try again." cause={failure} />}
      {patients.length === 0 && unreadable.length === 0 && (
        <>
          <p className="empty">No patients yet. Tap Add to save the first one.</p>
          <button type="button" className="link" disabled={loading} onClick={() => void loadDemo()}>
            {loading ? 'Loading…' : 'Load demo data (5 made-up patients)'}
          </button>
        </>
      )}
      {patients.length > 0 && shown.length === 0 && <p className="empty">No patient matches “{search.trim()}”.</p>}
      <ul className="list">
        {shown.map((p) => {
          const last = p.visits[0]
          return (
            <li key={p.id}>
              <button type="button" className="card row" onClick={() => onOpen(p.id)}>
                <strong>{p.fullName}</strong>
                {p.info && <span className="meta">{p.info.village}</span>}
                <span className="meta">
                  {last ? (
                    <>
                      {formatDate(last.ts)} · BP {last.bpSys}/{last.bpDia} <Flag flag={vitalFlags(last).bp} />
                    </>
                  ) : (
                    noVisits
                  )}
                </span>
                <Icon name="forward" />
              </button>
            </li>
          )
        })}
        {!wanted &&
          unreadable.map((rec) => (
            <li key={rec.seq} className="card row unreadable">
              <strong>{UNREADABLE}</strong>
              <span className="meta">
                {rec.kind[0].toUpperCase() + rec.kind.slice(1)} saved {formatDate(rec.ts)}
              </span>
            </li>
          ))}
      </ul>
    </main>
  )
}
