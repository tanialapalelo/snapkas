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
    <main>
      <div className="bg-accent">
        <div className="mx-auto grid max-w-7xl gap-x-16 px-6 md:grid-cols-[minmax(0,1fr)_18rem] lg:grid-cols-[minmax(0,1fr)_23rem] lg:px-12">
          <header className="flex items-center justify-between py-6 md:col-span-2">
            <Wordmark />
            <Link className="link grid place-items-center font-semibold" to="/login">
              Log in
            </Link>
          </header>
          <div className="grid content-center justify-items-start gap-5 py-8 lg:gap-7 lg:py-24">
            <h1 className="wide text-6xl leading-[0.95] font-bold lg:text-8xl">Snap it. Done.</h1>
            <p className="text-xl font-medium lg:text-2xl">Keep track of your money without typing it all in.</p>
            <Link className="btn btn-primary btn-main px-8!" to="/signup">
              Sign up
            </Link>
          </div>
          {/* The phone stands in the field and goes on below its edge. */}
          <div className="mx-auto h-110 w-full max-w-92 self-end overflow-hidden rounded-t-[2.5rem] md:h-130 lg:h-150">
            <AppShot />
          </div>
        </div>
      </div>
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-12 lg:px-12 lg:py-16">
        <ol className="grid gap-8 md:grid-cols-3 md:gap-12">
          {steps.map(([title, text]) => (
            <li key={title}>
              <h2 className="text-title font-bold">{title}</h2>
              <p className="mt-1 text-row text-soft">{text}</p>
            </li>
          ))}
        </ol>
        <p className="text-label text-muted">Your photos are sent to Claude to be read and are not stored by Snapkas. Only what you confirm is saved.</p>
      </div>
    </main>
  )
}
