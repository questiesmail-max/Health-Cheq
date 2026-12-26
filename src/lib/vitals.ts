export type Vitals = {
  bpSys: number
  bpDia: number
  pulse: number
  tempC?: number
  spo2?: number
  glucose?: number
}

type Field = { label: string; unit: string; min: number; max: number; required?: true; decimal?: true }

export const FIELDS: Record<keyof Vitals, Field> = {
  bpSys: { label: 'Systolic (top)', unit: 'mmHg', min: 50, max: 260, required: true },
  bpDia: { label: 'Diastolic (bottom)', unit: 'mmHg', min: 30, max: 160, required: true },
  pulse: { label: 'Pulse', unit: 'bpm', min: 20, max: 250, required: true },
  tempC: { label: 'Temperature', unit: '°C', min: 30, max: 45, decimal: true },
  spo2: { label: 'Oxygen (SpO₂)', unit: '%', min: 50, max: 100 },
  glucose: { label: 'Blood glucose', unit: 'mg/dL', min: 20, max: 600 },
}

export const VITAL_NAMES = Object.keys(FIELDS) as (keyof Vitals)[]

export type VitalInputs = Partial<Record<keyof Vitals, string>>

export function checkVitals(inputs: VitalInputs) {
  const values: Partial<Vitals> = {}
  const errors: VitalInputs = {}
  for (const name of VITAL_NAMES) {
    const { label, min, max, required, decimal } = FIELDS[name]
    // Some keyboards type a comma as the decimal point.
    const text = (inputs[name] ?? '').trim().replace(',', '.')
    if (!text) {
      if (required) errors[name] = `Enter ${label.toLowerCase()}.`
      continue
    }
    const value = Number(text)
    if (!(decimal ? /^\d+(\.\d+)?$/ : /^\d+$/).test(text)) errors[name] = decimal ? 'Enter a number, like 36.8.' : 'Enter a whole number.'
    else if (value < min || value > max) errors[name] = `Check this value. It must be ${min} to ${max}.`
    else values[name] = value
  }
  if (values.bpSys && values.bpDia && values.bpDia >= values.bpSys) {
    errors.bpDia = 'The bottom number must be lower than the top number.'
  }
  return { values, errors }
}

export type Flags = { bp?: 'High'; pulse?: 'Check'; tempC?: 'Fever'; spo2?: 'Low'; glucose?: 'High' | 'Low' }

/** Labels only, never advice. */
export function vitalFlags({ bpSys, bpDia, pulse, tempC, spo2, glucose }: Vitals): Flags {
  const flags: Flags = {}
  if (bpSys >= 140 || bpDia >= 90) flags.bp = 'High'
  if (pulse < 50 || pulse > 120) flags.pulse = 'Check'
  if (tempC !== undefined && tempC >= 37.5) flags.tempC = 'Fever'
  if (spo2 !== undefined && spo2 < 95) flags.spo2 = 'Low'
  if (glucose !== undefined && glucose >= 200) flags.glucose = 'High'
  if (glucose !== undefined && glucose < 70) flags.glucose = 'Low'
  return flags
}
