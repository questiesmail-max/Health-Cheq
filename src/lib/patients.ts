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

export type VisitView = Visit & { seq: number; ts: number }
export type PatientView = Pick<Patient, 'id' | 'fullName'> & {
  info?: Patient // missing when the patient record can't be read
  ts: number
  visits: VisitView[]
}

export const UNREADABLE = "Can't read: record changed"

/** Decrypts in memory for display. A record that fails is reported, never thrown. */
export async function readRecords(key: CryptoKey, all: Rec[]) {
  const recs = all.filter((rec) => rec.kind === 'patient' || rec.kind === 'visit')
  const patients = new Map<string, PatientView>()
  const visits: VisitView[] = []
  const unreadable: Rec[] = []

  const payloads = await Promise.all(recs.map((rec) => decrypt<unknown>(key, rec).catch(() => undefined)))
  recs.forEach((rec, i) => {
    if (payloads[i] === undefined) unreadable.push(rec)
    else if (rec.kind === 'patient') {
      const info = payloads[i] as Patient
      patients.set(info.id, { id: info.id, fullName: info.fullName, info, ts: rec.ts, visits: [] })
    } else visits.push({ ...(payloads[i] as Visit), seq: rec.seq, ts: rec.ts })
  })

  for (const visit of visits.sort((a, b) => b.seq - a.seq)) {
    const id = visit.patientId
    if (!patients.has(id)) patients.set(id, { id, fullName: UNREADABLE, ts: visit.ts, visits: [] })
    patients.get(id)!.visits.push(visit)
  }

  const lastSeen = (p: PatientView) => p.visits[0]?.ts ?? p.ts
  return { patients: [...patients.values()].sort((a, b) => lastSeen(b) - lastSeen(a)), unreadable }
}

export type Records = Awaited<ReturnType<typeof readRecords>>
