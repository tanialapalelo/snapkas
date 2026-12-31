import { useQuery } from '@tanstack/react-query'
import { Camera, ImageUp, X } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { listCategories } from '../../lib/api'
import { LoadFailed } from '../../ui/LoadFailed'
import { Header } from '../../ui/Screen'
import { MAX_CARDS, usePhotoQueue } from '../review/usePhotoQueue'
import { QuickEntry } from './QuickEntry'
import { useHabits } from './useHabits'

export function AddScreen() {
  const navigate = useNavigate()
  const { add, cards } = usePhotoQueue()
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const habits = useHabits()
  // Only one button is the main one: the photos, until something is typed.
  const [typing, setTyping] = useState(false)

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const taken = add(event.target.files ?? [])
    event.target.value = ''
    if (taken > 0) navigate('/me/check')
  }

  return (
    <div className="screen">
      <Header
        title="Add"
        before={
          <Link to="/me" className="iconbtn" aria-label="Close">
            <X aria-hidden size={18} />
          </Link>
        }
      />
      {cards.length > 0 && (
        <Link to="/me/check" className="card font-medium underline">
          {cards.length} waiting to be checked
        </Link>
      )}
      <div className="columns">
        {categories.data ? (
          <QuickEntry categories={categories.data} habits={habits} onBusy={setTyping} />
        ) : categories.isError ? (
          <LoadFailed onRetry={() => void categories.refetch()} />
        ) : (
          <p className="text-muted">Loading…</p>
        )}
        <section aria-label="From a picture" className="grid min-w-0 content-start gap-3 rounded-2xl lg:min-h-72 lg:place-content-center lg:border-2 lg:border-dashed lg:border-line lg:bg-surface lg:p-6">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <label className={`btn focus-within:outline-2 ${typing ? '' : 'btn-primary'}`}>
              <ImageUp aria-hidden size={20} />
              Add from photos
              <input type="file" accept="image/*" multiple className="sr-only" onChange={pick} />
            </label>
            <label className="btn focus-within:outline-2">
              <Camera aria-hidden size={20} />
              Camera
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={pick} />
            </label>
          </div>
          <p className="text-center text-xs text-muted">
            A receipt, or the history of your bank, GoPay, OVO or ShopeePay. Up to {MAX_CARDS} at once. You can also drop or paste them. The pictures aren't saved.
          </p>
        </section>
      </div>
    </div>
  )
}
