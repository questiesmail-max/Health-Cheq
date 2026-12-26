import type { Bundle, CodeableConcept, FhirResource, Observation, Patient } from 'fhir/r4'
import type { PatientView, VisitView } from './patients.ts'

/** What the Provenance says about the hash chain. It links the file to the chain; it does not sign the file. */
export type ChainInfo = { deviceId: string; publicKey: string; head: string; count: number; anchorTx: string; anchoredCount: number; chainId: number; contract: string }

type Input = { patients: PatientView[]; hashes: Map<number, string>; chain: ChainInfo; exportedAt: number; warning?: string }

// References inside a Bundle resolve against each entry's address. There is no server, so it uses a domain that can never exist.
const BASE = 'https://health-cheq.invalid/fhir'
const HL7 = 'http://terminology.hl7.org/CodeSystem'
const GENDER = { Male: 'male', Female: 'female', Other: 'other' } as const

const concept = (system: string, ...codes: [code: string, display: string][]): CodeableConcept => ({
  coding: codes.map(([code, display]) => ({ system, code, display })),
})
const loinc = (...codes: [string, string][]) => concept('http://loinc.org', ...codes)
const quantity = (value: number | undefined, unit: string, code = unit) => ({ value, unit, system: 'http://unitsofmeasure.org', code })

// A changed record can hold any time; leave it out rather than stop the whole export.
const iso = (ts: number) => (Number.isNaN(new Date(Number(ts)).getTime()) ? undefined : new Date(Number(ts)).toISOString())

type Part = {
  name: string
  category?: 'vital-signs' | 'laboratory'
  code: CodeableConcept
  read: (visit: VisitView) => string | number | undefined // the value as one piece, to see if a correction changed it
  value: (visit: VisitView) => Partial<Observation>
}

const PARTS: Part[] = [
  {
    name: 'bp',
    category: 'vital-signs',
    code: loinc(['85354-9', 'Blood pressure panel with all children optional']),
    read: (v) => `${v.bpSys}/${v.bpDia}`,
    value: (v) => ({
      component: [
        { code: loinc(['8480-6', 'Systolic blood pressure']), valueQuantity: quantity(v.bpSys, 'mmHg', 'mm[Hg]') },
        { code: loinc(['8462-4', 'Diastolic blood pressure']), valueQuantity: quantity(v.bpDia, 'mmHg', 'mm[Hg]') },
      ],
    }),
  },
  {
    name: 'heart-rate',
    category: 'vital-signs',
    code: loinc(['8867-4', 'Heart rate']),
    read: (v) => v.pulse,
    value: (v) => ({ valueQuantity: quantity(v.pulse, 'bpm', '/min') }),
  },
  {
    name: 'temp',
    category: 'vital-signs',
    code: loinc(['8310-5', 'Body temperature']),
    read: (v) => v.tempC,
    value: (v) => ({ valueQuantity: quantity(v.tempC, '°C', 'Cel') }),
  },
  {
    name: 'spo2',
    category: 'vital-signs',
    // R4 requires 2708-6 for every oxygen saturation; 59408-5 says it came from a finger sensor.
    code: loinc(['2708-6', 'Oxygen saturation in Arterial blood'], ['59408-5', 'Oxygen saturation in Arterial blood by Pulse oximetry']),
    read: (v) => v.spo2,
    value: (v) => ({ valueQuantity: quantity(v.spo2, '%') }),
  },
  {
    name: 'glucose',
    category: 'laboratory',
    code: loinc(['2339-0', 'Glucose [Mass/volume] in Blood']),
    read: (v) => v.glucose,
    value: (v) => ({ valueQuantity: quantity(v.glucose, 'mg/dL') }),
  },
  { name: 'note', code: loinc(['34109-9', 'Note']), read: (v) => v.note || undefined, value: (v) => ({ valueString: v.note }) },
]

