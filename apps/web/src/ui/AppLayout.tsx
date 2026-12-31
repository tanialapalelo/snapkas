import { Settings } from 'lucide-react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { MonthPanel } from '../features/home/MonthPanel'
import { PhotoQueueProvider } from '../features/review/PhotoQueueProvider'
import { useDropAndPaste, usePhotoQueue } from '../features/review/usePhotoQueue'
import { PickUpShared } from '../features/share/PickUpShared'
import { EyeButton } from './Screen'
import { Mark, Wordmark } from './Wordmark'

/** A screenshot dropped or pasted on any screen goes straight to checking. */
function DropAnywhere() {
  const { add } = usePhotoQueue()
  const navigate = useNavigate()
  useDropAndPaste((files) => {
    if (add(files) > 0) navigate('/me/check')
  })
  return null
}

/** The frame of every signed-in screen: the yellow panel, and the way around. */
export function AppLayout() {
  const { pathname } = useLocation()
  // Adding and checking are one focused task, so on a phone the bar steps aside.
  const focused = ['/me/add', '/me/check'].includes(pathname)
  return (
    <PhotoQueueProvider>
      <DropAnywhere />
      <div className={`panel ${pathname === '/me' ? 'at-home' : ''}`}>
        <div className="panel-top">
          <Wordmark />
          <NavLink to="/me/settings" className="iconbtn only-phone bg-transparent!" aria-label="Settings">
            <Settings aria-hidden size={22} />
          </NavLink>
          <EyeButton />
        </div>
        <MonthPanel />
        <nav className={`tabbar ${focused ? 'max-lg:hidden' : ''}`} aria-label="Main">
          <NavLink to="/me" end>
            Home
          </NavLink>
          <NavLink to="/me/activity">Activity</NavLink>
          <NavLink to="/me/add" className="add btn btn-primary">
            <Mark />
            Add
          </NavLink>
          <NavLink to="/me/goals">Goals</NavLink>
          <NavLink to="/me/report">Report</NavLink>
          <NavLink to="/me/settings" className="only-laptop" aria-label="All settings">
            Settings
          </NavLink>
        </nav>
      </div>
      <main className={`content ${focused ? 'focused' : ''}`}>
        <PickUpShared />
        <Outlet />
      </main>
    </PhotoQueueProvider>
  )
}
