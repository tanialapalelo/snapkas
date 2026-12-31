import { useQuery } from '@tanstack/react-query'
import { Camera, ImageUp, X } from 'lucide-react'
import { useEffect, useState, type ChangeEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { listCategories } from '../../lib/api'
import { LoadFailed } from '../../ui/LoadFailed'
import { Header } from '../../ui/Screen'
import { MAX_CARDS, usePhotoQueue } from '../review/usePhotoQueue'
import type { EntryValues } from '../transactions/entry'
import { QuickEntry } from './QuickEntry'
import { useHabits } from './useHabits'

export function AddScreen() {
  const navigate = useNavigate()
  const { state } = useLocation()
  // Kept from the first look: the state is cleared so a reload does not bring it back.
  const [again] = useState(() => (state as { again?: EntryValues } | null)?.again)
  const { add, cards } = usePhotoQueue()
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const habits = useHabits()
  // Only one button is the main one: the photos, until something is typed.
  const [typing, setTyping] = useState(!!again)

  useEffect(() => {
    if (state) navigate('.', { replace: true, state: null })
  }, [state, navigate])

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const taken = add(event.target.files ?? [])
    event.target.value = ''
    if (taken > 0) navigate('/me/check')
  }

  const focusRing = 'has-focus-visible:outline-3 has-focus-visible:outline-offset-2'
  return (
    <div className="screen">
      <Header title="Add">
        <Link to="/me" className="iconbtn" aria-label="Close">
          <X aria-hidden size={24} />
        </Link>
      </Header>
      <div className="columns">
        {categories.data ? (
          <QuickEntry categories={categories.data} habits={habits} again={again} onBusy={setTyping} />
        ) : categories.isError ? (
          <LoadFailed onRetry={() => void categories.refetch()} />
        ) : (
          <p className="text-muted">Loading…</p>
        )}
        <section aria-label="From a picture" className="part">
          <h2>From a picture</h2>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <label className={`btn btn-main ${focusRing} ${typing ? '' : 'btn-primary'}`}>
              <ImageUp aria-hidden size={22} />
              Add from photos
              <input type="file" accept="image/*" multiple className="sr-only" onChange={pick} />
            </label>
            <label className={`btn btn-main ${focusRing}`}>
              <Camera aria-hidden size={22} />
              Camera
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={pick} />
            </label>
          </div>
          {cards.length > 0 && (
            <Link to="/me/check" className="btn">
              {cards.length} waiting to be checked
            </Link>
          )}
          <p className="text-label text-muted">
            A receipt, or the history of your bank, GoPay, OVO or ShopeePay. Up to {MAX_CARDS} at once. You can also drop or paste them. The pictures aren't saved.
          </p>
        </section>
      </div>
    </div>
  )
}
