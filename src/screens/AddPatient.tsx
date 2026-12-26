import { useState } from 'react'
import { ErrorNote, Header, Input } from '../components.tsx'
import { focusFirstError } from '../focusFirstError.ts'
import type { Patient, PatientView } from '../lib/patients.ts'

type Props = { patients: PatientView[]; onSave: (patient: Patient) => Promise<void> }

const SEXES: Patient['sex'][] = ['Female', 'Male', 'Other']

export function AddPatient({ patients, onSave }: Props) {
  const [fullName, setFullName] = useState('')
  const [birthYear, setBirthYear] = useState('')
  const [sex, setSex] = useState<Patient['sex']>()
  const [village, setVillage] = useState('')
  const [consent, setConsent] = useState(false)
  const [tried, setTried] = useState(false)
  const [duplicate, setDuplicate] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>()
  const [thisYear] = useState(() => new Date().getFullYear())

  const year = Number(birthYear)
  const name = fullName.trim()
  const errors = {
    fullName: name ? undefined : 'Enter the full name.',
    birthYear: !/^\d{4}$/.test(birthYear) || year < 1900
      ? 'Enter a 4-digit year, like 1952.'
      : year > thisYear
        ? 'Use the Western year: the Thai year minus 543 (2495 is 1952).'
        : undefined,
    sex: sex ? undefined : 'Choose one.',
    village: village.trim() ? undefined : 'Enter the village.',
    consent: consent ? undefined : 'The patient must agree before you save.',
  }
  const show = (error?: string) => (tried ? error : undefined)
  const villages = [...new Set(patients.flatMap((p) => p.info?.village ?? []))]

  async function submit() {
    setTried(true)
    if (Object.values(errors).some(Boolean) || !sex) return focusFirstError()
    const exists = patients.some((p) => p.info?.birthYear === year && p.fullName.toLowerCase() === name.toLowerCase())
    if (exists && !duplicate) return setDuplicate(true)
    setBusy(true)
    setFailure(undefined)
    try {
      await onSave({ id: crypto.randomUUID(), fullName: name, birthYear: year, sex, village: village.trim(), consent: true })
    } catch (error) {
      setFailure(error)
      setBusy(false)
    }
  }

  return (
    <main>
      <Header title="Add patient" />
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <Input
          id="fullName"
          label="Full name"
          autoComplete="off"
          value={fullName}
          onChange={(e) => {
            setFullName(e.target.value)
            setDuplicate(false)
          }}
          error={show(errors.fullName)}
        />
        <Input
          id="birthYear"
          label="Birth year"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={birthYear}
          onChange={(e) => {
            setBirthYear(e.target.value)
            setDuplicate(false)
          }}
          error={show(errors.birthYear)}
          hint="Western year, like 1952"
        />
        <fieldset className="field" aria-describedby={show(errors.sex) && 'sex-note'}>
          <legend>Sex</legend>
          <div className="choices">
            {SEXES.map((option) => (
              <label key={option} className="choice">
                <input type="radio" name="sex" checked={sex === option} onChange={() => setSex(option)} />
                {option}
              </label>
            ))}
          </div>
          {show(errors.sex) && <p id="sex-note" className="field-error">{errors.sex}</p>}
        </fieldset>
        <Input
          id="village"
          label="Village"
          autoComplete="off"
          list="villages"
          value={village}
          onChange={(e) => setVillage(e.target.value)}
          error={show(errors.village)}
        />
        <datalist id="villages">
          {villages.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
        <div className="field">
          <label className="choice">
            <input
              type="checkbox"
              checked={consent}
              aria-invalid={!!show(errors.consent)}
              aria-describedby={show(errors.consent) && 'consent-note'}
              onChange={(e) => setConsent(e.target.checked)}
            />
            Patient consented to keeping this record
          </label>
          {show(errors.consent) && <p id="consent-note" className="field-error">{errors.consent}</p>}
        </div>
        {duplicate && (
          <p role="alert" className="warning">
            A patient with this name and birth year already exists. Go back to check, or save anyway.
          </p>
        )}
        {failure !== undefined && <ErrorNote message="Not saved. Check the phone has free space, then try again." cause={failure} />}
        <button className="primary" disabled={busy}>
          {busy ? 'Saving…' : duplicate ? 'Save anyway' : 'Save patient'}
        </button>
      </form>
    </main>
  )
}
