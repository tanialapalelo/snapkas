import { ChartColumn, Gauge, List, ScanLine, Target } from 'lucide-react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { PhotoQueueProvider } from '../features/review/PhotoQueueProvider'
import { useDropAndPaste, usePhotoQueue } from '../features/review/usePhotoQueue'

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

/** The frame of every signed-in screen. */
export function AppLayout() {
  // Adding and checking are one focused task, so the bar steps aside.
  const focused = ['/me/add', '/me/check'].includes(useLocation().pathname)
  return (
    <PhotoQueueProvider>
      <DropAnywhere />
      <main>
        <Outlet />
      </main>
      {!focused && (
        <nav className="tabbar" aria-label="Main">
          <Tab to="/me" icon={Gauge} label="Home" className="col-start-1" />
          <Tab to="/me/activity" icon={List} label="Activity" className="col-start-2" />
          <NavLink to="/me/add" className="fab" aria-label="Scan a receipt or screenshot">
            <ScanLine aria-hidden size={28} strokeWidth={1.75} />
          </NavLink>
          <Tab to="/me/goals" icon={Target} label="Goals" className="col-start-4" />
          <Tab to="/me/report" icon={ChartColumn} label="Report" className="col-start-5" />
        </nav>
      )}
    </PhotoQueueProvider>
  )
}
