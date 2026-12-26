import { expect, test } from 'vitest'
import { checkVitals, vitalFlags } from './vitals.ts'

const ok = { bpSys: '120', bpDia: '80', pulse: '70' }

test('the three required vitals are enough', () => {
  expect(checkVitals(ok)).toEqual({ errors: {}, values: { bpSys: 120, bpDia: 80, pulse: 70 } })
})

test('missing required vitals are errors, empty optional ones are not', () => {
  const { errors } = checkVitals({ tempC: '', spo2: ' ', glucose: '' })
  expect(Object.keys(errors)).toEqual(['bpSys', 'bpDia', 'pulse'])
})

test.each([
  ['bpSys', 50, 260],
  ['bpDia', 30, 160],
  ['pulse', 20, 250],
  ['tempC', 30, 45],
  ['spo2', 50, 100],
  ['glucose', 20, 600],
] as const)('%s allows %i to %i and blocks values outside', (field, min, max) => {
  // Keeps systolic above diastolic, so only the range is tested.
  const base = { ...ok, bpSys: '260', bpDia: '30' }
  const errorFor = (v: number) => checkVitals({ ...base, ...(field === 'bpSys' && { bpDia: '30' }), [field]: String(v) }).errors[field]
  expect([errorFor(min), errorFor(max)]).toEqual([undefined, undefined])
  expect(errorFor(min - 1)).toBeTruthy()
  expect(errorFor(max + 1)).toBeTruthy()
})

test('text and decimals in whole-number fields are blocked', () => {
  expect(checkVitals({ ...ok, pulse: '7o' }).errors.pulse).toBeTruthy()
  expect(checkVitals({ ...ok, pulse: '70.5' }).errors.pulse).toBeTruthy()
})

test('temperature takes a decimal point or a comma', () => {
  expect(checkVitals({ ...ok, tempC: '37.5' }).values.tempC).toBe(37.5)
  expect(checkVitals({ ...ok, tempC: '37,5' }).values.tempC).toBe(37.5)
})

test('swapped blood pressure is blocked', () => {
  expect(checkVitals({ ...ok, bpSys: '80', bpDia: '120' }).errors.bpDia).toBeTruthy()
})

test('labels start exactly at their limits', () => {
  const v = { bpSys: 139, bpDia: 89, pulse: 50, tempC: 37.4, spo2: 95, glucose: 70 }
  expect(vitalFlags(v)).toEqual({})
  expect(vitalFlags({ ...v, pulse: 120, glucose: 199 })).toEqual({})
  expect(vitalFlags({ bpSys: 140, bpDia: 80, pulse: 49, tempC: 37.5, spo2: 94, glucose: 200 })).toEqual({
    bp: 'High', pulse: 'Check', tempC: 'Fever', spo2: 'Low', glucose: 'High',
  })
  expect(vitalFlags({ ...v, bpDia: 90, pulse: 121, glucose: 69 })).toEqual({ bp: 'High', pulse: 'Check', glucose: 'Low' })
})
