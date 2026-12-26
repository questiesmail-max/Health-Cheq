import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { forNewPeer, ownMessage, receive, type MeshMessage } from './lib/mesh.ts'

type MeshPlugin = {
  start(options: { name: string }): Promise<void>
  stop(): Promise<void>
  send(options: { text: string }): Promise<void>
  addListener(event: 'message', listener: (data: { text: string }) => void): Promise<PluginListenerHandle>
  addListener(event: 'peers', listener: (data: { peers: string[] }) => void): Promise<PluginListenerHandle>
  addListener(event: 'problem', listener: (data: { message: string }) => void): Promise<PluginListenerHandle>
}

const plugin = registerPlugin<MeshPlugin>('Mesh')

export type Mesh = { available: boolean; peers: string[]; lastSent?: string; problem?: string }

/** Nearby phones without internet. Runs only in the iPhone app, while it is unlocked and on screen. */
export function useMesh(unlocked: boolean, onReceived: () => void) {
  const available = Capacitor.isNativePlatform()
  const [mesh, setMesh] = useState<Omit<Mesh, 'available'>>({ peers: [] })
  const peers = useRef<string[]>([])
  const received = useRef(onReceived)
  useEffect(() => {
    received.current = onReceived
  })

  const fail = useCallback((error: unknown) => setMesh((now) => ({ ...now, problem: String(error) })), [])

  const send = useCallback(async (messages: (MeshMessage | undefined)[]) => {
    for (const message of messages) {
      if (!message || peers.current.length === 0) continue
      const text = JSON.stringify(message)
      await plugin.send({ text })
      setMesh((now) => ({ ...now, lastSent: text }))
    }
  }, [])

  useEffect(() => {
    if (!available || !unlocked) return
    const onMessage = ({ text }: { text: string }) => {
      receive(text)
        .then(async (forward) => {
          received.current()
          await send([forward])
        })
        .catch(fail)
    }
    const onPeers = ({ peers: next }: { peers: string[] }) => {
      const isNew = next.some((name) => !peers.current.includes(name))
      peers.current = next
      setMesh((now) => ({ ...now, peers: next, problem: undefined }))
      if (isNew) forNewPeer().then(send).catch(fail)
    }
    const handles = [
      plugin.addListener('message', onMessage),
      plugin.addListener('peers', onPeers),
      plugin.addListener('problem', ({ message }) => fail(message)),
    ]
    const start = async () => {
      await Promise.all(handles)
      const own = await ownMessage()
      if (own) await plugin.start({ name: own.deviceId })
    }
    // iOS drops every nearby connection in the background, so start again on return.
    const onVisible = () => {
      if (!document.hidden) start().catch(fail)
    }
    start().catch(fail)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      peers.current = []
      setMesh({ peers: [] })
      for (const handle of handles) void handle.then((h) => h.remove())
      void plugin.stop()
    }
  }, [available, unlocked, send, fail])

  /** Tells the phones nearby about our newest record. */
  const announce = useCallback(() => {
    if (peers.current.length > 0) {
      ownMessage()
        .then((own) => send([own]))
        .catch(fail)
    }
  }, [send, fail])

  return { available, ...mesh, announce }
}
