import { useState } from 'react'
import { ErrorNote, Header, Input } from '../components.tsx'
import { focusFirstError } from '../focusFirstError.ts'
import { formatDate } from '../format.ts'
import type { Correction, PatientView, Visit, VisitView } from '../lib/patients.ts'
import { checkVitals, FIELDS, VITAL_NAMES, type VitalInputs, type Vitals } from '../lib/vitals.ts'

type Props = {
  patient: PatientView
  correcting?: VisitView
  others: PatientView[]
  onBack: () => void
  onSave: (visit: Visit | Correction) => Promise<void>
}

const NOTE_MAX = 500
const WRONG_PATIENT = 'Wrong patient'
const OTHER = 'Other'
const REASONS = ['Typo', WRONG_PATIENT, 'Re-measured', OTHER]

export function AddVisit({ patient, correcting, others, onBack, onSave }: Props) {
  const [inputs, setInputs] = useState<VitalInputs>(() =>
    Object.fromEntries(VITAL_NAMES.filter((name) => correcting?.[name] !== undefined).map((name) => [name, String(correcting?.[name])])),
  )
  const [note, setNote] = useState(correcting?.note ?? '')
  const [reason, setReason] = useState('')
  const [otherReason, setOtherReason] = useState('')
  const [movedTo, setMovedTo] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>()
  const { values, errors: vitalErrors } = checkVitals(inputs)

  const moving = reason === WRONG_PATIENT
  const same =
    correcting && !moving && note.trim() === (correcting.note ?? '') && VITAL_NAMES.every((name) => values[name] === correcting[name])
  const errors: Partial<Record<keyof Vitals | 'reason' | 'otherReason' | 'movedTo', string>> = {
    ...vitalErrors,
    reason: correcting && !reason ? 'Choose one.' : undefined,
    otherReason: reason === OTHER && !otherReason.trim() ? 'Enter the reason.' : undefined,
    movedTo: moving && !movedTo ? 'Choose the right patient.' : undefined,
  }
  const invalid = Object.values(errors).some(Boolean)

  async function submit() {
    setTried(true)
    if (invalid || same) return focusFirstError()
    setBusy(true)
    setFailure(undefined)
    try {
      // No errors means every required vital is present.
      const visit = { patientId: moving ? movedTo : patient.id, ...(values as Vitals), note: note.trim() || undefined }
      await onSave(correcting ? { ...visit, refSeq: correcting.seq, reason: reason === OTHER ? otherReason.trim() : reason } : visit)
    } catch (error) {
      setFailure(error)
      setBusy(false)
    }
  }

  return (
    <main>
      <Header title={correcting ? 'Correct visit' : 'Add visit'} onBack={onBack} />
      <p className="meta">
        {patient.fullName}
        {correcting && ` · ${formatDate(correcting.ts)}`}
      </p>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        {correcting && (
          <>
            <p>The first values stay on record. This adds a correction after them.</p>
            <fieldset className="field" aria-describedby={tried && errors.reason ? 'reason-note' : undefined}>
              <legend>Reason</legend>
              <div className="choices">
                {REASONS.filter((option) => option !== WRONG_PATIENT || others.length > 0).map((option) => (
                  <label key={option} className="choice">
                    <input type="radio" name="reason" checked={reason === option} onChange={() => setReason(option)} />
                    {option}
                  </label>
                ))}
              </div>
              {tried && errors.reason && (
                <p id="reason-note" className="field-error">
                  {errors.reason}
                </p>
              )}
            </fieldset>
            {reason === OTHER && (
              <Input
                id="otherReason"
                label="What was wrong"
                autoComplete="off"
                maxLength={100}
                value={otherReason}
                onChange={(e) => setOtherReason(e.target.value)}
                error={tried ? errors.otherReason : undefined}
              />
            )}
            {moving && (
              <div className="field">
                <label htmlFor="movedTo">Right patient</label>
                <select
                  id="movedTo"
                  value={movedTo}
                  aria-invalid={tried && !!errors.movedTo}
                  aria-describedby={tried && errors.movedTo ? 'movedTo-note' : undefined}
                  onChange={(e) => setMovedTo(e.target.value)}
                >
                  <option value="">Choose a patient</option>
                  {others.map(({ id, fullName, info }) => (
                    <option key={id} value={id}>
                      {fullName} · {info?.birthYear} · {info?.village}
                    </option>
                  ))}
                </select>
                {tried && errors.movedTo && (
                  <p id="movedTo-note" className="field-error">
                    {errors.movedTo}
                  </p>
                )}
              </div>
            )}
          </>
        )}
        {VITAL_NAMES.map((name) => {
          const { label, unit, required, decimal } = FIELDS[name]
          return (
            <Input
              key={name}
              id={name}
              label={`${label}, ${unit}${required ? '' : ' (optional)'}`}
              inputMode={decimal ? 'decimal' : 'numeric'}
              autoComplete="off"
              value={inputs[name] ?? ''}
              onChange={(e) => setInputs({ ...inputs, [name]: e.target.value })}
              error={tried ? errors[name] : undefined}
            />
          )
        })}
        <div className="field">
          <label htmlFor="note">Note (optional)</label>
          <textarea
            id="note"
            rows={4}
            maxLength={NOTE_MAX}
            aria-describedby="note-hint"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <p id="note-hint" className="hint">
            Symptoms and medication given. {note.length}/{NOTE_MAX}
          </p>
        </div>
        {tried && (invalid || same) && (
          <p role="alert" className="field-error">
            Not saved yet. {invalid ? 'Check the values marked above.' : 'Change a value first.'}
          </p>
        )}
        {failure !== undefined && <ErrorNote message="Not saved. Check the phone has free space, then try again." cause={failure} />}
        <button className="primary" disabled={busy}>
          {busy ? 'Saving…' : correcting ? 'Save correction' : 'Save visit'}
        </button>
      </form>
    </main>
  )
}
