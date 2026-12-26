import { expect, test } from 'vitest'
import { deriveKey, encrypt, decrypt, newSalt } from './crypto.ts'
import type { Rec } from './db.ts'
import { flipByte, tamperTarget } from './tamper.ts'

const chain = (...kinds: Rec['kind'][]) => kinds.map((kind, seq) => ({ seq, kind }) as Rec)

test('picks the 3rd-newest encrypted record', () => {
  expect(tamperTarget(chain('genesis', 'patient', 'visit', 'visit', 'visit'))?.seq).toBe(2)
})

test('skips witness records, even when one is the 3rd-newest', () => {
  expect(tamperTarget(chain('genesis', 'patient', 'visit', 'witness', 'visit', 'visit'))?.seq).toBe(2)
})

test('never picks genesis or a witness, and copes with a short chain', () => {
  expect(tamperTarget(chain('genesis', 'witness', 'patient'))?.seq).toBe(2)
  expect(tamperTarget(chain('genesis', 'witness'))).toBeUndefined()
})

test('the flipped text is still base64, the same length, and no longer decrypts', async () => {
  const key = await deriveKey('correct horse', newSalt())
  const box = await encrypt(key, 'x')
  const ct = flipByte(box.ct)
  expect(atob(ct)).toHaveLength(atob(box.ct).length)
  expect(ct).not.toBe(box.ct)
  await expect(decrypt(key, { ...box, ct })).rejects.toThrow()
  expect(flipByte(ct)).toBe(box.ct)
})
