import type { InputHTMLAttributes, ReactNode } from 'react'
import { BaseError } from 'viem'
import { useOnline } from './useOnline.ts'

/** One line-icon set, drawn on a 24 × 24 grid. Always next to a word, so screen readers skip it. */
const ICONS = {
  online: 'M2 9a15 15 0 0 1 20 0 M5.5 12.8a10 10 0 0 1 13 0 M9 16.5a5 5 0 0 1 6 0 M12 20h.01',
  offline: 'M2 9a15 15 0 0 1 6-3.4 M12 5a15 15 0 0 1 10 4 M5.5 12.8a10 10 0 0 1 4-2.2 M15.5 11.2a10 10 0 0 1 3 1.6 M9 16.5a5 5 0 0 1 6 0 M12 20h.01 M4 3l16 18',
  seal: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z M9 12l2 2 4-4',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2',
}

export function Icon({ name }: { name: keyof typeof ICONS }) {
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

export function AnchorBadge({ anchored }: { anchored: boolean }) {
  return (
    <span className="badge">
      <Icon name={anchored ? 'seal' : 'clock'} />
      {anchored ? 'Anchored' : 'Pending'}
    </span>
  )
}

export function Header({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <header>
      {onBack && (
        <button type="button" className="link back" onClick={onBack}>
          ‹ Back
        </button>
      )}
      <h1>{title}</h1>
    </header>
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
