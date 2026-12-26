import type { Hex } from 'viem'
import type { Status } from './chain.ts'
import { db, type Anchor, type Held, type Rec } from './db.ts'

export type Receipt = { ok: boolean; gasUsed: string; paid: string }

/** What anchoring needs from the blockchain. The real one is network.ts. */
export type Network = {
  isReachable: () => Promise<boolean>
  /** The block time a head was anchored, or 0. */
  anchoredAt: (head: string) => Promise<bigint>
  sign: (head: string, count: number) => Promise<{ signed: Hex; txHash: Hex }>
  send: (signed: Hex) => Promise<void>
  findReceipt: (txHash: Hex) => Promise<Receipt | undefined>
  waitForReceipt: (txHash: Hex) => Promise<Receipt>
}

type SentAnchor = Extract<Anchor, { status: 'sent' }>

export async function syncStatus() {
  const [last, anchors, held] = await Promise.all([db.records.orderBy('seq').last(), db.anchors.toArray(), db.held.toArray()])
  const anchoredSeq = Math.max(-1, ...anchors.filter((a) => a.status === 'anchored').map((a) => a.seq))
  return { anchors, anchoredSeq, held, pending: Math.max(0, (last?.seq ?? -1) - anchoredSeq) }
}

async function settle(net: Network, { seq, head, txHash }: SentAnchor, receipt: Receipt) {
  if (receipt.ok) {
    const { gasUsed, paid } = receipt
    await db.anchors.put({ seq, head, txHash, gasUsed, paid, status: 'anchored', ts: Date.now() })
  } else {
    // The contract refuses a head it already has. Anything else is tried again with a new transaction.
    await db.anchors.delete(seq)
    if ((await net.anchoredAt(head)) === 0n) throw new Error('The contract refused the anchor')
    await db.anchors.put({ seq, head, status: 'anchored', ts: Date.now() })
  }
}

async function sendAndSettle(net: Network, anchor: SentAnchor) {
  // A failed send may still have arrived, so only the receipt decides.
  const sendError: unknown = await net.send(anchor.signed).then(
    () => undefined,
    (error) => error,
  )
  let receipt: Receipt
  try {
    receipt = await net.waitForReceipt(anchor.txHash)
  } catch (error) {
    // Its place in the queue went to another transaction, so this one can never be mined.
    if (/nonce too low/i.test(String(sendError))) await db.anchors.delete(anchor.seq)
    throw sendError ?? error
  }
  await settle(net, anchor, receipt)
}

/** Finishes an earlier send if there is one; otherwise anchors the newest head. Never two transactions for one head. */
export async function anchorHead(net: Network) {
  const { anchors, pending } = await syncStatus()
  const earlier = anchors.find((a) => a.status === 'sent')
  if (earlier) {
    const receipt = await net.findReceipt(earlier.txHash)
    return receipt ? settle(net, earlier, receipt) : sendAndSettle(net, earlier)
  }
  const last = await db.records.orderBy('seq').last()
  if (!last || pending === 0) return
  const { seq, hash: head } = last
  if ((await net.anchoredAt(head)) !== 0n) return db.anchors.put({ seq, head, status: 'anchored', ts: Date.now() })
  const anchor: SentAnchor = { seq, head, ...(await net.sign(head, seq + 1)), status: 'sent', ts: Date.now() }
  // Saved before sending: if the app closes now, the next start finds this transaction instead of sending a second.
  await db.anchors.add(anchor)
  await sendAndSettle(net, anchor)
}

const QUIET_MS = 3000
const DEVICE_MS = 30_000
const MAX_PER_SESSION = 10

/** So a stranger nearby can't spend this phone's test ETH. */
export const newRelayLimits = () => ({ count: 0, last: new Map<string, number>(), witnesses: { count: 0, last: 0 } })
export type RelayLimits = ReturnType<typeof newRelayLimits>

/** What the volunteer saved is always anchored. Witness records alone are limited: a stranger nearby makes those for free. */
async function mayAnchorOwn({ anchors, anchoredSeq }: { anchors: Anchor[]; anchoredSeq: number }, { witnesses }: RelayLimits, now = Date.now()) {
  if (anchors.some((a) => a.status === 'sent')) return true
  if ((await db.records.where('seq').above(anchoredSeq).filter((rec) => rec.kind !== 'witness').count()) > 0) return true
  if (witnesses.count >= MAX_PER_SESSION || now - witnesses.last < DEVICE_MS) return false
  witnesses.count++
  witnesses.last = now
  return true
}

