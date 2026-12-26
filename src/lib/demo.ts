import type { Patient, Visit } from './patients.ts'

type DemoRecord = { kind: 'patient'; payload: Patient } | { kind: 'visit'; payload: Visit }

type DemoPatient = Omit<Patient, 'id' | 'consent'> & { visits: Omit<Visit, 'patientId'>[] }

// Made-up people. Mae Ploy comes last, so she is on top of the list and the demo tamper hits one of her visits.
const PEOPLE: DemoPatient[] = [
  {
    fullName: 'Lung Kham',
    birthYear: 1958,
    sex: 'Male',
    village: 'Mae Taeng',
    visits: [
      { bpSys: 134, bpDia: 82, pulse: 76, glucose: 236, note: 'Thirsty and tired this week. Took metformin 500 mg.' },
      { bpSys: 130, bpDia: 80, pulse: 74, glucose: 168, note: 'Feels better. Took metformin 500 mg.' },
    ],
  },
  {
    fullName: 'Pa Nuan',
    birthYear: 1965,
    sex: 'Female',
    village: 'Doi Saket',
    visits: [{ bpSys: 118, bpDia: 76, pulse: 88, tempC: 38.1, spo2: 97, note: 'Fever since last night, sore throat. Gave paracetamol 500 mg.' }],
  },
  {
    fullName: 'Ta Boon',
    birthYear: 1949,
    sex: 'Male',
    village: 'Samoeng',
    visits: [
      { bpSys: 128, bpDia: 78, pulse: 72, spo2: 93, note: 'Cough, short of breath on the stairs. No medication given.' },
      { bpSys: 126, bpDia: 78, pulse: 70, spo2: 96, note: 'Cough is better. No medication given.' },
    ],
  },
  {
    fullName: 'Nong Fah',
    birthYear: 1997,
    sex: 'Female',
    village: 'Chiang Dao',
    visits: [{ bpSys: 112, bpDia: 70, pulse: 80, tempC: 36.7, glucose: 92, note: 'No symptoms. No medication given.' }],
  },
  {
    fullName: 'Mae Ploy',
    birthYear: 1952,
    sex: 'Female',
    village: 'Mae Rim',
    visits: [
      { bpSys: 148, bpDia: 90, pulse: 78, note: 'No symptoms. Took amlodipine 5 mg.' },
      { bpSys: 152, bpDia: 92, pulse: 80, glucose: 118, note: 'Mild headache. Took amlodipine 5 mg.' },
      { bpSys: 156, bpDia: 94, pulse: 82, note: 'Headache in the morning. Forgot her medication yesterday.' },
    ],
  },
]

export const demoRecords = (): DemoRecord[] =>
  PEOPLE.flatMap(({ visits, ...person }) => {
    const id = crypto.randomUUID()
    return [
      { kind: 'patient', payload: { ...person, id, consent: true } },
      ...visits.map((visit): DemoRecord => ({ kind: 'visit', payload: { ...visit, patientId: id } })),
    ]
  })
