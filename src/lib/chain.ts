import { encrypt, importPublicKey, sha256, sign, verify, type Box, type DeviceKey } from './crypto.ts'
import { db, type Rec } from './db.ts'

type Draft = Omit<Rec, 'hash' | 'sig'>

const NO_PREVIOUS = '0'.repeat(64)

async function hashRecord({ prevHash, seq, ts, deviceId, kind, refSeq, iv, ct }: Draft) {
  return sha256([prevHash, seq, ts, deviceId, kind, refSeq ?? '', iv, await sha256(ct)].join('|'))
}

export async function seal(draft: Draft, privateKey: CryptoKey): Promise<Rec> {
  const hash = await hashRecord(draft)
  return { ...draft, hash, sig: await sign(privateKey, hash) }
}

/** The first record holds the public key in plain text, so anyone can check the signatures after it. */
export const newGenesis = (deviceId: string, { publicKey, privateKey }: DeviceKey) =>
  seal({ seq: 0, deviceId, ts: Date.now(), kind: 'genesis', iv: '', ct: publicKey, prevHash: NO_PREVIOUS }, privateKey)

let queue: Promise<unknown> = Promise.resolve()

export const append = (key: CryptoKey, kind: 'patient' | 'visit' | 'correction', payload: unknown) =>
  add(kind, () => encrypt(key, payload))

/** A fingerprint seen from another phone. It is public, so it stays readable, like genesis. */
export const appendWitness = (message: string) => add('witness', async () => ({ iv: '', ct: message }))

/** The only way to add a record. Writes run one at a time, so two saves never get the same seq. */
function add(kind: Rec['kind'], content: () => Promise<Box>): Promise<void> {
  const write = queue.then(async () => {
    const setup = await db.setup.get('setup')
    const last = await db.records.orderBy('seq').last()
    if (!setup || !last?.hash) throw new Error('No signed first record on this phone')
    // Web Crypto stays outside any Dexie transaction: Safari closes a transaction that waits for it.
    const rec = await seal(
      {
        seq: last.seq + 1,
        deviceId: setup.deviceId,
        ts: Date.now(),
        kind,
        ...(await content()),
        prevHash: last.hash,
      },
      setup.privateKey,
    )
    await db.records.add(rec)
  })
  queue = write.catch(() => {})
  return write
}

export type Status = 'intact' | 'content' | 'signature' | 'order' | 'anchor' | 'unverified'

async function checkRecord(rec: Rec, previous: Rec | undefined, publicKey: CryptoKey | undefined): Promise<Status> {
  if ((await hashRecord(rec)) !== rec.hash) return 'content'
  if (!publicKey || !(await verify(publicKey, rec.hash, rec.sig))) return 'signature'
  const linked = previous
    ? rec.seq === previous.seq + 1 && rec.prevHash === previous.hash
    : rec.seq === 0 && rec.kind === 'genesis' && rec.prevHash === NO_PREVIOUS
  return linked ? 'intact' : 'order'
}

const BATCH = 50

/** One status per record. Everything after the first break is 'unverified'. */
export async function verifyChain(recs: Rec[], onProgress?: (done: number) => void): Promise<Status[]> {
  const publicKey = await importPublicKey(recs[0]?.ct ?? '').catch(() => undefined)
  const statuses: Status[] = []
  let broken = false
  for (let start = 0; start < recs.length; start += BATCH) {
    const batch = recs.slice(start, start + BATCH)
    const checked: Status[] = broken ? [] : await Promise.all(batch.map((rec, i) => checkRecord(rec, recs[start + i - 1], publicKey)))
    for (let i = 0; i < batch.length; i++) {
      statuses.push(broken ? 'unverified' : checked[i])
      broken ||= checked[i] !== 'intact'
    }
    onProgress?.(statuses.length)
  }
  return statuses
}
