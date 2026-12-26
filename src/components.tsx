import { Browser } from '@capacitor/browser'
import type { InputHTMLAttributes, ReactNode } from 'react'
import { BaseError } from 'viem'
import type { Flags } from './lib/vitals.ts'
import { useOnline } from './useOnline.ts'

/** One line-icon set, drawn on a 24 × 24 grid. Always next to a word, so screen readers skip it. */
const ICONS = {
  online: 'M2 9a15 15 0 0 1 20 0 M5.5 12.8a10 10 0 0 1 13 0 M9 16.5a5 5 0 0 1 6 0 M12 20h.01',
  offline: 'M2 9a15 15 0 0 1 6-3.4 M12 5a15 15 0 0 1 10 4 M5.5 12.8a10 10 0 0 1 4-2.2 M15.5 11.2a10 10 0 0 1 3 1.6 M9 16.5a5 5 0 0 1 6 0 M12 20h.01 M4 3l16 18',
  seal: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z M9 12l2 2 4-4',
  lock: 'M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1z M8 11V8a4 4 0 0 1 8 0v3',
  link: 'M9 8H7a4 4 0 0 0 0 8h2 M15 8h2a4 4 0 0 1 0 8h-2 M8 12h8',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2',
  check: 'M5 13l5 5 9-11',
  cross: 'M6 6l12 12 M18 6L6 18',
  bang: 'M12 5v9 M12 19h.01',
  up: 'M12 20V4 M5 11l7-7 7 7',
  down: 'M12 4v16 M5 13l7 7 7-7',
  fever: 'M14.5 14V5.5a2.5 2.5 0 0 0-5 0V14a4.5 4.5 0 1 0 5 0z M12 9v8',
  notice: 'M12 4l9 16H3z M12 10v4 M12 17h.01',
  back: 'M15 5l-7 7 7 7',
  forward: 'M9 5l7 7-7 7',
  patients: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5 M16 3.5a4 4 0 0 1 0 7 M18.5 15c2.2 1 3.5 3 3.5 6',
  add: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 8v8 M8 12h8',
  verify: 'M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15z M16 16l5 5 M7.5 10.5l2 2 4-4',
  sync: 'M20 11A8 8 0 0 0 5.5 7L3 9.5 M3 4v5.5h5.5 M4 13a8 8 0 0 0 14.5 4l2.5-2.5 M21 20v-5.5h-5.5',
}

export type IconName = keyof typeof ICONS

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  )
}

export function StatusStrip({ pending }: { pending: number }) {
  const online = useOnline()
  return (
    <p role="status" className={online ? 'strip' : 'strip offline'}>
      <Icon name={online ? 'online' : 'offline'} />
      {online ? 'Online' : 'Offline'} · {pending} pending
    </p>
  )
}

function Badge({ icon, label }: { icon: IconName; label: string }) {
  return (
    <li className="badge">
      <Icon name={icon} />
      {label}
    </li>
  )
}

/** The device key and witness records are public, so they are chained but not encrypted. */
export function ProofBadges({ encrypted = true, anchored }: { encrypted?: boolean; anchored: boolean }) {
  return (
    <ul className="badges" aria-label="Proof">
      {encrypted && <Badge icon="lock" label="Encrypted" />}
      <Badge icon="link" label="Chained" />
      {anchored ? <Badge icon="seal" label="Anchored" /> : <Badge icon="clock" label="Pending" />}
    </ul>
  )
}

const FLAG_ICONS = { High: 'up', Low: 'down', Fever: 'fever', Check: 'notice' } as const

export function Flag({ flag }: { flag?: Flags[keyof Flags] }) {
  if (!flag) return null
  return (
    <span className="flag">
      <Icon name={FLAG_ICONS[flag]} />
      {flag}
    </span>
  )
}

export function Header({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <header>
      {onBack && (
        <button type="button" className="link back" onClick={onBack}>
          <Icon name="back" />
          Back
        </button>
      )}
      <h1>{title}</h1>
    </header>
  )
}

export function ExternalLink({ url, label }: { url: string; label: string }) {
  return (
    <a
      className="link"
      href={url}
      onClick={(e) => {
        e.preventDefault()
        void Browser.open({ url })
      }}
    >
      {label}
    </a>
  )
}

function describe(cause: unknown) {
  if (!(cause instanceof Error)) return String(cause)
  // viem puts the whole request in `message`, including the RPC URL and its key.
  if (cause instanceof BaseError) return [cause.shortMessage, cause.details].filter(Boolean).join(' ')
  return `${cause.name}: ${cause.message}`
}

export function ErrorNote({ message, cause }: { message: string; cause?: unknown }) {
  return (
    <div role="alert" className="error-note">
      <p>{message}</p>
      {cause !== undefined && <small>{describe(cause)}</small>}
    </div>
  )
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; error?: string; hint?: ReactNode }

export function Input({ id, label, error, hint, ...input }: InputProps) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={!!error} aria-describedby={error || hint ? `${id}-note` : undefined} {...input} />
      {(error || hint) && (
        <p id={`${id}-note`} className={error ? 'field-error' : 'hint'}>
          {error || hint}
        </p>
      )}
    </div>
  )
}
