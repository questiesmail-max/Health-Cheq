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
