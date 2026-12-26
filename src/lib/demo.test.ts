import { expect, test } from 'vitest'
import { demoRecords } from './demo.ts'
import type { Patient, Visit } from './patients.ts'
import { checkVitals, vitalFlags, type VitalInputs } from './vitals.ts'

const records = demoRecords()
const patients = records.filter((r) => r.kind === 'patient').map((r) => r.payload as Patient)
const visits = records.filter((r) => r.kind === 'visit').map((r) => r.payload as Visit)

test('five patients who consented, each with 1 to 3 visits', () => {
  expect(patients).toHaveLength(5)
  expect(new Set(patients.map((p) => p.id)).size).toBe(5)
  for (const p of patients) {
    expect(p.consent).toBe(true)
    const count = visits.filter((v) => v.patientId === p.id).length
    expect(count).toBeGreaterThanOrEqual(1)
    expect(count).toBeLessThanOrEqual(3)
  }
  expect(visits.every((v) => patients.some((p) => p.id === v.patientId))).toBe(true)
})

test('every visit would be accepted by the Add visit form, and one glucose is High', () => {
  for (const { patientId: _, note, ...vitals } of visits) {
    const typed = Object.fromEntries(Object.entries(vitals).map(([k, v]) => [k, String(v)])) as VitalInputs
    expect(checkVitals(typed).errors).toEqual({})
    expect(note).toBeTruthy()
  }
  expect(visits.filter((v) => vitalFlags(v).glucose === 'High')).toHaveLength(1)
})

test('Mae Ploy is 74 with high blood pressure, and her visits are the newest records', () => {
  const ploy = patients.find((p) => p.fullName === 'Mae Ploy')!
  expect(2026 - ploy.birthYear).toBe(74)
  // The stage visit comes after these, so the demo tamper (3rd-newest record) always lands on one of hers.
  const newest = records.slice(-2).map((r) => r.payload as Visit)
  expect(newest.every((v) => v.patientId === ploy.id && vitalFlags(v).bp === 'High')).toBe(true)
})
