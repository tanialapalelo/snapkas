import { X } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router'
import { addDays, dayLabel, parseDate, today } from '../../lib/dates'
import { useHabits } from '../add/useHabits'
import { usePhotoQueue } from '../review/usePhotoQueue'

/** This many days without an entry are ordinary. */
const QUIET_DAYS = 3
/** Holds the date of the last entry the card was closed for, and nothing else. */
const CLOSED = 'snapkas.catch-up-closed'

const weekdayName = (date: string) => parseDate(date).toLocaleDateString('en-GB', { weekday: 'long' })

/** Offers to fill a gap with one screenshot. Closed, it stays away until there is a new gap. */
export function CatchUp() {
  const { last } = useHabits()
  const { add, cards } = usePhotoQueue()
  const navigate = useNavigate()
  const [closed, setClosed] = useState(() => localStorage.getItem(CLOSED))
  const now = today()
  if (!last || last >= addDays(now, -QUIET_DAYS) || closed === last || cards.length > 0) return null

  function pick(event: ChangeEvent<HTMLInputElement>) {
    if (add(event.target.files ?? []) > 0) navigate('/me/check')
  }

  return (
    <section aria-label="Catch up" className="card flex flex-wrap items-center gap-x-4 gap-y-3">
      <p className="min-w-0 flex-1 basis-56">
        Nothing since {last > addDays(now, -7) ? weekdayName(last) : dayLabel(last)}. Send a screenshot of your bank and GoPay history.
      </p>
      <label className="btn btn-dark focus-within:outline-2">
        Choose screenshots
        <input type="file" accept="image/*" multiple className="sr-only" onChange={pick} />
      </label>
      <button
        type="button"
        className="iconbtn"
        aria-label="Close"
        onClick={() => {
          localStorage.setItem(CLOSED, last)
          setClosed(last)
        }}
      >
        <X aria-hidden size={18} />
      </button>
    </section>
  )
}
