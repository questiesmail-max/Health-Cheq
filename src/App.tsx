import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ErrorNote, Icon, StatusStrip } from './components.tsx'
import { append } from './lib/chain.ts'
import { db } from './lib/db.ts'
import { demoRecords } from './lib/demo.ts'
import { deleteExports, exportForClinic } from './lib/exportFhir.ts'
import { readRecords, type Records, type VisitView } from './lib/patients.ts'
import { isSetUp } from './lib/session.ts'
import { About } from './screens/About.tsx'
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

type Screen = { name: 'patients' | 'add' | 'verify' | 'sync' | 'about' } | { name: 'patient'; id: string } | { name: 'addVisit'; id: string; correcting?: VisitView }

const TABS = [
  ['patients', 'Patients'],
  ['add', 'Add'],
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
  const loadingDemo = useRef(false) // here, not in Patients: leaving that screen must not allow a second load

  useEffect(() => {
    isSetUp().then(setReady, setFailure)
    void deleteExports()
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
    // Moves VoiceOver to the new screen's title; without this it stays on a button that is gone.
    const title = document.querySelector('h1')
    if (!title) return
    title.tabIndex = -1
    title.focus({ preventScroll: true })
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
    void deleteExports()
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

  async function save(kind: 'patient' | 'visit' | 'correction', payload: { id: string } | { patientId: string }) {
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
    if (!key || loadingDemo.current) return
    loadingDemo.current = true
    try {
      for (const { kind, payload } of demoRecords()) await append(key, kind, payload)
    } finally {
      loadingDemo.current = false
      await reload()
      sync.trigger()
      mesh.announce()
    }
  }

  const patient = 'id' in screen ? records.patients.find((p) => p.id === screen.id) : undefined
  const home = () => setScreen(HOME)
  const tab = screen.name === 'patient' ? 'patients' : screen.name === 'about' ? 'sync' : screen.name

  return (
    <>
      {strip}
      {screen.name === 'add' ? (
        <AddPatient patients={records.patients} onSave={(p) => save('patient', p)} />
      ) : screen.name === 'patient' && patient ? (
        <PatientDetail
          patient={patient}
          unreadableVisits={records.unreadable.filter((rec) => rec.kind !== 'patient').length}
          anchoredSeq={sync.anchoredSeq}
          justSaved={toast !== ''}
          onBack={home}
          onAddVisit={() => setScreen({ name: 'addVisit', id: patient.id })}
          onCorrect={(visit) => setScreen({ name: 'addVisit', id: patient.id, correcting: visit })}
          onExport={() => exportForClinic(key, patient.id)}
        />
      ) : screen.name === 'addVisit' && patient ? (
        <AddVisit
          patient={patient}
          correcting={screen.correcting}
          others={records.patients.filter((p) => p.info && p.id !== patient.id)}
          onBack={() => setScreen({ name: 'patient', id: patient.id })}
          onSave={(v) => save('refSeq' in v ? 'correction' : 'visit', v)}
        />
      ) : screen.name === 'verify' ? (
        <Verify onRecordsChanged={reload} />
      ) : screen.name === 'sync' ? (
        <Sync {...sync} mesh={mesh} onExport={records.patients.length > 0 ? () => exportForClinic(key) : undefined} onAbout={() => setScreen({ name: 'about' })} />
      ) : screen.name === 'about' ? (
        <About onBack={() => setScreen({ name: 'sync' })} />
      ) : (
        <Patients
          records={records}
          onOpen={(id) => setScreen({ name: 'patient', id })}
          onLoadDemo={loadDemo}
        />
      )}
      {screen.name !== 'addVisit' && (
        <nav className="tabs" aria-label="Main">
          {TABS.map(([name, label]) => (
            <button key={name} type="button" aria-current={tab === name ? 'page' : undefined} onClick={() => setScreen({ name })}>
              <Icon name={name} />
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
