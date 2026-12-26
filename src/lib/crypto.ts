export type Box = { iv: string; ct: string }

const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const fromB64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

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
