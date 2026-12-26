import { fromB64, toB64 } from './crypto.ts'
import { db, type Rec } from './db.ts'

// Demo only: changes a stored record the way an attacker would, without going through append().

export function flipByte(ct: string) {
  const bytes = fromB64(ct)
  bytes[0] ^= 1
  return toB64(bytes)
}

/** The 3rd-newest encrypted record, or the oldest one when there are fewer. */
export function tamperTarget(recs: Rec[]): Rec | undefined {
  const encrypted = recs.filter((rec) => rec.kind !== 'genesis' && rec.kind !== 'witness')
  return encrypted.at(-3) ?? encrypted[0]
}

export const isTampered = async () => (await db.tampered.count()) > 0

export const tamper = () =>
  db.transaction('rw', db.records, db.tampered, async () => {
    const target = tamperTarget(await db.records.toArray())
    if (!target || (await db.tampered.count()) > 0) return
    await db.tampered.add(target)
    await db.records.put({ ...target, ct: flipByte(target.ct) })
  })

export const undoTamper = () =>
  db.transaction('rw', db.records, db.tampered, async () => {
    await db.records.bulkPut(await db.tampered.toArray())
    await db.tampered.clear()
  })
