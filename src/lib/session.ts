import { decrypt, deriveKey, encrypt, newSalt } from './crypto.ts'
import { db } from './db.ts'

const VERIFIER = 'health-cheq'

export const isSetUp = async () => (await db.setup.get('setup')) !== undefined

export async function setUp(passphrase: string) {
  const salt = newSalt()
  const key = await deriveKey(passphrase, salt)
  const verifier = await encrypt(key, VERIFIER)
  const persisted = (await navigator.storage?.persist?.().catch(() => false)) ?? false
  // add, not put: a second setup must never replace the salt of existing records.
  await db.setup.add({ id: 'setup', salt, verifier, deviceId: crypto.randomUUID(), persisted })
  return key
}

/** Returns null when the passphrase is wrong. */
export async function unlock(passphrase: string) {
  const setup = await db.setup.get('setup')
  if (!setup) throw new Error('No setup found on this device')
  const key = await deriveKey(passphrase, setup.salt)
  try {
    await decrypt(key, setup.verifier)
    return key
  } catch {
    return null
  }
}

export async function forgetAllData() {
  // Salt first: without it the records stay unreadable even if deleting the rest fails.
  await db.setup.clear()
  await db.delete()
}
