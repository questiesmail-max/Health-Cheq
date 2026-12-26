export type Box = { iv: string; ct: string }

export const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
export const fromB64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

export const newSalt = () => crypto.getRandomValues(new Uint8Array(16))

export async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>) {
  // NFKC: the same Thai or accented text can be typed as different code points.
  const secret = new TextEncoder().encode(passphrase.normalize('NFKC'))
  const base = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600_000 },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encrypt(key: CryptoKey, payload: unknown): Promise<Box> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = new TextEncoder().encode(JSON.stringify(payload))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain)
  return { iv: toB64(iv), ct: toB64(new Uint8Array(ct)) }
}

/** Throws if the key is wrong or the stored data was changed. */
export async function decrypt<T>(key: CryptoKey, { iv, ct }: Box): Promise<T> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, key, fromB64(ct))
  return JSON.parse(new TextDecoder().decode(plain))
}

const ECDSA = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' }

export type DeviceKey = { privateKey: CryptoKey; publicKey: string }

export async function newDeviceKey(): Promise<DeviceKey> {
  // false: the private key can sign on this phone but can never be copied off it.
  const pair = await crypto.subtle.generateKey(ECDSA, false, ['sign', 'verify'])
  const spki = await crypto.subtle.exportKey('spki', pair.publicKey)
  return { privateKey: pair.privateKey, publicKey: toB64(new Uint8Array(spki)) }
}

// async, so text that is not base64 rejects like any other bad key
export const importPublicKey = async (spki: string) =>
  crypto.subtle.importKey('spki', fromB64(spki), ECDSA, true, ['verify'])

export async function sign(privateKey: CryptoKey, text: string) {
  return toB64(new Uint8Array(await crypto.subtle.sign(ECDSA, privateKey, new TextEncoder().encode(text))))
}

export async function verify(publicKey: CryptoKey, text: string, sig: string) {
  try {
    return await crypto.subtle.verify(ECDSA, publicKey, fromB64(sig), new TextEncoder().encode(text))
  } catch {
    return false // not valid base64
  }
}

export async function sha256(text: string) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')
}
