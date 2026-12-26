import { afterEach, expect, test, vi } from 'vitest'
import { network } from './network.ts'
import { simulateOffline } from './online.ts'

afterEach(() => vi.unstubAllGlobals())

test('an internet check that never gets an answer gives up in under 3 s', async () => {
  const fetch = vi.fn(() => new Promise(() => {}))
  vi.stubGlobal('fetch', fetch)
  const start = performance.now()
  expect(await network.isReachable()).toBe(false)
  expect(performance.now() - start).toBeLessThan(3000)
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('"Simulate offline" stops the app reaching the network until it is switched off', async () => {
  const fetch = vi.fn(async () => Response.json({ jsonrpc: '2.0', id: 1, result: '0x1' }))
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('window', new EventTarget())
  simulateOffline(true)
  expect(await network.isReachable()).toBe(false)
  expect(fetch).not.toHaveBeenCalled()
  simulateOffline(false)
  expect(await network.isReachable()).toBe(true)
})
