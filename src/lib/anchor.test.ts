import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { anchorHead, anchorHeld, checkAnchors, headsNotOnChain, newRelayLimits, startSync, syncStatus, type Network, type Receipt } from './anchor.ts'
import { newGenesis, seal, verifyChain } from './chain.ts'
import { newDeviceKey } from './crypto.ts'
import type { Anchor, Held, Rec } from './db.ts'

// An in-memory stand-in for Dexie. Like the real table, a repeated seq throws.
const store = vi.hoisted(() => ({ records: [] as Rec[], anchors: new Map<number, Anchor>(), held: new Map<string, Held>() }))
vi.mock('./db.ts', () => ({
  db: {
    transaction: (_mode: string, _table: unknown, work: () => Promise<void>) => work(),
    records: {
      orderBy: () => ({ last: async () => store.records.at(-1) }),
      where: () => ({
        above: (seq: number) => ({
          filter: (keep: (rec: Rec) => boolean) => ({ count: async () => store.records.filter((rec) => rec.seq > seq && keep(rec)).length }),
        }),
      }),
    },
    anchors: {
      toArray: async () => [...store.anchors.values()],
      add: async (a: Anchor) => {
        if (store.anchors.has(a.seq)) throw new Error('ConstraintError')
        store.anchors.set(a.seq, a)
      },
      put: async (a: Anchor) => void store.anchors.set(a.seq, a),
      delete: async (seq: number) => void store.anchors.delete(seq),
    },
    held: {
      get: async (id: string) => store.held.get(id),
      toArray: async () => [...store.held.values()],
      put: async (h: Held) => void store.held.set(h.deviceId, h),
    },
  },
}))

const device = await newDeviceKey()

async function chainOf(count: number, note = 'original') {
  const recs = [await newGenesis('device-1', device)]
  while (recs.length < count) {
    const prev = recs.at(-1)!
    const draft = { seq: prev.seq + 1, deviceId: 'device-1', ts: 1, kind: 'visit' as const, iv: 'iv', ct: note, prevHash: prev.hash }
    recs.push(await seal(draft, device.privateKey))
  }
  return recs
}

/** A tiny blockchain: a transaction is mined once, however often it is sent. */
function fakeNetwork(overrides: Partial<Network> = {}) {
  const mined = new Map<string, Receipt>()
  const heads = new Set<string>()
  const sent: string[] = []
  let nonce = 0
  const mine = (signed: string) => {
    sent.push(signed)
    if (mined.has(`hash:${signed}`)) return
    mined.set(`hash:${signed}`, { ok: true, gasUsed: '46513', paid: '0.0000001' })
    heads.add(signed.split('|')[0])
  }
  const net: Network = {
    isReachable: async () => true,
    anchoredAt: async (head) => (heads.has(head) ? 1n : 0n),
    sign: async (head, count) => {
      const signed = `${head}|${count}|${nonce++}` as `0x${string}`
      return { signed, txHash: `hash:${signed}` as `0x${string}` }
    },
    send: async (signed) => mine(signed),
    findReceipt: async (txHash) => mined.get(txHash),
    waitForReceipt: async (txHash) => {
      const receipt = mined.get(txHash)
      if (!receipt) throw new Error('Timed out waiting for the receipt')
      return receipt
    },
    ...overrides,
  }
  return { net, mined, heads, sent, mine }
}

