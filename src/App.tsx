import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { useCallback, useEffect, useState } from 'react'
import { ErrorNote, StatusStrip } from './components.tsx'
import { append } from './lib/chain.ts'
import { db } from './lib/db.ts'
import { demoRecords } from './lib/demo.ts'
import { readRecords, type Records } from './lib/patients.ts'
import { isSetUp } from './lib/session.ts'
import { AddPatient } from './screens/AddPatient.tsx'
import { AddVisit } from './screens/AddVisit.tsx'
import { Forgot } from './screens/Forgot.tsx'
import { PatientDetail } from './screens/PatientDetail.tsx'
import { Patients } from './screens/Patients.tsx'
import { SetUp } from './screens/SetUp.tsx'
import { Sync } from './screens/Sync.tsx'
import { Unlock } from './screens/Unlock.tsx'
import { Verify } from './screens/Verify.tsx'
import { useAutoLock } from './useAutoLock.ts'
import { useMesh } from './useMesh.ts'
import { useSync } from './useSync.ts'

type Screen = { name: 'patients' | 'addPatient' | 'verify' | 'sync' } | { name: 'patient' | 'addVisit'; id: string }

const TABS = [
  ['patients', 'Patients'],
  ['verify', 'Verify'],
  ['sync', 'Sync'],
] as const

const HOME: Screen = { name: 'patients' }

export default function App() {
  const [ready, setReady] = useState<boolean>()
  const [failure, setFailure] = useState<unknown>()
  const [forgot, setForgot] = useState(false)
  // The key and the decrypted records live only in memory.
  const [key, setKey] = useState<CryptoKey>()
  const [records, setRecords] = useState<Records>()
  const [screen, setScreen] = useState<Screen>(HOME)
  const [toast, setToast] = useState('')

  useEffect(() => {
    isSetUp().then(setReady, setFailure)
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 3000)
    return () => clearTimeout(timer)
  }, [toast])

  const lock = useCallback(() => {
    setKey(undefined)
    setRecords(undefined)
    setScreen(HOME)
  }, [])
  useAutoLock(key !== undefined, lock)
  const sync = useSync(key !== undefined)
  const mesh = useMesh(key !== undefined, sync.trigger)

  async function open(newKey: CryptoKey) {
    setReady(true)
    setRecords(await readRecords(newKey, await db.records.toArray()))
    setKey(newKey)
  }

  const strip = <StatusStrip pending={sync.pending} />

  if (failure !== undefined) {
    return (
      <>
        {strip}
        <main>
          <ErrorNote message="Can't open the records on this phone. Close the app and open it again." cause={failure} />
        </main>
      </>
    )
  }
  if (ready === undefined) return null
  if (!key || !records) {
    const onUnlocked = (k: CryptoKey) => void open(k).catch(setFailure)
    return (
      <>
        {strip}
        {!ready ? (
          <SetUp onUnlocked={onUnlocked} />
        ) : forgot ? (
          <Forgot onBack={() => setForgot(false)} />
        ) : (
          <Unlock onUnlocked={onUnlocked} onForgot={() => setForgot(true)} />
        )}
      </>
    )
  }

  async function reload() {
    if (!key) return
    try {
      setRecords(await readRecords(key, await db.records.toArray()))
    } catch (error) {
      setFailure(error)
    }
  }

  async function save(kind: 'patient' | 'visit', payload: { id: string } | { patientId: string }) {
    if (!key) return
    await append(key, kind, payload)
    // From here the record is saved: reload() reports its own errors, so they never look like a failed save.
    await reload()
    sync.trigger()
    mesh.announce()
    setScreen({ name: 'patient', id: 'id' in payload ? payload.id : payload.patientId })
    setToast('Saved · encrypted · chained')
    // The record is already saved; a phone without haptics is fine.
    Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
  }

  async function loadDemo() {
    if (!key) return
    try {
      for (const { kind, payload } of demoRecords()) await append(key, kind, payload)
    } finally {
      await reload()
      sync.trigger()
      mesh.announce()
    }
  }

  const patient = 'id' in screen ? records.patients.find((p) => p.id === screen.id) : undefined
  const home = () => setScreen(HOME)
  const tab = screen.name === 'verify' || screen.name === 'sync' ? screen.name : 'patients'

  return (
    <>
      {strip}
      {screen.name === 'addPatient' ? (
        <AddPatient patients={records.patients} onBack={home} onSave={(p) => save('patient', p)} />
      ) : screen.name === 'patient' && patient ? (
        <PatientDetail
          patient={patient}
          unreadableVisits={records.unreadable.filter((rec) => rec.kind === 'visit').length}
          anchoredSeq={sync.anchoredSeq}
          onBack={home}
          onAddVisit={() => setScreen({ name: 'addVisit', id: patient.id })}
        />
      ) : screen.name === 'addVisit' && patient ? (
        <AddVisit
          patient={patient}
          onBack={() => setScreen({ name: 'patient', id: patient.id })}
          onSave={(v) => save('visit', v)}
        />
      ) : screen.name === 'verify' ? (
        <Verify onRecordsChanged={reload} />
      ) : screen.name === 'sync' ? (
        <Sync {...sync} mesh={mesh} />
      ) : (
        <Patients
          records={records}
          onOpen={(id) => setScreen({ name: 'patient', id })}
          onAdd={() => setScreen({ name: 'addPatient' })}
          onLoadDemo={loadDemo}
        />
      )}
      {screen.name !== 'addPatient' && screen.name !== 'addVisit' && (
        <nav className="tabs">
          {TABS.map(([name, label]) => (
            <button key={name} type="button" aria-current={tab === name ? 'page' : undefined} onClick={() => setScreen({ name })}>
              {label}
            </button>
          ))}
        </nav>
      )}
      <p role="status" className={toast ? 'toast' : 'toast hidden'}>
        {toast}
      </p>
    </>
  )
}
