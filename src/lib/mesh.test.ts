import { beforeEach, expect, test, vi } from 'vitest'
import { newGenesis, seal, verifyChain } from './chain.ts'
import { newDeviceKey, sign, type DeviceKey } from './crypto.ts'
import type { Held, Rec } from './db.ts'
import { checkMessage, forNewPeer, ownMessage, receive, type MeshMessage } from './mesh.ts'

// An in-memory stand-in for Dexie. Like the real table, a repeated seq throws.
const store = vi.hoisted(() => ({ records: [] as Rec[], held: new Map<string, Held>(), setup: undefined as unknown }))
vi.mock('./db.ts', () => ({
  db: {
    setup: { get: async () => store.setup },
    records: {
      toArray: async () => [...store.records],
      orderBy: () => ({ last: async () => store.records.at(-1) }),
      add: async (rec: Rec) => {
        if (store.records.some((r) => r.seq === rec.seq)) throw new Error('ConstraintError')
        store.records.push(rec)
      },
    },
    held: {
      get: async (id: string) => store.held.get(id),
      toArray: async () => [...store.held.values()],
      put: async (h: Held) => void store.held.set(h.deviceId, h),
      delete: async (id: string) => void store.held.delete(id),
    },
  },
}))

const me = await newDeviceKey()
const other = await newDeviceKey()
const head = (n: number) => n.toString(16).padStart(64, '0')

async function from(device: DeviceKey, deviceId: string, seq = 5, hops = 7): Promise<MeshMessage> {
  const sig = await sign(device.privateKey, `mesh|${deviceId}|${seq}|${head(seq)}`)
  return { v: 1, deviceId, pubKey: device.publicKey, seq, head: head(seq), sig, hops }
}
const text = (m: unknown) => JSON.stringify(m)
const witnesses = () => store.records.filter((r) => r.kind === 'witness')

beforeEach(async () => {
  store.setup = { deviceId: 'me', privateKey: me.privateKey }
  const genesis = await newGenesis('me', me)
  const visit = await seal({ seq: 1, deviceId: 'me', ts: 1, kind: 'visit', iv: 'iv', ct: 'ct', prevHash: genesis.hash }, me.privateKey)
  store.records = [genesis, visit]
  store.held.clear()
})

test('our own message is signed, names the newest record, and holds nothing but the fingerprint', async () => {
  const own = (await ownMessage())!
  expect(own).toMatchObject({ v: 1, deviceId: 'me', pubKey: me.publicKey, seq: 1, head: store.records[1].hash, hops: 7 })
  expect(Object.keys(own).sort()).toEqual(['deviceId', 'head', 'hops', 'pubKey', 'seq', 'sig', 'v'])
  expect(await checkMessage(text(own))).toEqual(own)
})

test('a new message becomes one witness record, is held, and is passed on with one hop less', async () => {
  const message = await from(other, 'other')
  expect(await receive(text(message))).toEqual({ ...message, hops: 6 })
  expect(witnesses()).toHaveLength(1)
  expect(witnesses()[0]).toMatchObject({ iv: '', ct: text(message) })
  expect(store.held.get('other')).toMatchObject({ deviceId: 'other', message })
  expect(await verifyChain(store.records)).toEqual(['intact', 'intact', 'intact'])
})

test('a repeat is dropped, also when two copies arrive at once or by a shorter route', async () => {
  const message = await from(other, 'other')
  const results = await Promise.all([receive(text(message)), receive(text(message)), receive(text({ ...message, hops: 2 }))])
  expect(results.filter(Boolean)).toHaveLength(1)
  expect(witnesses()).toHaveLength(1)
})

test('hops 0 is kept but not passed on', async () => {
  expect(await receive(text(await from(other, 'other', 5, 0)))).toBeUndefined()
  expect(witnesses()).toHaveLength(1)
  expect(await forNewPeer()).toHaveLength(1) // only our own
})

test('our own message coming back is ignored', async () => {
  expect(await receive(text(await ownMessage()))).toBeUndefined()
  expect(witnesses()).toHaveLength(0)
})

test('a bad signature, or a changed head or seq, is dropped', async () => {
  const message = await from(other, 'other')
  const forged = await from(me, 'other')
  for (const bad of [{ ...message, head: head(6) }, { ...message, seq: 6 }, { ...forged, pubKey: other.publicKey }, { ...message, sig: 'not base64!' }]) {
    expect(await receive(text(bad))).toBeUndefined()
  }
  expect(witnesses()).toHaveLength(0)
})

test('a different key for a known device is rejected', async () => {
  await receive(text(await from(other, 'other', 5)))
  expect(await receive(text(await from(me, 'other', 6)))).toBeUndefined()
  expect(witnesses()).toHaveLength(1)
})

test('malformed or oversized text is dropped, never thrown', async () => {
  const good = await from(other, 'other')
  const bad = ['', 'null', '[]', '{', text({ ...good, v: 2 }), text({ ...good, seq: -1 }), text({ ...good, seq: 1.5 }), text({ ...good, hops: 99 }),
    text({ ...good, head: 'ff' }), text({ ...good, deviceId: '' }), text({ ...good, name: 'extra field' }), text(good) + ' '.repeat(2048)]
  for (const t of bad) expect(await receive(t)).toBeUndefined()
  expect(witnesses()).toHaveLength(0)
})

test('receiving a witness does not change what we broadcast, so two phones never witness each other forever', async () => {
  const before = await ownMessage()
  await receive(text(await from(other, 'other')))
  const { sig: _a, ...now } = (await ownMessage())!
  const { sig: _b, ...then } = before!
  expect(now).toEqual(then)
})

test('only the newest message per device is held, and an older one never replaces it', async () => {
  await receive(text(await from(other, 'other', 8)))
  await receive(text(await from(other, 'other', 5)))
  expect(store.held.get('other')!.message.seq).toBe(8)
  expect(witnesses()).toHaveLength(2)
})

test('a new peer gets our own message and every held one; at most 20 are held', async () => {
  for (let i = 0; i < 22; i++) await receive(text(await from(await newDeviceKey(), `d${i}`)))
  expect(store.held.size).toBe(20)
  expect(store.held.has('d0')).toBe(false)
  const messages = await forNewPeer()
  expect(messages).toHaveLength(21)
  expect(messages[0].deviceId).toBe('me')
  expect(messages.slice(1).every((m) => m.hops === 6)).toBe(true)
})
