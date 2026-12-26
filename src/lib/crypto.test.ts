import { expect, test } from 'vitest'
import { decrypt, deriveKey, encrypt, newSalt } from './crypto.ts'

const salt = newSalt()
const key = await deriveKey('correct horse', salt)

test('encrypt then decrypt gives the same payload back, Thai text included', async () => {
  const payload = { fullName: 'แม่พลอย', birthYear: 1952, note: 'ปวดหัว 🤒' }
  expect(await decrypt(key, await encrypt(key, payload))).toEqual(payload)
})

test('the stored text does not contain the payload', async () => {
  const { ct } = await encrypt(key, { fullName: 'Somchai' })
  expect(ct).not.toContain('Somchai')
  expect(atob(ct)).not.toContain('Somchai')
})

test('the same payload encrypts differently each time', async () => {
  const [a, b] = await Promise.all([encrypt(key, 'x'), encrypt(key, 'x')])
  expect(a.iv).not.toBe(b.iv)
  expect(a.ct).not.toBe(b.ct)
})

test('a wrong passphrase fails', async () => {
  const wrong = await deriveKey('wrong horse', salt)
  await expect(decrypt(wrong, await encrypt(key, 'x'))).rejects.toThrow()
})

test('the same passphrase with another salt fails', async () => {
  const other = await deriveKey('correct horse', newSalt())
  await expect(decrypt(other, await encrypt(key, 'x'))).rejects.toThrow()
})

test('one changed byte fails', async () => {
  const box = await encrypt(key, 'x')
  const bytes = atob(box.ct)
  const ct = btoa(String.fromCharCode(bytes.charCodeAt(0) ^ 1) + bytes.slice(1))
  await expect(decrypt(key, { ...box, ct })).rejects.toThrow()
})

test('the key cannot be exported', async () => {
  await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow()
})
