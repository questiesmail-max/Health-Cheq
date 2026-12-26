import { Dexie, type Table } from 'dexie'
import type { Box } from './crypto.ts'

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
  persisted: boolean
}

export const db = new Dexie('health-cheq') as Dexie & {
  records: Table<Rec, number>
  setup: Table<Setup, string>
}

db.version(1).stores({ records: 'seq', setup: 'id' })
