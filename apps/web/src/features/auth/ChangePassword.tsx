import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ApiError, changePassword } from '../../lib/api'

/** Replaces the password. The server signs out every other device. */
export function ChangePassword({ email }: { email: string }) {
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const change = useMutation({ mutationFn: changePassword })

  function close() {
    setOpen(false)
    setCurrent('')
    setNext('')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!change.isPending) change.mutate({ current, next }, { onSuccess: close })
  }

  if (!open) {
    return (
      <>
        {change.isSuccess && <p role="status">Your password is changed. Every other device is logged out.</p>}
        <button
          type="button"
          className="btn justify-self-start"
          onClick={() => {
            change.reset()
            setOpen(true)
          }}
        >
          Change password
        </button>
      </>
    )
  }
  return (
    <form onSubmit={submit} className="grid w-full max-w-md gap-3">
      {/* Tells a password manager whose password this is. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <label className="grid gap-1.5 font-medium">
        Current password
        <input className="input" type="password" autoComplete="current-password" maxLength={128} required autoFocus value={current} onChange={(event) => setCurrent(event.target.value)} />
      </label>
      <label className="grid gap-1.5 font-medium">
        New password
        <input className="input" type="password" autoComplete="new-password" placeholder="At least 10 characters" minLength={10} maxLength={128} required value={next} onChange={(event) => setNext(event.target.value)} />
      </label>
      <p className="text-label text-muted">This logs out every other device.</p>
      {change.isError && (
        <p role="alert" className="text-error">
          {change.error instanceof ApiError && change.error.status < 500 ? `Not changed: ${change.error.message}.` : 'Not changed. Try again.'}
        </p>
      )}
      <div className="answers">
        <button className="btn btn-primary" disabled={change.isPending}>
          {change.isPending ? 'Changing…' : 'Change it'}
        </button>
        <button type="button" className="btn" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  )
}
