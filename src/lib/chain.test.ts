import { beforeEach, expect, test, vi } from 'vitest'
import { append, newGenesis, seal, verifyChain } from './chain.ts'
import { deriveKey, encrypt, newDeviceKey, newSalt } from './crypto.ts'
import type { Rec } from './db.ts'

// An in-memory stand-in for Dexie. Like the real table, a repeated seq throws.
const store = vi.hoisted(() => ({ rows: [] as Rec[], setup: undefined as unknown }))
vi.mock('./db.ts', () => ({
  db: {
    setup: { get: async () => store.setup },
    records: {
      orderBy: () => ({ last: async () => store.rows.at(-1) }),
      add: async (rec: Rec) => {
        if (store.rows.some((r) => r.seq === rec.seq)) throw new Error('ConstraintError')
        store.rows.push(rec)
      },
    },
  },
}))

const key = await deriveKey('correct horse', newSalt())
const device = await newDeviceKey()
const deviceId = 'device-1'

beforeEach(async () => {
  store.setup = { deviceId, privateKey: device.privateKey }
  store.rows = [await newGenesis(deviceId, device)]
})

async function chainOf(count: number) {
  for (let i = 0; i < count; i++) await append(key, 'visit', { n: i })
  return structuredClone(store.rows)
}

const flip = (b64: string) => btoa(String.fromCharCode(atob(b64).charCodeAt(0) ^ 1) + atob(b64).slice(1))
const broken = (count: number, at: number, status: string) =>
  Array.from({ length: count }, (_, i) => (i < at ? 'intact' : i === at ? status : 'unverified'))

test('a clean chain verifies, genesis included', async () => {
  const recs = await chainOf(5)
  expect(recs[0]).toMatchObject({ seq: 0, kind: 'genesis', iv: '', ct: device.publicKey, prevHash: '0'.repeat(64) })
  expect(await verifyChain(recs)).toEqual(Array(6).fill('intact'))
})

test('one flipped byte of the content fails at exactly that record', async () => {
  const clean = await chainOf(5)
  for (let at = 0; at < clean.length; at++) {
    const recs = structuredClone(clean)
    recs[at].ct = flip(recs[at].ct)
    expect(await verifyChain(recs)).toEqual(broken(6, at, 'content'))
  }
})

test.each<[string, (rec: Rec) => void]>([
  ['iv', (r) => (r.iv = flip(r.iv))],
  ['refSeq', (r) => (r.refSeq = 1)],
  ['ts', (r) => (r.ts += 1)],
  ['kind', (r) => (r.kind = 'patient')],
  ['deviceId', (r) => (r.deviceId = 'device-2')],
  ['seq', (r) => (r.seq = 9)],
  ['prevHash', (r) => (r.prevHash = 'f'.repeat(64))],
  ['hash', (r) => (r.hash = 'f'.repeat(64))],
])('a changed %s is caught as changed content', async (_, change) => {
  const recs = await chainOf(5)
  change(recs[3])
  expect(await verifyChain(recs)).toEqual(broken(6, 3, 'content'))
})

test('a forged signature fails, even when the hash was recomputed', async () => {
  const recs = await chainOf(5)
  const other = await newDeviceKey()
  recs[3] = await seal({ ...recs[3], ct: flip(recs[3].ct) }, other.privateKey)
  expect(await verifyChain(recs)).toEqual(broken(6, 3, 'signature'))
})

test('a signature that is not even base64 is reported, not thrown', async () => {
  const recs = await chainOf(2)
  recs[1].sig = 'not base64 !'
  expect(await verifyChain(recs)).toEqual(broken(3, 1, 'signature'))
})

test('reordered and removed records fail', async () => {
  const recs = await chainOf(5)
  expect(await verifyChain([recs[0], recs[1], recs[3], recs[2], recs[4], recs[5]])).toEqual(broken(6, 2, 'order'))
  expect(await verifyChain(recs.toSpliced(3, 1))).toEqual(broken(5, 3, 'order'))
  expect((await verifyChain(recs.slice(1)))[0]).not.toBe('intact')
})

test('20 appends started at once give 20 records with no gap or repeat', async () => {
  await Promise.all(Array.from({ length: 20 }, (_, i) => append(key, 'visit', { n: i })))
  expect(store.rows.map((r) => r.seq)).toEqual(Array.from({ length: 21 }, (_, i) => i))
  expect(await verifyChain(store.rows)).toEqual(Array(21).fill('intact'))
})

test('a failed append does not block the next one', async () => {
  await expect(append(key, 'visit', 1n)).rejects.toThrow() // BigInt can't be turned into JSON
  await append(key, 'visit', { n: 1 })
  expect(store.rows).toHaveLength(2)
})

test('a chain longer than one batch reports the break and its progress', async () => {
  const recs = await chainOf(120)
  recs[77].ct = (await encrypt(key, 'other')).ct
  const progress: number[] = []
  expect(await verifyChain(recs, (done) => progress.push(done))).toEqual(broken(121, 77, 'content'))
  expect(progress.at(-1)).toBe(121)
})

test('the device key cannot be exported', async () => {
  await expect(crypto.subtle.exportKey('pkcs8', device.privateKey)).rejects.toThrow()
})
