import { Flag, Header, ProofBadges } from '../components.tsx'
import { formatDate } from '../format.ts'
import type { PatientView, VisitView } from '../lib/patients.ts'
import { FIELDS, vitalFlags, type Vitals } from '../lib/vitals.ts'

type Props = { patient: PatientView; unreadableVisits: number; anchoredSeq: number; justSaved: boolean; onBack: () => void; onAddVisit: () => void }

const OPTIONAL = ['pulse', 'tempC', 'spo2', 'glucose'] satisfies (keyof Vitals)[]

function VisitCard({ visit, anchored, locking }: { visit: VisitView; anchored: boolean; locking: boolean }) {
  const flags = vitalFlags(visit)
  return (
    <li className={locking ? 'card locking' : 'card'}>
      <h3>{formatDate(visit.ts)}</h3>
      <dl>
        <div>
          <dt>Blood pressure</dt>
          <dd>
            {visit.bpSys}/{visit.bpDia} mmHg <Flag flag={flags.bp} />
          </dd>
        </div>
        {OPTIONAL.map(
          (name) =>
            visit[name] !== undefined && (
              <div key={name}>
                <dt>{FIELDS[name].label}</dt>
                <dd>
                  {visit[name]} {FIELDS[name].unit} <Flag flag={flags[name]} />
                </dd>
              </div>
            ),
        )}
      </dl>
      {visit.note && <p className="note">{visit.note}</p>}
      <ProofBadges anchored={anchored} />
    </li>
  )
}

export function PatientDetail({ patient, unreadableVisits, anchoredSeq, justSaved, onBack, onAddVisit }: Props) {
  const { fullName, info, visits } = patient
  return (
    <main>
      <Header title={fullName} onBack={onBack} />
      {info && (
        <p className="meta">
          Born {info.birthYear} · {info.sex} · {info.village} · Consented
        </p>
      )}
      <h2>Visits</h2>
      {unreadableVisits > 0 && (
        <p className="error-note">
          {unreadableVisits === 1 ? '1 visit' : `${unreadableVisits} visits`} on this phone can't be read: record changed. This may
          affect this patient.
        </p>
      )}
      {visits.length === 0 && unreadableVisits === 0 && <p className="empty">No visits yet.</p>}
      <ul className="list">
        {visits.map((visit, i) => (
          <VisitCard key={visit.seq} visit={visit} anchored={visit.seq <= anchoredSeq} locking={justSaved && i === 0} />
        ))}
      </ul>
      {visits.length > 0 && <p className="meta">Labels like High mark values to check. They are not advice.</p>}
      <div className="bottom-bar">
        <button type="button" className="primary" onClick={onAddVisit}>
          Add visit
        </button>
      </div>
    </main>
  )
}
