import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { logIn, signUp } from '../../lib/api'
import { useSession } from './useSession'

const field = 'h-11 w-full rounded-lg border border-line bg-surface px-3'

const modes = {
  login: { title: 'Log in', send: logIn, other: { to: '/signup', label: 'Create an account' } },
  signup: { title: 'Sign up', send: signUp, other: { to: '/login', label: 'I already have an account' } },
}

export function AuthForm({ mode }: { mode: keyof typeof modes }) {
  const { title, send, other } = modes[mode]
  const { me, become } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  if (me.data) return <Navigate to="/me" replace />

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setSending(true)
    try {
      become(await send({ email, password }))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Something went wrong')
      setSending(false)
    }
  }

  return (
    <main className="mx-auto grid max-w-sm gap-4 p-4">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <form onSubmit={submit} className="grid gap-3">
        <label>
          Email
          <input className={field} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Password
          <input
            className={field}
            type="password"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            minLength={mode === 'signup' ? 10 : undefined}
            maxLength={128}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {mode === 'signup' && <p className="text-xs text-muted">At least 10 characters.</p>}
        {error && (
          <p role="alert" className="text-error">
            {error}
          </p>
        )}
        <button className="h-13 rounded-full bg-accent font-semibold disabled:opacity-50" disabled={sending}>
          {title}
        </button>
      </form>
      <Link className="text-center underline" to={other.to}>
        {other.label}
      </Link>
    </main>
  )
}
