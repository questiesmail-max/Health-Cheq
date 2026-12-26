import type { Consent, Encounter, FhirResource, Observation, Patient, Provenance } from 'fhir/r4'
import { expect, test } from 'vitest'
import { deriveKey, encrypt, newSalt } from './crypto.ts'
import type { Rec } from './db.ts'
import { toFhirBundle } from './fhir.ts'
import { readRecords } from './patients.ts'

const key = await deriveKey('correct horse', newSalt())
const DEVICE = '0b2f4c1e-7a35-4f1c-9a53-2f7f0a1d9c11'
const ANA = '5d0c7a52-1f0e-4a5e-8a55-6f6c1f0b7e01'
const BEN = '8e1b2c33-4d55-4e66-9f77-0a1b2c3d4e5f'
const AT = Date.UTC(2026, 11, 26, 8)

const row = (seq: number, kind: Rec['kind'], box = { iv: '', ct: 'public' }): Rec => ({
  seq, kind, ts: AT + seq * 60_000, deviceId: DEVICE, prevHash: '', hash: `hash-${seq}`, sig: '', ...box,
})
const rec = async (seq: number, kind: Rec['kind'], payload: unknown) => row(seq, kind, await encrypt(key, payload))
const patient = (id: string, birthYear = 1950) => ({ id, fullName: 'Test Person', birthYear, sex: 'Female', village: 'Mae Rim', consent: true })
const visit = (extra: object = {}, patientId = ANA) => ({ patientId, bpSys: 152, bpDia: 92, pulse: 80, ...extra })

const chain = {
  deviceId: DEVICE, publicKey: 'c3BraQ==', head: 'f'.repeat(64), count: 3, anchorTx: 'not anchored yet', anchoredCount: 0,
  chainId: 84532, contract: '0xc83AC3272482E2BCf2Ad15B819578C499F9Fb005',
}

async function bundleOf(recs: Rec[], warning?: string) {
  const { patients, unreadable } = await readRecords(key, recs)
  const bundle = toFhirBundle({ patients, hashes: new Map(recs.map((r) => [r.seq, r.hash])), chain, exportedAt: AT, warning })
  const all = bundle.entry!.map((e) => e.resource!)
  const of = <T extends FhirResource>(type: T['resourceType']) => all.filter((r): r is T => r.resourceType === type)
  const part = (name: string) => of<Observation>('Observation').find((o) => o.id!.endsWith(`-${name}`))
  return { bundle, all, of, part, unreadable }
}

const codes = (o?: Observation) => o?.code.coding?.map((c) => c.code)

