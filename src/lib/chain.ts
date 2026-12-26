import { encrypt } from './crypto.ts'
import { db, type Rec } from './db.ts'

let queue: Promise<unknown> = Promise.resolve()

/** Adds one record at the end. Writes run one at a time, so two saves never get the same seq. */
export function append(key: CryptoKey, kind: Rec['kind'], payload: unknown): Promise<void> {
  const write = queue.then(async () => {
    const setup = await db.setup.get('setup')
    if (!setup) throw new Error('No setup found on this device')
    const last = await db.records.orderBy('seq').last()
    // Encrypt outside any Dexie transaction: Safari closes a transaction that waits for Web Crypto.
    const box = await encrypt(key, payload)
    await db.records.add({
      seq: last ? last.seq + 1 : 0,
      deviceId: setup.deviceId,
      ts: Date.now(),
      kind,
      ...box,
      prevHash: '',
      hash: '',
      sig: '',
    })
  })
  queue = write.catch(() => {})
  return write
}