beforeEach(async () => {
  store.records = await chainOf(4)
  store.anchors.clear()
  store.held.clear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const head = () => store.records.at(-1)!.hash

test('anchors the newest head once and clears the pending count', async () => {
  const { net, mined } = fakeNetwork()
  expect((await syncStatus()).pending).toBe(4)
  await anchorHead(net)
  expect(store.anchors.get(3)).toMatchObject({ head: head(), status: 'anchored', gasUsed: '46513' })
  expect(store.anchors.get(3)?.txHash).toBeTruthy()
  expect(await syncStatus()).toMatchObject({ pending: 0, anchoredSeq: 3 })
  await anchorHead(net)
  expect(mined.size).toBe(1)
})

test('the txHash is saved before anything is sent', async () => {
  let savedFirst = false
  const chain = fakeNetwork()
  chain.net.send = async (signed) => {
    savedFirst = store.anchors.get(3)?.txHash === `hash:${signed}`
    chain.mine(signed)
  }
  await anchorHead(chain.net)
  expect(savedFirst).toBe(true)
})

test('app closed after sending, before the receipt: the hash is kept and only one transaction exists', async () => {
  const chain = fakeNetwork()
  const closed = { ...chain.net, waitForReceipt: () => new Promise<Receipt>(() => {}) }
  void anchorHead(closed)
  await vi.waitFor(() => expect(chain.mined.size).toBe(1))
  expect(store.anchors.get(3)?.status).toBe('sent')

  await anchorHead(chain.net) // reopened
  expect(store.anchors.get(3)).toMatchObject({ status: 'anchored', txHash: [...chain.mined.keys()][0] })
  expect(chain.mined.size).toBe(1)
  expect(chain.sent).toHaveLength(1)
})

test('app closed before the transaction left: the same one is sent, not a second', async () => {
  const chain = fakeNetwork()
  const offline = { ...chain.net, send: async () => Promise.reject(new Error('Failed to fetch')) }
  await expect(anchorHead(offline)).rejects.toThrow('Failed to fetch')
  const { txHash } = store.anchors.get(3)!
  await anchorHead(chain.net)
  expect([...chain.mined.keys()]).toEqual([txHash])
})

test('the reply to the send is lost, but it was mined: still anchored', async () => {
  const chain = fakeNetwork()
  const lossy = {
    ...chain.net,
    send: async (signed: string) => {
      chain.mine(signed)
      throw new Error('Failed to fetch')
    },
  }
  await anchorHead(lossy)
  expect(store.anchors.get(3)?.status).toBe('anchored')
  expect(chain.mined.size).toBe(1)
})

test('a head that is already on-chain is marked anchored without a transaction', async () => {
  const chain = fakeNetwork()
  chain.heads.add(head())
  await anchorHead(chain.net)
  expect(store.anchors.get(3)?.status).toBe('anchored')
  expect(chain.sent).toHaveLength(0)
})

test('a transaction that can never be mined is dropped, so the next try signs a new one', async () => {
  const chain = fakeNetwork()
  const stale = { ...chain.net, send: async () => Promise.reject(new Error('nonce too low')) }
  await expect(anchorHead(stale)).rejects.toThrow('nonce too low')
  expect(store.anchors.size).toBe(0)
  await anchorHead(chain.net)
  expect(store.anchors.get(3)?.status).toBe('anchored')
})

test('a refused transaction leaves the records pending', async () => {
  const chain = fakeNetwork()
  const reverting = { ...chain.net, send: async () => {}, waitForReceipt: async () => ({ ok: false, gasUsed: '1', paid: '0' }) }
  await expect(anchorHead(reverting)).rejects.toThrow()
  expect((await syncStatus()).pending).toBe(4)
})

test('sync: silent while offline, then anchors within one 2 s check of the network returning', async () => {
  vi.useFakeTimers()
  let online = false
  const chain = fakeNetwork({ isReachable: async () => online })
  const seen: unknown[] = []
  const sync = startSync(chain.net, (state) => seen.push(state.error))
  await vi.advanceTimersByTimeAsync(60_000)
  expect(chain.sent).toHaveLength(0)
  expect(seen.every((e) => e === undefined)).toBe(true)
  online = true
  await vi.advanceTimersByTimeAsync(2000)
  expect(store.anchors.get(3)?.status).toBe('anchored')
  sync.stop()
})

test('sync: a failed anchor is retried after 5, 15 and 60 s, then waits for a trigger', async () => {
  vi.useFakeTimers()
  const sign = vi.fn(async () => Promise.reject(new Error('RPC down')))
  const sync = startSync(fakeNetwork({ sign }).net, () => {})
  const triesAfter = async (ms: number) => (await vi.advanceTimersByTimeAsync(ms), sign.mock.calls.length)
  expect(await triesAfter(0)).toBe(1)
  expect(await triesAfter(5000)).toBe(2)
  expect(await triesAfter(15_000)).toBe(3)
  expect(await triesAfter(60_000)).toBe(4)
  expect(await triesAfter(600_000)).toBe(4)
  sync.trigger()
  expect(await triesAfter(0)).toBe(5)
  sync.stop()
  expect(await triesAfter(600_000)).toBe(5)
})

test('sync: many triggers at once still send one transaction', async () => {
  const chain = fakeNetwork()
  const sync = startSync(chain.net, () => {})
  for (let i = 0; i < 10; i++) sync.trigger(true)
  await vi.waitFor(() => expect(store.anchors.get(3)?.status).toBe('anchored'))
  expect(chain.mined.size).toBe(1)
  sync.stop()
})

test('sync: a tap while a check is already running still gets the offline answer', async () => {
  vi.useFakeTimers()
  const isReachable = () => new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 2500))
  const seen: unknown[] = []
  const sync = startSync(fakeNetwork({ isReachable }).net, (state) => seen.push(state.error))
  await vi.advanceTimersByTimeAsync(1000)
  sync.trigger(true)
  await vi.advanceTimersByTimeAsync(1500)
  expect(seen).toEqual([{ offline: true }])
  await vi.advanceTimersByTimeAsync(20_000)
  expect(seen).toHaveLength(1)
  sync.stop()
})

