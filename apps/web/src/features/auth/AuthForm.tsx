import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { logIn, signUp } from '../../lib/api'
import { Wordmark } from '../../ui/Wordmark'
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
    <main className="flex min-h-dvh flex-col bg-accent lg:grid lg:grid-cols-2">
      <div className="px-6 py-6 lg:flex lg:flex-col lg:px-16 lg:py-12">
        <Wordmark />
        <h1 className="wide mt-12 text-4xl leading-none font-bold lg:mt-auto lg:text-6xl">{title}</h1>
        <p className="mt-3 max-w-sm text-row font-medium lg:mb-auto lg:text-xl">{lede}</p>
      </div>
      <div className="grid flex-1 content-start gap-6 bg-surface px-6 py-8 lg:min-h-dvh lg:content-center lg:px-16">
        <form onSubmit={submit} className="grid w-full max-w-md gap-4">
          <label className="grid gap-1.5 font-medium">
            Email
            <input className="input h-15!" type="email" autoComplete="email" placeholder="nama@email.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="grid gap-1.5 font-medium">
            Password
            <input
              className="input h-15!"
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
          <button className="btn btn-primary btn-main" disabled={sending}>
            {button}
          </button>
        </form>
        <p className="max-w-md">
          {other.ask}{' '}
          <Link className="font-semibold underline underline-offset-3" to={other.to}>
            {other.label}
          </Link>
        </p>
        <p className="max-w-md text-label text-muted">Claude reads your screenshots to fill in the amount, place and date. The pictures are not stored.</p>
      </div>
    </main>
  )
}
