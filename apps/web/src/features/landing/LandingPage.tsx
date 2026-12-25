import { Link, Navigate } from 'react-router'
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
    <main className="mx-auto grid max-w-md gap-8 px-4 py-12">
      <header className="grid gap-3">
        <p className="font-semibold">Snapkas</p>
        <h1 className="text-4xl font-bold">Snap it. Done.</h1>
        <p className="text-muted">Keep track of your money without typing it all in.</p>
      </header>
      <ol className="grid gap-3">
        {steps.map(([title, text]) => (
          <li key={title} className="rounded-xl bg-surface p-4">
            <h2 className="font-semibold">{title}</h2>
            <p className="text-muted">{text}</p>
          </li>
        ))}
      </ol>
      <div className="grid gap-3 text-center">
        <Link className="grid h-13 place-items-center rounded-full bg-accent font-semibold" to="/signup">
          Sign up
        </Link>
        <Link className="underline" to="/login">
          Log in
        </Link>
      </div>
      <p className="text-center text-xs text-muted">
        Your photos are sent to Claude to be read and are not stored by Snapkas. Only what you confirm is saved.
      </p>
    </main>
  )
}