const anchorsOf = (recs: Rec[], ...seqs: number[]): Anchor[] =>
  seqs.map((seq) => ({ seq, head: recs[seq].hash, status: 'anchored', ts: 1 }))

test('verify: an untouched chain matches its anchors', async () => {
  const recs = await chainOf(6)
  expect(checkAnchors(recs, await verifyChain(recs), anchorsOf(recs, 2, 5))).toEqual({ statuses: Array(6).fill('intact') })
})

test('verify: a chain rewritten with valid hashes and signatures fails at its anchor', async () => {
  const anchors = anchorsOf(await chainOf(6), 3, 5)
  const rewritten = await chainOf(6, 'rewritten')
  const statuses = await verifyChain(rewritten)
  expect(statuses).toEqual(Array(6).fill('intact')) // the chain alone can't tell
  expect(checkAnchors(rewritten, statuses, anchors).statuses).toEqual([
    'intact', 'intact', 'intact', 'anchor', 'unverified', 'unverified',
  ])
})

test('verify: a chain with its newest records deleted fails', async () => {
  const recs = await chainOf(6)
  const cut = recs.slice(0, 4)
  expect(checkAnchors(cut, await verifyChain(cut), anchorsOf(recs, 2, 5))).toMatchObject({ missing: 5 })
})

test('verify: an anchor the contract does not know fails, and an earlier chain break stays first', async () => {
  const recs = await chainOf(6)
  const unknown = new Set([recs[4].hash])
  expect(checkAnchors(recs, await verifyChain(recs), anchorsOf(recs, 4), unknown).statuses[4]).toBe('anchor')
  recs[1].ct = 'changed'
  expect(checkAnchors(recs, await verifyChain(recs), anchorsOf(recs, 4), unknown).statuses.slice(1)).toEqual([
    'content', 'unverified', 'unverified', 'unverified', 'unverified',
  ])
})

test('verify: a node that lags behind gets a second look before anything turns red', async () => {
  vi.useFakeTimers()
  const recs = await chainOf(2)
  let reads = 0
  const lagging = fakeNetwork({ anchoredAt: async () => (reads++ ? 1n : 0n) }).net
  const result = headsNotOnChain(lagging, anchorsOf(recs, 1))
  await vi.advanceTimersByTimeAsync(5000)
  expect(await result).toEqual(new Set())
  expect(await headsNotOnChain(fakeNetwork({ isReachable: async () => false }).net, anchorsOf(recs, 1))).toBeUndefined()
})

function hold(deviceId: string, at: number, head = `head-${deviceId}`) {
  const message = { v: 1 as const, deviceId, pubKey: 'key', seq: 4, head, sig: 'sig', hops: 7 }
  store.held.set(deviceId, { deviceId, message, at })
}

