import { afterEach, expect, test, vi } from 'vitest'
import { network } from './network.ts'

afterEach(() => vi.unstubAllGlobals())

test('an internet check that never gets an answer gives up in under 3 s', async () => {
  const fetch = vi.fn(() => new Promise(() => {}))
  vi.stubGlobal('fetch', fetch)
  const start = performance.now()
  expect(await network.isReachable()).toBe(false)
  expect(performance.now() - start).toBeLessThan(3000)
  expect(fetch).toHaveBeenCalledTimes(1)
})
