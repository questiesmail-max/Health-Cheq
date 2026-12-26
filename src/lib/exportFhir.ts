import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { baseSepolia } from 'viem/chains'
import { checkAnchors } from './anchor.ts'
import { verifyChain } from './chain.ts'
import { toB64 } from './crypto.ts'
import { db, type Anchor } from './db.ts'
import { toFhirBundle } from './fhir.ts'
import { CONTRACT, explorerUrl } from './network.ts'
import { readRecords } from './patients.ts'

const FOLDER = 'export'

type Counts = { exported: number; unreadable: number; withoutPatient: number; warning?: string; failedAt?: number }

const STALE = "A correction couldn't be read, so a visit in this file may show old values or the wrong patient."

export function resultLine({ exported, unreadable, withoutPatient, warning, failedAt }: Counts) {
  return [
    `Exported ${exported} ${exported === 1 ? 'record' : 'records'}.`,
    unreadable > 0 && `${unreadable} couldn't be read (record changed) and ${unreadable === 1 ? 'was' : 'were'} left out.`,
    withoutPatient === 1 && "1 visit was left out because its patient couldn't be read.",
    withoutPatient > 1 && `${withoutPatient} visits were left out because their patient couldn't be read.`,
    warning,
    failedAt !== undefined && `Chain check failed at record ${failedAt}. Run Verify.`,
  ]
    .filter(Boolean)
    .join(' ')
}

function anchorInfo(anchors: Anchor[]) {
  const newest = anchors.filter((a) => a.status === 'anchored').sort((a, b) => b.seq - a.seq)[0]
  if (!newest) return { anchorTx: 'not anchored yet', anchoredCount: 0 }
  return { anchorTx: newest.txHash ? explorerUrl(newest.txHash) : 'already on Base Sepolia, transaction not known', anchoredCount: newest.seq + 1 }
}

/** The exported files hold names in plain text, so none may stay on the phone. Also run when the app starts or locks. */
export async function deleteExports() {
  if (Capacitor.isNativePlatform()) await Filesystem.rmdir({ path: FOLDER, directory: Directory.Cache, recursive: true }).catch(() => {}) // usually there is none
}

/** False when the share sheet was closed, or one app in it was backed out of. */
async function share(files: { name: string; text: string }[]) {
  if (!Capacitor.isNativePlatform()) {
    for (const { name, text } of files) {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
      Object.assign(document.createElement('a'), { href: url, download: name }).click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    }
    return true
  }
  await deleteExports()
  try {
    const written = await Promise.all(
      files.map(({ name, text }) =>
        Filesystem.writeFile({ path: `${FOLDER}/${name}`, data: text, directory: Directory.Cache, encoding: Encoding.UTF8, recursive: true }),
      ),
    )
    await Share.share({ files: written.map((file) => file.uri) })
  } catch (error) {
    if (/cancel/i.test(String(error))) {
      // iOS says this too when someone backs out of one app and the sheet stays open. The page gets no touches until the sheet is closed.
      window.addEventListener('pointerdown', () => void deleteExports(), { once: true })
      return false
    }
    await deleteExports()
    throw error
  }
  await deleteExports()
  return true
}

/** Exports one patient, or all of them, for a clinic. Returns the line to show. Nothing is sent from here: the volunteer picks where the files go. */
export async function exportForClinic(key: CryptoKey, patientId?: string) {
  const [setup, recs, anchors] = await Promise.all([db.setup.get('setup'), db.records.toArray(), db.anchors.toArray()])
  if (!setup || recs.length === 0) throw new Error('No records on this phone')
  const { patients: all, unreadable } = await readRecords(key, recs)
  const patients = all.filter((p) => patientId === undefined || p.id === patientId)

  const { statuses, missing } = checkAnchors(recs, await verifyChain(recs), anchors)
  const broken = statuses.findIndex((status) => status !== 'intact')

  const warning = unreadable.some((rec) => rec.kind === 'correction') ? STALE : undefined
  const now = Date.now()
  const last = recs[recs.length - 1]
  const bundle = toFhirBundle({
    patients,
    hashes: new Map(recs.map((rec) => [rec.seq, rec.hash])),
    chain: {
      deviceId: setup.deviceId,
      publicKey: recs[0].ct,
      head: last.hash,
      count: recs.length,
      ...anchorInfo(anchors),
      chainId: baseSepolia.id,
      contract: CONTRACT,
    },
    exportedAt: now,
    warning,
  })

  const date = new Date(now).toLocaleDateString('sv-SE') // YYYY-MM-DD in the phone's own time zone
  const files = [{ name: `healthcheq-fhir-${date}.json`, text: JSON.stringify(bundle, null, 2) }]
  // Still encrypted, to check the values above against the chain. It holds every patient, so it never goes with a single one.
  if (patientId === undefined) files.push({ name: `healthcheq-chain-${date}.json`, text: JSON.stringify({ salt: toB64(setup.salt), records: recs }, null, 2) })
  const shared = await share(files)
  if (!shared) return 'Share sheet closed.' // not "nothing exported": another app may still have been picked

  const visits = (from: typeof patients) => from.reduce((sum, p) => sum + p.visits.length, 0)
  const known = patients.filter((p) => p.info)
  return resultLine({
    exported: known.length + visits(known),
    // An unreadable visit can't say whose it is, so it counts for a single patient too.
    unreadable: unreadable.filter((rec) => patientId === undefined || rec.kind !== 'patient').length,
    withoutPatient: visits(patients) - visits(known),
    warning,
    failedAt: broken < 0 ? missing : recs[broken].seq,
  })
}
