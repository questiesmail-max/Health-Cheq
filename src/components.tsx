import type { InputHTMLAttributes, ReactNode } from 'react'
import { useOnline } from './useOnline.ts'

export function OnlineBadge() {
  const online = useOnline()
  return (
    <p role="status" className={online ? 'status online' : 'status offline'}>
      {online ? 'Online' : 'Offline'}
    </p>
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

export function ErrorNote({ message, cause }: { message: string; cause?: unknown }) {
  return (
    <div role="alert" className="error-note">
      <p>{message}</p>
      {cause !== undefined && <small>{cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause)}</small>}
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
