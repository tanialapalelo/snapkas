import { Link, Navigate } from 'react-router'
import { Wordmark } from '../../ui/Wordmark'
import { AppShot } from './AppShot'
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
    <main className="mx-auto grid max-w-md gap-10 px-6 py-6 md:max-w-3xl lg:min-h-dvh lg:max-w-7xl lg:grid-rows-[auto_1fr] lg:px-12">
      <header className="flex items-center justify-between">
        <Wordmark />
        <Link className="link grid place-items-center" to="/login">
          Log in
        </Link>
      </header>
      <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_18rem] md:items-center lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-20">
        <div className="grid gap-10">
          <div className="grid gap-4">
            <h1 className="wide text-[40px] leading-[1.02] font-semibold lg:text-[72px]">Snap it. Done.</h1>
            <p className="text-lg text-[var(--text-secondary)] lg:text-xl">Keep track of your money without typing it all in.</p>
            <Link className="btn btn-primary justify-self-start px-6!" to="/signup">
              Sign up
            </Link>
          </div>
          <ol className="grid max-w-xl gap-5">
            {steps.map(([title, text], i) => (
              <li key={title} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 border-t border-[var(--border-hairline)] pt-4">
                <span aria-hidden className="text-muted">
                  {i + 1}
                </span>
                <div>
                  <h2 className="font-semibold">{title}</h2>
                  <p className="text-sm text-[var(--text-secondary)]">{text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted">Your photos are sent to Claude to be read and are not stored by Snapkas. Only what you confirm is saved.</p>
        </div>
        <AppShot />
      </div>
    </main>
  )
}
