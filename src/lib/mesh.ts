import { appendWitness } from './chain.ts'
import { importPublicKey, sign, verify } from './crypto.ts'
import { db } from './db.ts'

/** What phones pass to each other: a signed fingerprint of a chain, never patient data. */
export type MeshMessage = {
  v: 1
  deviceId: string
  pubKey: string
  seq: number
  head: string
  sig: string
  hops: number // not signed, so each phone that passes it on can lower it
}

const MAX_BYTES = 2048
const MAX_HOPS = 7
const MAX_HELD = 20
const KEYS = 'deviceId,head,hops,pubKey,seq,sig,v'

const signedText = ({ deviceId, seq, head }: Pick<MeshMessage, 'deviceId' | 'seq' | 'head'>) => `mesh|${deviceId}|${seq}|${head}`

function parse(text: string): MeshMessage | undefined {
  if (new TextEncoder().encode(text).length > MAX_BYTES) return
  let m: MeshMessage
  try {
    m = JSON.parse(text)
  } catch {
    return
  }
  const wellFormed =
    typeof m === 'object' &&
    m !== null &&
    Object.keys(m).sort().join() === KEYS &&
    m.v === 1 &&
    typeof m.deviceId === 'string' &&
    /^[\w-]{1,64}$/.test(m.deviceId) &&
    typeof m.head === 'string' &&
    /^[0-9a-f]{64}$/.test(m.head) &&
    typeof m.pubKey === 'string' &&
    typeof m.sig === 'string' &&
    Number.isSafeInteger(m.seq) &&
    m.seq >= 0 &&
    Number.isInteger(m.hops) &&
    m.hops >= 0 &&
    m.hops <= MAX_HOPS
  return wellFormed ? m : undefined
}

/** The message, or undefined when it is malformed or its signature is wrong. */
export async function checkMessage(text: string) {
  const message = parse(text)
  if (!message) return
  const key = await importPublicKey(message.pubKey).catch(() => undefined)
  return key && (await verify(key, signedText(message), message.sig)) ? message : undefined
}

/** Our newest record that is not a witness: counting those, two phones would witness each other forever. */
export async function ownMessage(): Promise<MeshMessage | undefined> {
  const [setup, recs] = await Promise.all([db.setup.get('setup'), db.records.toArray()])
  const newest = recs.findLast((rec) => rec.kind !== 'witness')
  if (!setup || !newest) return
  const point = { deviceId: setup.deviceId, seq: newest.seq, head: newest.hash }
  return { v: 1, ...point, pubKey: recs[0].ct, sig: await sign(setup.privateKey, signedText(point)), hops: MAX_HOPS }
}

async function take(text: string) {
  const message = await checkMessage(text)
  if (!message || message.deviceId === (await db.setup.get('setup'))?.deviceId) return
  const known = (await db.records.toArray())
    .filter((rec) => rec.kind === 'witness')
    .flatMap((rec) => parse(rec.ct) ?? [])
    .filter((m) => m.deviceId === message.deviceId)
  // The first key seen for a device is the one we trust.
  if (known.some((m) => m.pubKey !== message.pubKey || (m.seq === message.seq && m.head === message.head))) return

  await appendWitness(JSON.stringify(message))
  const held = await db.held.get(message.deviceId)
  if (!held || held.message.seq < message.seq) {
    await db.held.put({ deviceId: message.deviceId, message, at: Date.now() })
    const others = (await db.held.toArray()).filter((h) => h.deviceId !== message.deviceId).sort((a, b) => a.at - b.at)
    if (others.length >= MAX_HELD) await db.held.delete(others[0].deviceId)
  }
  return passOn(message)
}

const passOn = (message: MeshMessage) => (message.hops > 0 ? { ...message, hops: message.hops - 1 } : undefined)

let queue: Promise<unknown> = Promise.resolve()

/** Saves a valid new message as a witness record. Returns what to pass on, if anything. One at a time, so two copies count once. */
// shortcut: a stranger nearby can still fill the chain with witness records; limit them per device before real use
export function receive(text: string): Promise<MeshMessage | undefined> {
  const result = queue.then(() => take(text))
  queue = result.catch(() => {})
  return result
}

/** Everything a phone that just came near should hear: our own message, then the ones we hold for others. */
export async function forNewPeer() {
  const [own, held] = await Promise.all([ownMessage(), db.held.toArray()])
  return [own, ...held.map((h) => passOn(h.message))].filter((m) => m !== undefined)
}
