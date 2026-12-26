import { Fragment, type ReactNode } from 'react'
import { Flag, Header, ProofBadges } from '../components.tsx'
import { ExportButton } from '../ExportButton.tsx'
import { formatDate } from '../format.ts'
import type { PatientView, VisitView } from '../lib/patients.ts'
import { FIELDS, vitalFlags, type Vitals } from '../lib/vitals.ts'

type Props = {
  patient: PatientView
  unreadableVisits: number
  anchoredSeq: number
  justSaved: boolean
  onBack: () => void
  onAddVisit: () => void
  onCorrect: (visit: VisitView) => void
  onExport: () => Promise<string>
}

const OPTIONAL = ['pulse', 'tempC', 'spo2', 'glucose'] satisfies (keyof Vitals)[]

const bp = (v: VisitView) => `${v.bpSys}/${v.bpDia}`

/** This visit and every version before it, newest first. */
function versions(visit: VisitView): VisitView[] {
  const before = visit.correction?.before
  return before ? [visit, ...versions(before)] : [visit]
}

/** The current value, with each different earlier one struck through before it. */
function Value({ of, read, children }: { of: VisitView; read: (v: VisitView) => string | number | undefined; children?: ReactNode }) {
  const [now, ...earlier] = versions(of).map(read).filter((value, i, all) => i === 0 || value !== all[i - 1])
  return (
    <>
      {earlier.reverse().map(
        (value, i) =>
          value !== undefined && (
            <Fragment key={i}>
              <del>
                <span className="sr-only">Was </span>
                {value}
              </del>{' '}
            </Fragment>
          ),
      )}
      {now === undefined ? <span className="meta">Removed</span> : <>{now}{children}</>}
    </>
  )
}

function VisitCard({ visit, anchored, locking, onCorrect }: { visit: VisitView; anchored: boolean; locking: boolean; onCorrect: () => void }) {
  const flags = vitalFlags(visit)
  const all = versions(visit)
  return (
    <li className={locking ? 'card locking' : 'card'}>
      <div className="card-head">
        <h3>{formatDate(visit.ts)}</h3>
        <button type="button" className="link" aria-label={`Correct visit of ${formatDate(visit.ts)}`} onClick={onCorrect}>
          Correct
        </button>
      </div>
      <dl>
        <div>
          <dt>Blood pressure</dt>
          <dd>
            <Value of={visit} read={bp}>
              {' '}mmHg <Flag flag={flags.bp} />
            </Value>
          </dd>
        </div>
        {OPTIONAL.map(
          (name) =>
            all.some((v) => v[name] !== undefined) && (
              <div key={name}>
                <dt>{FIELDS[name].label}</dt>
                <dd>
                  <Value of={visit} read={(v) => v[name]}>
                    {' '}{FIELDS[name].unit} <Flag flag={flags[name]} />
                  </Value>
                </dd>
              </div>
            ),
        )}
      </dl>
      {all.some((v) => v.note) && (
        <p className="note">
          <Value of={visit} read={(v) => v.note} />
        </p>
      )}
      {all.map(
        ({ correction, lastSeq }) =>
          correction && (
            <p key={lastSeq} className="meta">
              Corrected: {correction.reason} · {formatDate(correction.ts)}
            </p>
          ),
      )}
      <ProofBadges anchored={anchored} />
    </li>
  )
}

export function PatientDetail({ patient, unreadableVisits, anchoredSeq, justSaved, onBack, onAddVisit, onCorrect, onExport }: Props) {
  const { fullName, info, visits, moved } = patient
  const newest = Math.max(...visits.map((v) => v.lastSeq))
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
        {visits.map((visit) => (
          <VisitCard
            key={visit.seq}
            visit={visit}
            anchored={visit.lastSeq <= anchoredSeq}
            locking={justSaved && visit.lastSeq === newest}
            onCorrect={() => onCorrect(visit)}
          />
        ))}
        {moved.map((visit) => (
          <li key={visit.seq} className="card">
            <h3>{formatDate(visit.ts)}</h3>
            <p>
              <del>Blood pressure {bp(visit)} mmHg</del>
            </p>
            {/* The other patient's name stays off this page. */}
            <p className="meta">Corrected: Wrong patient. This visit belongs to someone else.</p>
          </li>
        ))}
      </ul>
      {visits.length > 0 && <p className="meta">Labels like High mark values to check. They are not advice.</p>}
      {info && <ExportButton label="Export for clinic" onExport={onExport} />}
      <div className="bottom-bar">
        <button type="button" className="primary" onClick={onAddVisit}>
          Add visit
        </button>
      </div>
    </main>
  )
}
