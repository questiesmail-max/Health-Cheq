import { useEffect } from 'react'

const IDLE_MS = 15 * 60_000

export function useAutoLock(active: boolean, lock: () => void) {
  useEffect(() => {
    if (!active) return
    let last = Date.now()
    // Compare clock times: iOS pauses timers while the app is in the background.
    const lockIfIdle = () => {
      if (Date.now() - last >= IDLE_MS) lock()
    }
    const onUse = () => {
      lockIfIdle()
      last = Date.now()
    }
    const timer = setInterval(lockIfIdle, 10_000)
    document.addEventListener('visibilitychange', lockIfIdle)
    window.addEventListener('pointerdown', onUse, true)
    window.addEventListener('keydown', onUse, true)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', lockIfIdle)
      window.removeEventListener('pointerdown', onUse, true)
      window.removeEventListener('keydown', onUse, true)
    }
  }, [active, lock])
}
