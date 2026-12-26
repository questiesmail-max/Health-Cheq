import { useState } from 'react'
import { Header, OnlineBadge } from '../components.tsx'
import { formatDate } from '../format.ts'
import { UNREADABLE, type Records } from '../lib/patients.ts'
import { vitalFlags } from '../lib/vitals.ts'

type Props = { records: Records; onOpen: (id: string) => void; onAdd: () => void }

export function Patients({ records: { patients, unreadable }, onOpen, onAdd }: Props) {
  const [search, setSearch] = useState('')
  const wanted = search.trim().toLowerCase()
  // An unreadable visit can't say whose it is, so never claim there were none.
  const noVisits = unreadable.some((rec) => rec.kind === 'visit') ? 'No readable visits' : 'No visits yet'
  const shown = patients.filter((p) => p.fullName.toLowerCase().includes(wanted))

  return (
    <main className="with-bottom-button">
      <Header title="Patients" />
      <OnlineBadge />
      {patients.length > 0 && (
        <input
          type="search"
          aria-label="Search by name"
          placeholder="Search by name"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      )}
      {patients.length === 0 && unreadable.length === 0 && <p className="empty">No patients yet. Add the first one.</p>}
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
                      {formatDate(last.ts)} · BP {last.bpSys}/{last.bpDia}{' '}
                      {vitalFlags(last).bp && <span className="flag">{vitalFlags(last).bp}</span>}
                    </>
                  ) : (
                    noVisits
                  )}
                </span>
              </button>
            </li>
          )
        })}
        {!wanted &&
          unreadable.map((rec) => (
            <li key={rec.seq} className="card row unreadable">
              <strong>{UNREADABLE}</strong>
              <span className="meta">
                {rec.kind === 'patient' ? 'Patient' : 'Visit'} saved {formatDate(rec.ts)}
              </span>
            </li>
          ))}
      </ul>
      <div className="bottom-bar">
        <button type="button" className="primary" onClick={onAdd}>
          Add patient
        </button>
      </div>
    </main>
  )
}
