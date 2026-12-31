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
    <li className="grid gap-1 border-t border-[var(--border-hairline)] py-3 first:border-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 font-medium break-words">{repeat.merchant}</span>
        <span className="amount flex-none font-medium">
          {repeat.type === 'income' ? '+' : ''}
          {money(repeat.amount)}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 text-[13px] text-[var(--text-secondary)]">
        <span>{rhythm(repeat)}</span>
        {asking ? (
          <span className="flex items-center gap-4">
            {stop.isError ? 'Not stopped.' : 'Stop asking?'}
            <button type="button" className="link" disabled={stop.isPending} onClick={() => stop.mutate(repeat.id)}>
              Yes, stop
            </button>
            <button type="button" className="link" onClick={() => setAsking(false)}>
              Keep
            </button>
          </span>
        ) : (
          <span className="flex gap-4">
            <button type="button" className="link" aria-label={`Change ${repeat.merchant}`} onClick={onChange}>
              Change
            </button>
            <button type="button" className="link" aria-label={`Stop ${repeat.merchant}`} onClick={() => setAsking(true)}>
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
    <section className="card grid gap-2" aria-label="What repeats">
      <h2 className="font-medium">What repeats</h2>
      <p className="text-[13px] text-[var(--text-secondary)]">On the day, Home asks whether it was paid. Nothing is saved by itself.</p>
      <ul>{upcoming.data?.repeats.map((repeat) => <Row key={repeat.id} repeat={repeat} onChange={() => setForm({ repeat })} />)}</ul>
      <button type="button" className="btn justify-self-start" onClick={() => setForm({})}>
        Add one
      </button>
      {form && <RepeatForm key={form.repeat?.id ?? 'new'} from={form.repeat} categories={categories} onClose={() => setForm(null)} />}
    </section>
  )
}
