import { useState } from 'react'
import type { Category, Repeat } from '../../lib/api'
import { useMoney } from '../../lib/mask'
import { LoadFailed } from '../../ui/LoadFailed'
import { rhythm } from './days'
import { RepeatForm } from './RepeatForm'
import { useRepeatChanges, useUpcoming } from './useRepeats'

function Row({ repeat, onChange }: { repeat: Repeat; onChange: () => void }) {
  const { money } = useMoney()
  const { stop } = useRepeatChanges()
  const [asking, setAsking] = useState(false)
  return (
    <li className="grid gap-1 border-b border-line py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-row font-semibold break-words">{repeat.merchant}</span>
        <span className="entry-amount amount">
          {repeat.type === 'income' ? '+' : ''}
          {money(repeat.amount)}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 text-label text-muted">
        <span>{rhythm(repeat)}</span>
        {asking ? (
          <span className="flex items-center gap-4">
            {stop.isError ? 'Not stopped.' : 'Stop asking?'}
            <button type="button" className="link text-ink" disabled={stop.isPending} onClick={() => stop.mutate(repeat.id)}>
              Yes, stop
            </button>
            <button type="button" className="link text-ink" onClick={() => setAsking(false)}>
              Keep
            </button>
          </span>
        ) : (
          <span className="flex gap-4">
            <button type="button" className="link text-ink" aria-label={`Change ${repeat.merchant}`} onClick={onChange}>
              Change
            </button>
            <button type="button" className="link text-ink" aria-label={`Stop ${repeat.merchant}`} onClick={() => setAsking(true)}>
              Stop
            </button>
          </span>
        )}
      </div>
    </li>
  )
}

/** Everything that comes back, to add, change or stop. */
export function RepeatList({ categories }: { categories: Category[] }) {
  const upcoming = useUpcoming()
  const [form, setForm] = useState<{ repeat?: Repeat } | null>(null)
  if (upcoming.isError) return <LoadFailed onRetry={() => void upcoming.refetch()} />
  return (
    <section className="part" aria-label="What repeats">
      <h2>What repeats</h2>
      <p>On the day, Home asks whether it was paid. Nothing is saved by itself.</p>
      <ul>{upcoming.data?.repeats.map((repeat) => <Row key={repeat.id} repeat={repeat} onChange={() => setForm({ repeat })} />)}</ul>
      <button type="button" className="btn justify-self-start" onClick={() => setForm({})}>
        Add one
      </button>
      {form && <RepeatForm key={form.repeat?.id ?? 'new'} from={form.repeat} categories={categories} onClose={() => setForm(null)} />}
    </section>
  )
}