test('one patient and one visit become the agreed resources, codes and units', async () => {
  const { bundle, all, of, part } = await bundleOf([row(0, 'genesis'), await rec(1, 'patient', patient(ANA)), await rec(2, 'visit', visit({ tempC: 36.8, spo2: 97 }))])
  expect(bundle.type).toBe('collection')
  // The HL7 validator needs a fullUrl on every entry to resolve "Patient/<id>" inside the file.
  for (const { fullUrl, resource } of bundle.entry!) expect(fullUrl).toBe(`https://health-cheq.invalid/fhir/${resource!.resourceType}/${resource!.id}`)
  expect(all.map((r) => r.resourceType)).toEqual(['Patient', 'Consent', 'Encounter', 'Observation', 'Observation', 'Observation', 'Observation', 'Provenance'])

  expect(of<Patient>('Patient')[0]).toMatchObject({ id: ANA, name: [{ text: 'Test Person' }], gender: 'female', birthDate: '1950', address: [{ text: 'Mae Rim' }] })
  expect(of<Consent>('Consent')[0]).toMatchObject({
    status: 'active', scope: { coding: [{ code: 'patient-privacy' }] }, category: [{ coding: [{ system: 'http://loinc.org', code: '59284-0' }] }],
    patient: { reference: `Patient/${ANA}` }, dateTime: new Date(AT + 60_000).toISOString(),
  })
  // FHIR rule ppc-1: a Consent without a policy is invalid.
  expect(of<Consent>('Consent')[0].policyRule).toBeDefined()

  const seen = new Date(AT + 120_000).toISOString()
  expect(of<Encounter>('Encounter')[0]).toMatchObject({
    id: `v-${DEVICE}-2`, status: 'finished', class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'HH' },
    subject: { reference: `Patient/${ANA}` }, period: { start: seen },
  })
  for (const o of of<Observation>('Observation')) {
    expect(o).toMatchObject({
      status: 'final', subject: { reference: `Patient/${ANA}` }, encounter: { reference: `Encounter/v-${DEVICE}-2` }, effectiveDateTime: seen,
      category: [{ coding: [{ code: 'vital-signs' }] }],
    })
  }
  const ucum = (value: number, code: string) => ({ value, code, system: 'http://unitsofmeasure.org' })
  expect(codes(part('bp'))).toEqual(['85354-9'])
  expect(part('bp')!.component).toMatchObject([
    { code: { coding: [{ code: '8480-6' }] }, valueQuantity: ucum(152, 'mm[Hg]') },
    { code: { coding: [{ code: '8462-4' }] }, valueQuantity: ucum(92, 'mm[Hg]') },
  ])
  expect(codes(part('heart-rate'))).toEqual(['8867-4'])
  expect(part('heart-rate')!.valueQuantity).toMatchObject(ucum(80, '/min'))
  expect(codes(part('temp'))).toEqual(['8310-5'])
  expect(part('temp')!.valueQuantity).toMatchObject(ucum(36.8, 'Cel'))
  // The R4 vital signs page requires 2708-6 and allows 59408-5 beside it.
  expect(codes(part('spo2'))).toEqual(['2708-6', '59408-5'])
  expect(part('spo2')!.valueQuantity).toMatchObject(ucum(97, '%'))
})

test('optional values are left out when empty and present when filled', async () => {
  const p = await rec(1, 'patient', patient(ANA))
  const empty = await bundleOf([p, await rec(2, 'visit', visit())])
  expect(empty.of<Observation>('Observation').map((o) => o.id!.split('-2-')[1])).toEqual(['bp', 'heart-rate'])
  const full = await bundleOf([p, await rec(2, 'visit', visit({ glucose: 118, note: 'Mild headache.' }))])
  expect(codes(full.part('glucose'))).toEqual(['2339-0'])
  expect(full.part('glucose')).toMatchObject({ category: [{ coding: [{ code: 'laboratory' }] }], valueQuantity: { value: 118, code: 'mg/dL' } })
  expect(codes(full.part('note'))).toEqual(['34109-9'])
  expect(full.part('note')!.valueString).toBe('Mild headache.')
})

test('a correction replaces the value, marks only what changed, and keeps the reason', async () => {
  const recs = [
    await rec(1, 'patient', patient(ANA)), await rec(2, 'visit', visit({ glucose: 118 })),
    await rec(3, 'correction', { ...visit({ glucose: 181 }), refSeq: 2, reason: 'Typo' }),
    await rec(4, 'correction', { ...visit({ bpSys: 150, glucose: 181 }), refSeq: 2, reason: 'Re-measured' }),
  ]
  const { of, part } = await bundleOf(recs)
  expect(of('Encounter')).toHaveLength(1)
  expect(part('glucose')).toMatchObject({ status: 'corrected', valueQuantity: { value: 181 }, note: [{ text: 'Typo' }] })
  expect(part('bp')).toMatchObject({ status: 'corrected', note: [{ text: 'Re-measured' }] })
  expect(part('heart-rate')).toMatchObject({ status: 'final' })
  expect(part('heart-rate')!.note).toBeUndefined()
  // The values come from the newest correction, so the link back points there.
  expect(part('bp')!.identifier![0].value).toBe('hash-4')
  expect(part('bp')!.meta!.source).toBe(`urn:health-cheq:${DEVICE}#4`)
})

test('a visit corrected to another patient moves there, all of it marked corrected', async () => {
  const recs = [
    await rec(1, 'patient', patient(ANA)), await rec(2, 'patient', patient(BEN)), await rec(3, 'visit', visit()),
    await rec(4, 'correction', { ...visit({}, BEN), refSeq: 3, reason: 'Wrong patient' }),
  ]
  const { of } = await bundleOf(recs)
  expect(of<Encounter>('Encounter').map((e) => e.subject!.reference)).toEqual([`Patient/${BEN}`])
  expect(of<Observation>('Observation').every((o) => o.status === 'corrected' && o.subject!.reference === `Patient/${BEN}`)).toBe(true)
})

