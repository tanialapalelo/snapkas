import { useQuery } from '@tanstack/react-query'
import { listCategories } from '../../lib/api'
import { LoadFailed } from '../../ui/LoadFailed'
import { PhotoReview } from '../review/PhotoReview'
import { useTransactionChanges } from '../transactions/useTransactionChanges'

export function DashboardScreen() {
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const { create } = useTransactionChanges()

  if (categories.isError) return <LoadFailed onRetry={() => void categories.refetch()} />
  if (!categories.data) return <p className="text-muted">Loading…</p>

  return (
    <div className="grid gap-6">
      <PhotoReview categories={categories.data} onSave={create} />
    </div>
  )
}
