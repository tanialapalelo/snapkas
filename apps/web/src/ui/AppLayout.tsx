import { NavLink, Outlet } from 'react-router'
import { PhotoQueueProvider } from '../features/review/PhotoQueueProvider'
import { useSession } from '../features/auth/useSession'

const link = ({ isActive }: { isActive: boolean }) => `py-2 ${isActive ? 'font-semibold underline' : ''}`

/** The frame of every signed-in screen. */
export function AppLayout() {
  const { signOut } = useSession()
  return (
    <main className="mx-auto max-w-md p-4">
      <header className="mb-4 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Snapkas</h1>
        <nav className="flex gap-4">
          <NavLink to="/me" end className={link}>
            Home
          </NavLink>
          <NavLink to="/me/transactions" className={link}>
            Transactions
          </NavLink>
          <button type="button" className="py-2 text-muted" onClick={() => void signOut()}>
            Log out
          </button>
        </nav>
      </header>
      <PhotoQueueProvider>
        <Outlet />
      </PhotoQueueProvider>
    </main>
  )
}