/** Anchors the heads held for other phones. Returns how long to wait before trying again, if anything still has to wait. */
export async function anchorHeld(net: Network, limits: RelayLimits, now = Date.now()) {
  const waiting = (await db.held.toArray()).filter((h) => !h.anchored)
  const quiet = Math.max(0, ...waiting.map((h) => h.at)) + QUIET_MS - now
  if (waiting.length > 0 && quiet > 0) return quiet
  let next: number | undefined
  for (const { deviceId, message } of waiting) {
    const { head, seq } = message
    // A newer message may have replaced this one in the meantime.
    const update = (change: Partial<Held>) =>
      db.transaction('rw', db.held, async () => {
        const held = await db.held.get(deviceId)
        if (held?.message.head === head) await db.held.put({ ...held, ...change })
      })
    if ((await net.anchoredAt(head)) === 0n) {
      if (limits.count >= MAX_PER_SESSION) continue
      const wait = (limits.last.get(deviceId) ?? -DEVICE_MS) + DEVICE_MS - now
      if (wait > 0) {
        next = Math.min(next ?? wait, wait)
        continue
      }
      const { signed, txHash } = await net.sign(head, seq + 1)
      limits.count++
      limits.last.set(deviceId, now)
      await update({ txHash })
      await net.send(signed)
      const receipt = await net.waitForReceipt(txHash)
      if (!receipt.ok && (await net.anchoredAt(head)) === 0n) throw new Error('The contract refused the anchor')
    }
    await update({ anchored: true })
  }
  return next
}

const CHECK_MS = 2000
const RETRY_MS = [5000, 15_000, 60_000]

export type SyncState = { busy: boolean; error?: { offline: boolean; cause?: unknown } }

/** Runs while the app is unlocked: checks for internet every 2 s while records are pending, one anchor at a time. */
export function startSync(net: Network, onChange: (state: SyncState) => void, limits = newRelayLimits()) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let again = false
  let asked = false // the user tapped "Anchor now" and is owed an answer
  let stopped = false
  let failures = 0

  async function run() {
    if (stopped) return
    if (running) {
      again = true // a record saved during this run must not be missed
      return
    }
    running = true
    again = false
    clearTimeout(timer)
    let next: number | undefined
    try {
      const status = await syncStatus()
      const { pending, held } = status
      if (pending > 0 || held.some((h) => !h.anchored)) {
        next = CHECK_MS
        if (await net.isReachable()) {
          if (pending > 0 && (asked || (await mayAnchorOwn(status, limits)))) {
            onChange({ busy: true })
            await anchorHead(net)
          }
          const wait = await anchorHeld(net, limits)
          if (pending === 0) next = wait
          onChange({ busy: false })
        } else if (asked) onChange({ busy: false, error: { offline: true } })
        asked = false
      }
    } catch (cause) {
      next = RETRY_MS[failures++]
      onChange({ busy: false, error: { offline: false, cause } })
    }
    running = false
    if (again) next ??= 0
    if (next !== undefined && !stopped) timer = setTimeout(() => void run(), next)
  }

  void run()
  return {
    trigger(askedByUser = false) {
      failures = 0
      asked ||= askedByUser
      void run()
    },
    stop() {
      stopped = true
      clearTimeout(timer)
    },
  }
}

/** Adds the anchors to a chain check. `missing` is an anchored record that is no longer on this phone. */
export function checkAnchors(recs: Rec[], statuses: Status[], anchors: Anchor[], notOnChain = new Set<string>()) {
  const hashes = new Map(recs.map((rec) => [rec.seq, rec.hash]))
  const wrong = anchors.filter((a) => hashes.get(a.seq) !== a.head || notOnChain.has(a.head)).map((a) => a.seq)
  if (wrong.length === 0) return { statuses }
  const first = Math.min(...wrong)
  if (!hashes.has(first)) return { statuses, missing: first }
  return {
    statuses: statuses.map((status, i): Status => {
      if (status !== 'intact' || recs[i].seq < first) return status
      return recs[i].seq === first ? 'anchor' : 'unverified'
    }),
  }
}

/** The anchored heads the contract doesn't know, or undefined when it couldn't be asked. */
export async function headsNotOnChain(net: Network, anchors: Anchor[]) {
  const unknown = async (heads: string[]) => {
    const times = await Promise.all(heads.map(net.anchoredAt))
    return heads.filter((_, i) => times[i] === 0n)
  }
  if (!(await net.isReachable())) return undefined
  try {
    let heads = await unknown(anchors.filter((a) => a.status === 'anchored').map((a) => a.head))
    if (heads.length > 0) {
      // A node can lag a moment behind the one that confirmed the anchor.
      await new Promise((resolve) => setTimeout(resolve, 2000))
      heads = await unknown(heads)
    }
    return new Set(heads)
  } catch {
    return undefined
  }
}