test('relay: waits 3 s after the last message, then anchors the held head with its own count', async () => {
  const { net, sent } = fakeNetwork()
  const limits = newRelayLimits()
  hold('a', 10_000)
  expect(await anchorHeld(net, limits, 11_000)).toBe(2000)
  expect(sent).toEqual([])
  expect(await anchorHeld(net, limits, 13_000)).toBeUndefined()
  expect(sent).toEqual(['head-a|5|0'])
  expect(store.held.get('a')).toMatchObject({ anchored: true, txHash: 'hash:head-a|5|0' })
  await anchorHeld(net, limits, 99_000)
  expect(sent).toHaveLength(1)
})

test('relay: a head that is already on-chain costs nothing', async () => {
  const { net, sent, heads } = fakeNetwork()
  heads.add('head-a')
  hold('a', 0)
  await anchorHeld(net, newRelayLimits(), 10_000)
  expect(sent).toEqual([])
  expect(store.held.get('a')!.anchored).toBe(true)
})

test('relay: one device waits 30 s between anchors, and its message is kept', async () => {
  const { net, sent } = fakeNetwork()
  const limits = newRelayLimits()
  hold('a', 0)
  await anchorHeld(net, limits, 10_000)
  hold('a', 12_000, 'head-a2')
  expect(await anchorHeld(net, limits, 20_000)).toBe(20_000)
  expect(sent).toHaveLength(1)
  expect(await anchorHeld(net, limits, 40_000)).toBeUndefined()
  expect(sent).toHaveLength(2)
})

test('relay: strangers can use at most 10 anchors per app session', async () => {
  const { net, sent } = fakeNetwork()
  for (let i = 0; i < 12; i++) hold(`d${i}`, 0)
  await anchorHeld(net, newRelayLimits(), 10_000)
  expect(sent).toHaveLength(10)
  expect([...store.held.values()].filter((h) => !h.anchored)).toHaveLength(2)
})

test('sync: a stranger sending new fingerprints cannot spend our test ETH, but our own records and a tap always anchor', async () => {
  vi.useFakeTimers()
  const chain = fakeNetwork()
  const add = async (kind: 'witness' | 'visit') => {
    const prev = store.records.at(-1)!
    const draft = { seq: prev.seq + 1, deviceId: 'device-1', ts: 1, kind, iv: '', ct: 'x', prevHash: prev.hash }
    store.records.push(await seal(draft, device.privateKey))
  }
  const sync = startSync(chain.net, () => {})
  await vi.waitFor(() => expect(chain.sent).toHaveLength(1))

  for (let i = 0; i < 5; i++) {
    await add('witness')
    sync.trigger()
    await vi.advanceTimersByTimeAsync(2000)
  }
  expect(chain.sent).toHaveLength(2)

  await add('visit')
  sync.trigger()
  await vi.waitFor(() => expect(chain.sent).toHaveLength(3))

  for (let i = 0; i < 20; i++) {
    await add('witness')
    sync.trigger()
    await vi.advanceTimersByTimeAsync(30_000)
  }
  expect(chain.sent).toHaveLength(3 + 9)

  sync.trigger(true)
  await vi.waitFor(() => expect(chain.sent).toHaveLength(13))
  sync.stop()
})

test('relay: a newer message that arrives during the anchor is not marked as anchored', async () => {
  const chain = fakeNetwork()
  const net = { ...chain.net, send: async (signed: string) => {
    chain.mine(signed)
    hold('a', 11_000, 'head-newer')
  } }
  hold('a', 0)
  await anchorHeld(net, newRelayLimits(), 10_000)
  expect(store.held.get('a')).toMatchObject({ message: { head: 'head-newer' } })
  expect(store.held.get('a')!.anchored).toBeUndefined()
})

test('sync: our own records first, then the ones held for others', async () => {
  vi.useFakeTimers()
  const { net, sent } = fakeNetwork()
  hold('a', 0)
  const sync = startSync(net, () => {})
  await vi.waitFor(() => expect(sent).toHaveLength(2))
  expect(sent[0].startsWith(store.records.at(-1)!.hash)).toBe(true)
  expect(sent[1].startsWith('head-a')).toBe(true)
  sync.stop()
})
