import { decrypt } from './crypto.ts'
import type { Rec } from './db.ts'
import type { Vitals } from './vitals.ts'

export type Patient = {
  id: string
  fullName: string
  birthYear: number
  sex: 'Male' | 'Female' | 'Other'
  village: string
  consent: true
}
export type Visit = Vitals & { patientId: string; note?: string }

/** A whole new visit that replaces the one at refSeq. The original record is never touched. */
export type Correction = Visit & { refSeq: number; reason: string }

export type VisitView = Visit & {
  seq: number
  ts: number
  lastSeq: number // the newest record behind these values: the visit, or its last correction
  correction?: { reason: string; ts: number; before?: VisitView } // no `before` when the original can't be read
}
export type PatientView = Pick<Patient, 'id' | 'fullName'> & {
  info?: Patient // missing when the patient record can't be read
  seq?: number // the patient record; missing with info
  ts: number
  visits: VisitView[]
  moved: VisitView[] // saved here by mistake, then corrected to another patient
}

export const UNREADABLE = "Can't read: record changed"

/** Decrypts in memory for display. A record that fails is reported, never thrown. */
export async function readRecords(key: CryptoKey, all: Rec[]) {
  const recs = all.filter((rec) => rec.kind === 'patient' || rec.kind === 'visit' || rec.kind === 'correction')
  const patients = new Map<string, PatientView>()
  const visits = new Map<number, VisitView>()
  const unreadable: Rec[] = []

  const payloads = await Promise.all(recs.map((rec) => decrypt<unknown>(key, rec).catch(() => undefined)))
  recs.forEach((rec, i) => {
    if (payloads[i] === undefined) unreadable.push(rec)
    else if (rec.kind === 'patient') {
      const info = payloads[i] as Patient
      patients.set(info.id, { id: info.id, fullName: info.fullName, info, seq: rec.seq, ts: rec.ts, visits: [], moved: [] })
    } else if (rec.kind === 'correction') {
      const { refSeq, reason, ...visit } = payloads[i] as Correction
      const before = visits.get(refSeq)
      const visitTime = all.find((r) => r.seq === refSeq)?.ts ?? rec.ts // still there when the visit itself can't be read
      visits.set(refSeq, { ...visit, seq: refSeq, ts: visitTime, lastSeq: rec.seq, correction: { reason, ts: rec.ts, before } })
    } else visits.set(rec.seq, { ...(payloads[i] as Visit), seq: rec.seq, ts: rec.ts, lastSeq: rec.seq })
  })

  const patientOf = ({ patientId: id, ts }: VisitView) => {
    if (!patients.has(id)) patients.set(id, { id, fullName: UNREADABLE, ts, visits: [], moved: [] })
    return patients.get(id)!
  }

  for (const visit of [...visits.values()].sort((a, b) => b.seq - a.seq)) {
    patientOf(visit).visits.push(visit)
    const seen = new Set([visit.patientId])
    for (let old = visit.correction?.before; old; old = old.correction?.before) {
      if (!seen.has(old.patientId)) patientOf(old).moved.push(old)
      seen.add(old.patientId)
    }
  }

  const lastSeen = (p: PatientView) => p.visits[0]?.ts ?? p.ts
  return { patients: [...patients.values()].sort((a, b) => lastSeen(b) - lastSeen(a)), unreadable }
}

export type Records = Awaited<ReturnType<typeof readRecords>>
