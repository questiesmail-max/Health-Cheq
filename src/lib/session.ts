import { newGenesis } from './chain.ts'
import { decrypt, deriveKey, encrypt, newDeviceKey, newSalt } from './crypto.ts'
import { db } from './db.ts'

const VERIFIER = 'health-cheq'

export const isSetUp = async () => (await db.setup.get('setup')) !== undefined

export const storageIsProtected = async () => (await db.setup.get('setup'))?.persisted

export async function setUp(passphrase: string) {
  const salt = newSalt()
  const key = await deriveKey(passphrase, salt)
  const verifier = await encrypt(key, VERIFIER)
  const persisted = (await navigator.storage?.persist?.().catch(() => false)) ?? false
  const deviceId = crypto.randomUUID()
  const device = await newDeviceKey()
  const genesis = await newGenesis(deviceId, device)
  // Both or neither: a setup without its genesis record could never be verified.
  // add, not put: a second setup must never replace the salt of existing records.
  await db.transaction('rw', db.setup, db.records, async () => {
    await db.setup.add({ id: 'setup', salt, verifier, deviceId, privateKey: device.privateKey, persisted })
    await db.records.add(genesis)
  })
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
  // Salt and device key first: the records stay unreadable even if deleting the rest fails.
  await db.setup.clear()
  await db.delete()
}
