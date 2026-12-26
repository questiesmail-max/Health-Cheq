import { expect, test } from 'vitest'
import { formatDate } from './format.ts'

test('a stored time that was changed to nonsense never throws', () => {
  for (const ts of [9e15, 'yesterday', '2026-12-26', undefined, null, {}]) expect(() => formatDate(ts as number)).not.toThrow()
  expect(formatDate(9e15)).toBe('Unknown date')
  expect(formatDate(Date.UTC(2026, 11, 26, 5))).toMatch(/26 Dec 2026/)
})
