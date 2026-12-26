import { useCallback, useEffect, useRef, useState } from 'react'
import { newRelayLimits, startSync, syncStatus, type SyncState } from './lib/anchor.ts'
import { network } from './lib/network.ts'

type Status = Awaited<ReturnType<typeof syncStatus>>

export type Sync = Status & SyncState & { trigger: (askedByUser?: boolean) => void }

const relayLimits = newRelayLimits() // for as long as the app is open, across locks

export function useSync(unlocked: boolean): Sync {
  const [status, setStatus] = useState<Status>({ anchors: [], anchoredSeq: -1, held: [], pending: 0 })
  const [state, setState] = useState<SyncState>({ busy: false })
  const running = useRef<ReturnType<typeof startSync>>(undefined)

  const refresh = useCallback(
    () => syncStatus().then(setStatus, (cause: unknown) => setState({ busy: false, error: { offline: false, cause } })),
    [],
  )

  useEffect(() => {
    void refresh() // while locked too: the strip shows the pending count on every screen
    if (!unlocked) return
    const sync = startSync(network, (next) => {
      setState(next)
      void refresh()
    }, relayLimits)
    running.current = sync
    const onReturn = () => {
      if (!document.hidden) sync.trigger()
    }
    window.addEventListener('online', onReturn)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      sync.stop()
      window.removeEventListener('online', onReturn)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [unlocked, refresh])

  const trigger = useCallback(
    (askedByUser?: boolean) => {
      void refresh()
      running.current?.trigger(askedByUser)
    },
    [refresh],
  )

  return { ...status, ...state, trigger }
}