/** Why this value differs from what was first saved: the reason of the newest correction that changed it. */
function correctionReason(visit: VisitView, read: Part['read']): string | undefined {
  if (!visit.correction) return undefined
  const { before, reason } = visit.correction
  if (!before || before.patientId !== visit.patientId || read(before) !== read(visit)) return reason
  return correctionReason(before, read)
}

/** A FHIR R4 (4.0.1) Bundle of already-decrypted records. Pure: no crypto, no network, no database. */
export function toFhirBundle({ patients, hashes, chain, exportedAt, warning }: Input): Bundle {
  const link = (seq: number) => ({
    meta: { source: `urn:health-cheq:${chain.deviceId}#${seq}` },
    identifier: [{ system: 'urn:health-cheq:record-hash', value: hashes.get(seq) }],
  })

  const patientResources = ({ id, info, seq, ts }: PatientView): FhirResource[] => {
    if (!info || seq === undefined) return []
    const patient: Patient = {
      resourceType: 'Patient',
      id,
      ...link(seq),
      name: [{ text: info.fullName }],
      gender: GENDER[info.sex],
      birthDate: String(info.birthYear),
      address: [{ text: info.village }],
    }
    return [
      patient,
      {
        resourceType: 'Consent',
        id: `consent-${id}`,
        ...link(seq),
        status: 'active',
        scope: concept(`${HL7}/consentscope`, ['patient-privacy', 'Privacy Consent']),
        category: [loinc(['59284-0', 'Consent Document'])],
        patient: { reference: `Patient/${id}` },
        dateTime: iso(ts),
        policyRule: { text: 'The patient agreed that the volunteer keeps their health record in Health Cheq.' }, // R4 rule ppc-1 asks for one
      },
    ]
  }

  const visitResources = (visit: VisitView): FhirResource[] => {
    const id = `v-${chain.deviceId}-${visit.seq}`
    const about = { ...link(visit.lastSeq), subject: { reference: `Patient/${visit.patientId}` } }
    const observations = PARTS.filter(({ read }) => read(visit) !== undefined).map(({ name, category, code, read, value }): Observation => {
      const reason = correctionReason(visit, read)
      return {
        resourceType: 'Observation',
        id: `${id}-${name}`,
        ...about,
        status: reason ? 'corrected' : 'final',
        category: category && [concept(`${HL7}/observation-category`, [category, category === 'laboratory' ? 'Laboratory' : 'Vital Signs'])],
        code,
        encounter: { reference: `Encounter/${id}` },
        effectiveDateTime: iso(visit.ts),
        ...value(visit),
        note: reason ? [{ text: reason }] : undefined,
      }
    })
    return [
      {
        resourceType: 'Encounter',
        id,
        ...about,
        status: 'finished',
        class: { system: `${HL7}/v3-ActCode`, code: 'HH', display: 'home health' },
        period: { start: iso(visit.ts) },
      },
      ...observations,
    ]
  }

  const resources = patients.filter((p) => p.info).flatMap((p) => [...patientResources(p), ...p.visits.flatMap(visitResources)])
  const facts = {
    'chain-head': chain.head,
    'chain-count': chain.count,
    'device-public-key': chain.publicKey,
    'anchor-tx': chain.anchorTx,
    'anchored-count': chain.anchoredCount, // that transaction covers this many records, often fewer than chain-count
    'chain-id': chain.chainId,
    'contract-address': chain.contract,
    ...(warning && { warning }),
  }
  const provenance: FhirResource = {
    resourceType: 'Provenance',
    id: 'provenance',
    extension: Object.entries(facts).map(([name, value]) => ({ url: `urn:health-cheq:${name}`, valueString: String(value) })),
    target: resources.map((r) => ({ reference: `${r.resourceType}/${r.id}` })),
    recorded: new Date(exportedAt).toISOString(),
    agent: [{ who: { display: chain.deviceId } }],
  }
  const entry = [...resources, provenance].map((resource) => ({ fullUrl: `${BASE}/${resource.resourceType}/${resource.id}`, resource }))
  return { resourceType: 'Bundle', type: 'collection', entry }
}
