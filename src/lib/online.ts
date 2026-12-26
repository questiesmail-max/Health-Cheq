// Only for the web backup demo: the iPhone uses real airplane mode.
let simulated = false

export const isSimulatedOffline = () => simulated

export function simulateOffline(on: boolean) {
  simulated = on
  window.dispatchEvent(new Event(on ? 'offline' : 'online'))
}
