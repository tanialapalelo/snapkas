import { Link, Navigate } from 'react-router'
import { Wordmark } from '../../ui/Wordmark'
import { useSession } from '../auth/useSession'

const steps = [
  ['Snap', 'A receipt, or a screenshot of GoPay, OVO, your bank or QRIS.'],
  ['Check', 'Claude fills in the card. Anything it guessed is highlighted.'],
  ['Done', 'Confirm, and see what is left this month.'],
]

export function LandingPage() {
  const { me } = useSession()
  if (me.data) return <Navigate to="/me" replace />

  return (
    <main className="mx-auto grid max-w-md gap-10 px-6 py-6 md:max-w-3xl">
      <header className="flex items-center justify-between">
        <Wordmark />
        <Link className="link grid place-items-center" to="/login">
          Log in
        </Link>
      </header>
      <div className="grid gap-4">
        <h1 className="wide text-[40px] leading-[1.02] font-semibold">Snap it. Done.</h1>
        <p className="text-lg text-[var(--text-secondary)]">Keep track of your money without typing it all in.</p>
        <Link className="btn btn-primary justify-self-start px-6!" to="/signup">
          Sign up
        </Link>
      </div>
      <ol className="grid gap-5 md:grid-cols-3">
        {steps.map(([title, text], i) => (
          <li key={title} className="grid grid-cols-[36px_minmax(0,1fr)] gap-x-4 gap-y-1">
            <span aria-hidden className="row-span-2 grid size-9 place-items-center rounded-xl bg-accent font-semibold">
              {i + 1}
            </span>
            <h2 className="font-semibold">{title}</h2>
            <p className="text-sm text-[var(--text-secondary)]">{text}</p>
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted">
        Your photos are sent to Claude to be read and are not stored by Snapkas. Only what you confirm is saved.
      </p>
    </main>
  )
}