test('genesis and witness records produce nothing', async () => {
  const { all } = await bundleOf([row(0, 'genesis'), await rec(1, 'patient', patient(ANA)), row(2, 'witness')])
  expect(all.map((r) => r.resourceType)).toEqual(['Patient', 'Consent', 'Provenance'])
})

test('every id is valid and unique, every reference resolves, and every record links back to the chain', async () => {
  const { all, of } = await bundleOf([
    await rec(1, 'patient', patient(ANA)), await rec(2, 'patient', patient(BEN)),
    await rec(1234567, 'visit', visit({ tempC: 36.8, spo2: 97, glucose: 118, note: 'x' })), await rec(1234568, 'visit', visit({}, BEN)),
  ])
  const ids = all.map((r) => `${r.resourceType}/${r.id}`)
  expect(new Set(ids).size).toBe(ids.length)
  for (const r of all) expect(r.id).toMatch(/^[A-Za-z0-9\-.]{1,64}$/)
  const references = [...JSON.stringify(all).matchAll(/"reference":"([^"]+)"/g)].map((m) => m[1])
  expect(references.filter((r) => !ids.includes(r))).toEqual([])

  const others = all.filter((r) => r.resourceType !== 'Provenance') as Observation[]
  for (const r of others) {
    expect(r.meta!.source).toMatch(new RegExp(`^urn:health-cheq:${DEVICE}#\\d+$`))
    expect(r.identifier).toEqual([{ system: 'urn:health-cheq:record-hash', value: expect.stringMatching(/^hash-\d+$/) }])
  }
  const [provenance] = of<Provenance>('Provenance')
  expect(provenance.target.map((t) => t.reference)).toEqual(ids.slice(0, -1))
  expect(provenance).toMatchObject({ recorded: new Date(AT).toISOString(), agent: [{ who: { display: DEVICE } }] })
  expect(Object.fromEntries(provenance.extension!.map((e) => [e.url, e.valueString]))).toEqual({
    'urn:health-cheq:chain-head': chain.head, 'urn:health-cheq:chain-count': '3', 'urn:health-cheq:device-public-key': chain.publicKey,
    'urn:health-cheq:anchor-tx': 'not anchored yet', 'urn:health-cheq:anchored-count': '0', 'urn:health-cheq:chain-id': '84532', 'urn:health-cheq:contract-address': chain.contract,
  })
})

test('a record that cannot be read is left out and counted; the rest still export', async () => {
  const recs = [await rec(1, 'patient', patient(ANA)), await rec(2, 'visit', visit()), await rec(3, 'visit', visit())]
  recs[1].ct = 'AAAA' + recs[1].ct.slice(4)
  const { of, unreadable } = await bundleOf(recs)
  expect(unreadable).toHaveLength(1)
  expect(of<Encounter>('Encounter').map((e) => e.id)).toEqual([`v-${DEVICE}-3`])
})

test('the file itself warns when a value in it may be out of date', async () => {
  const { of } = await bundleOf([await rec(1, 'patient', patient(ANA))], 'May be old.')
  expect(of<Provenance>('Provenance')[0].extension).toContainEqual({ url: 'urn:health-cheq:warning', valueString: 'May be old.' })
})

test('visits of an unreadable patient are left out, so no reference points nowhere', async () => {
  const recs = [await rec(1, 'patient', patient(ANA)), await rec(2, 'visit', visit()), await rec(3, 'patient', patient(BEN))]
  recs[0].ct = 'AAAA' + recs[0].ct.slice(4)
  const { all } = await bundleOf(recs)
  expect(all.map((r) => r.resourceType)).toEqual(['Patient', 'Consent', 'Provenance'])
})

test('a stored time that was changed to nonsense does not stop the export', async () => {
  const recs = [await rec(1, 'patient', patient(ANA)), { ...(await rec(2, 'visit', visit())), ts: 9e15 }]
  expect((await bundleOf(recs)).of<Encounter>('Encounter')).toHaveLength(1)
})
