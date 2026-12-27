import { ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { logIn, signUp } from '../../lib/api'
import { Wordmark } from '../../ui/Wordmark'
import { AppShot } from '../landing/AppShot'
import { useSession } from './useSession'

const modes = {
  login: {
    title: 'Welcome back',
    lede: 'Your numbers are where you left them.',
    button: 'Log in',
    send: logIn,
    other: { ask: 'New here?', to: '/signup', label: 'Create an account' },
  },
  signup: {
    title: 'Start tracking free',
    lede: 'Your first screenshot takes about ten seconds. No bank login needed.',
    button: 'Create account',
    send: signUp,
    other: { ask: 'Already have an account?', to: '/login', label: 'Log in' },
  },
}

export function AuthForm({ mode }: { mode: keyof typeof modes }) {
  const { title, lede, button, send, other } = modes[mode]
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
    <main className="lg:grid lg:min-h-dvh lg:grid-cols-2">
      <div className="mx-auto flex min-h-dvh w-full max-w-sm flex-col px-6 py-6">
        <Wordmark />
        <h1 className="wide mt-12 text-[32px] lg:mt-auto leading-[1.05] font-semibold">{title}</h1>
        <p className="mt-2 mb-7 text-[var(--text-secondary)]">{lede}</p>
        <form onSubmit={submit} className="grid gap-3.5">
          <label className="grid gap-1.5 text-[13px] font-medium text-[var(--text-secondary)]">
            Email
            <input className="input h-13! text-ink" type="email" autoComplete="email" placeholder="nama@email.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="grid gap-1.5 text-[13px] font-medium text-[var(--text-secondary)]">
            Password
            <input
              className="input h-13! text-ink"
              type="password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              placeholder={mode === 'signup' ? 'At least 10 characters' : ''}
              minLength={mode === 'signup' ? 10 : undefined}
              maxLength={128}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p role="alert" className="text-error">
              {error}
            </p>
          )}
          <button className="btn btn-primary" disabled={sending}>
            {button}
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-[var(--text-secondary)]">
          {other.ask}{' '}
          <Link className="font-medium text-ink underline" to={other.to}>
            {other.label}
          </Link>
        </p>
        <p className="mt-auto flex gap-2.5 rounded-xl bg-[var(--bg-raised)] px-3.5 py-3 text-[12.5px] leading-normal text-[var(--text-secondary)]">
          <ShieldCheck aria-hidden size={18} className="flex-none" />
          We read your screenshots to fill in the amount, place and date. The image isn't saved.
        </p>
      </div>
      <div className="hidden place-items-center border-l border-[var(--border-hairline)] bg-[var(--bg-raised)] p-12 lg:grid">
        <div className="max-w-80">
          <AppShot />
        </div>
      </div>
    </main>
  )
}
