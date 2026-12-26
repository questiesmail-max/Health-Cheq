import { expect, test } from 'vitest'
import { deriveKey, encrypt, newSalt } from './crypto.ts'
import type { Rec } from './db.ts'
import { readRecords } from './patients.ts'

const key = await deriveKey('correct horse', newSalt())
const rec = async (seq: number, kind: Rec['kind'], payload: unknown): Promise<Rec> => ({
  seq, kind, ts: seq * 1000, deviceId: 'd', prevHash: '', hash: '', sig: '', ...(await encrypt(key, payload)),
})
const patient = (id: string) => ({ id, fullName: id, birthYear: 1950, sex: 'Female', village: 'Mae Rim', consent: true })
const visit = (patientId: string) => ({ patientId, bpSys: 120, bpDia: 80, pulse: 70 })

test('visits join their patient newest first, and the last visited patient comes first', async () => {
  const recs = await Promise.all([
    rec(0, 'patient', patient('a')), rec(1, 'patient', patient('b')),
    rec(2, 'visit', visit('a')), rec(3, 'visit', visit('a')),
  ])
  const { patients, unreadable } = await readRecords(key, recs)
  expect(patients.map((p) => [p.id, p.visits.map((v) => v.seq)])).toEqual([['a', [3, 2]], ['b', []]])
  expect(unreadable).toEqual([])
})

test('changed records are reported and the others still load', async () => {
  const recs = await Promise.all([rec(0, 'patient', patient('a')), rec(1, 'visit', visit('a')), rec(2, 'visit', visit('a'))])
  recs[1].ct = 'AAAA' + recs[1].ct.slice(4)
  recs[2].ct = 'not base64 !'
  const { patients, unreadable } = await readRecords(key, recs)
  expect(patients.map((p) => p.id)).toEqual(['a'])
  expect(unreadable.map((r) => r.seq)).toEqual([1, 2])
})

test('visits of an unreadable patient are kept, not lost', async () => {
  const recs = await Promise.all([rec(0, 'patient', patient('a')), rec(1, 'visit', visit('a'))])
  recs[0].ct = 'AAAA' + recs[0].ct.slice(4)
  const { patients } = await readRecords(key, recs)
  expect(patients.map((p) => [p.fullName, p.visits.length])).toEqual([["Can't read: record changed", 1]])
})

const correction = (refSeq: number, reason: string, payload: object) => ({ ...payload, refSeq, reason })

test('a correction shows the new value, keeps the old one, and stays in place', async () => {
  const recs = await Promise.all([
    rec(0, 'patient', patient('a')), rec(1, 'visit', visit('a')), rec(2, 'visit', visit('a')),
    rec(3, 'correction', correction(1, 'Typo', { ...visit('a'), bpSys: 150 })),
    rec(4, 'correction', correction(1, 'Re-measured', { ...visit('a'), bpSys: 140 })),
  ])
  const { patients } = await readRecords(key, recs)
  expect(patients[0].visits.map((v) => [v.seq, v.lastSeq, v.ts, v.bpSys])).toEqual([[2, 2, 2000, 120], [1, 4, 1000, 140]])
  const fixed = patients[0].visits[1].correction
  expect([fixed?.reason, fixed?.before?.bpSys]).toEqual(['Re-measured', 150])
  expect([fixed?.before?.correction?.reason, fixed?.before?.correction?.before?.bpSys]).toEqual(['Typo', 120])
})

test('a visit saved under the wrong patient moves, and the first patient keeps the history', async () => {
  const recs = await Promise.all([
    rec(0, 'patient', patient('a')), rec(1, 'patient', patient('b')), rec(2, 'visit', visit('a')),
    rec(3, 'correction', correction(2, 'Wrong patient', visit('b'))),
  ])
  const { patients } = await readRecords(key, recs)
  const [a, b] = ['a', 'b'].map((id) => patients.find((p) => p.id === id)!)
  expect([a.visits.length, a.moved.map((v) => v.seq)]).toEqual([0, [2]])
  expect([b.visits.map((v) => v.seq), b.moved.length]).toEqual([[2], 0])
})

test('a changed correction is reported and the visit still shows; a changed visit still shows its correction', async () => {
  const recs = await Promise.all([
    rec(0, 'patient', patient('a')), rec(1, 'visit', visit('a')), rec(2, 'visit', visit('a')),
    rec(3, 'correction', correction(1, 'Typo', { ...visit('a'), bpSys: 150 })),
    rec(4, 'correction', correction(2, 'Typo', { ...visit('a'), bpSys: 160 })),
  ])
  recs[2].ct = 'AAAA' + recs[2].ct.slice(4)
  recs[3].ct = 'AAAA' + recs[3].ct.slice(4)
  const { patients, unreadable } = await readRecords(key, recs)
  expect(patients[0].visits.map((v) => [v.seq, v.bpSys])).toEqual([[2, 160], [1, 120]])
  expect(unreadable.map((r) => r.seq)).toEqual([2, 3])
})

test('a corrected visit keeps its own date when the original can no longer be read', async () => {
  const recs = await Promise.all([rec(0, 'patient', patient('a')), rec(1, 'visit', visit('a')), rec(9, 'correction', correction(1, 'Typo', visit('a')))])
  recs[1].ct = 'AAAA' + recs[1].ct.slice(4)
  const { patients } = await readRecords(key, recs)
  expect(patients[0].visits[0].ts).toBe(1000)
})
