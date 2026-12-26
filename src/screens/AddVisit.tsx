import { useState } from 'react'
import { ErrorNote, Header, Input } from '../components.tsx'
import { focusFirstError } from '../focusFirstError.ts'
import type { PatientView, Visit } from '../lib/patients.ts'
import { checkVitals, FIELDS, VITAL_NAMES, type VitalInputs, type Vitals } from '../lib/vitals.ts'

type Props = { patient: PatientView; onBack: () => void; onSave: (visit: Visit) => Promise<void> }

const NOTE_MAX = 500

export function AddVisit({ patient, onBack, onSave }: Props) {
  const [inputs, setInputs] = useState<VitalInputs>({})
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>()
  const { values, errors } = checkVitals(inputs)

  async function submit() {
    setTried(true)
    if (Object.keys(errors).length > 0) return focusFirstError()
    setBusy(true)
    setFailure(undefined)
    try {
      // No errors means every required vital is present.
      await onSave({ patientId: patient.id, ...(values as Vitals), note: note.trim() || undefined })
    } catch (error) {
      setFailure(error)
      setBusy(false)
    }
  }

  return (
    <main>
      <Header title="Add visit" onBack={onBack} />
      <p className="meta">{patient.fullName}</p>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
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
        {tried && Object.keys(errors).length > 0 && (
          <p role="alert" className="field-error">
            Not saved yet. Check the values marked above.
          </p>
        )}
        {failure !== undefined && <ErrorNote message="Not saved. Check the phone has free space, then try again." cause={failure} />}
        <button className="primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save visit'}
        </button>
      </form>
    </main>
  )
}
