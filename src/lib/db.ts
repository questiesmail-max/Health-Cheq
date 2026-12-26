import { Dexie, type Table } from 'dexie'
import type { Hex } from 'viem'
import type { Box } from './crypto.ts'
import type { MeshMessage } from './mesh.ts'

export type Rec = {
  seq: number
  deviceId: string
  ts: number
  kind: 'genesis' | 'patient' | 'visit' | 'correction' | 'witness'
  refSeq?: number
  iv: string
  ct: string
  prevHash: string
  hash: string
  sig: string
}

export type Setup = {
  id: 'setup'
  salt: Uint8Array<ArrayBuffer>
  verifier: Box
  deviceId: string
  privateKey: CryptoKey // not extractable
  persisted: boolean
}

type AnchorPoint = { seq: number; head: string; ts: number }
export type Anchor =
  | (AnchorPoint & { status: 'sent'; txHash: Hex; signed: Hex })
  // No txHash when the head turned out to be on-chain already.
  | (AnchorPoint & { status: 'anchored'; txHash?: Hex; gasUsed?: string; paid?: string })

/** The newest message from another phone, kept until someone has internet to anchor it. */
export type Held = { deviceId: string; message: MeshMessage; at: number; txHash?: Hex; anchored?: true }

export const db = new Dexie('health-cheq') as Dexie & {
  records: Table<Rec, number>
  setup: Table<Setup, string>
  anchors: Table<Anchor, number>
  held: Table<Held, string>
  tampered: Table<Rec, number> // the original row while the demo tamper is active
}

db.version(4).stores({ records: 'seq', setup: 'id', tampered: 'seq', anchors: 'seq', held: 'deviceId' })
