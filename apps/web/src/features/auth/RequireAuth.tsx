import { Navigate, Outlet } from 'react-router'
import { LoadFailed } from '../../ui/LoadFailed'
import { useSession } from './useSession'

/** Only signed-in users get past. */
export function RequireAuth() {
  const { me } = useSession()
  if (me.data) return <Outlet />
  if (me.data === null) return <Navigate to="/login" replace />
  if (me.isError) return <LoadFailed onRetry={() => void me.refetch()} />
  return <p className="p-4 text-muted">Loading…</p>
}
