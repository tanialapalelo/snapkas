import { ChartColumn, Gauge, List, LogOut, ScanLine, Settings, Target } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { useSession } from '../features/auth/useSession'
import { PhotoQueueProvider } from '../features/review/PhotoQueueProvider'
import { useDropAndPaste, usePhotoQueue } from '../features/review/usePhotoQueue'
import { PickUpShared } from '../features/share/PickUpShared'
import { Wordmark } from './Wordmark'

function Tab({ to, icon: Icon, label, className }: { to: string; icon: typeof Gauge; label: string; className: string }) {
  return (
    <NavLink to={to} end className={className}>
      <Icon aria-hidden size={18} strokeWidth={1.5} />
      {label}
    </NavLink>
  )
}

/** A screenshot dropped or pasted on any screen goes straight to checking. */
function DropAnywhere() {
  const { add } = usePhotoQueue()
  const navigate = useNavigate()
  useDropAndPaste((files) => {
    if (add(files) > 0) navigate('/me/check')
  })
  return null
}

function Account({ className }: { className: string }) {
  const { me, signOut } = useSession()
  return (
    <div className={className}>
      <span className="max-w-full truncate">{me.data?.email}</span>
      <Link to="/me/settings" className="link flex items-center gap-2">
        <Settings aria-hidden size={16} />
        Settings
      </Link>
      <button type="button" className="link flex items-center gap-2" onClick={() => void signOut()}>
        <LogOut aria-hidden size={16} />
        Log out
      </button>
    </div>
  )
}

/** The frame of every signed-in screen. */
export function AppLayout() {
  // Adding and checking are one focused task, so on a phone the bar steps aside.
  const focused = ['/me/add', '/me/check'].includes(useLocation().pathname)
  const aside = focused ? 'max-lg:hidden' : ''
  return (
    <PhotoQueueProvider>
      <DropAnywhere />
      <PickUpShared />
      <nav className={`tabbar ${aside}`} aria-label="Main">
        <div className="brand">
          <Wordmark />
        </div>
        <Tab to="/me" icon={Gauge} label="Home" className="col-start-1" />
        <Tab to="/me/activity" icon={List} label="Activity" className="col-start-2" />
        <NavLink to="/me/add" className="fab" aria-label="Scan a receipt or screenshot">
          <ScanLine aria-hidden size={28} strokeWidth={1.75} />
          <span className="fab-label">Scan a receipt</span>
        </NavLink>
        <Tab to="/me/goals" icon={Target} label="Goals" className="col-start-4" />
        <Tab to="/me/report" icon={ChartColumn} label="Report" className="col-start-5" />
      </nav>
      <main className="with-sidebar">
        <Outlet />
      </main>
      <Account className={`account ${aside}`} />
    </PhotoQueueProvider>
  )
}
