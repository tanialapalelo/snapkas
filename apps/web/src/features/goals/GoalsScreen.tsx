import { Check, Plus, Target, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import type { Goal } from '../../lib/api'
import { addMonths, monthName, monthTitle, today } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { LoadFailed } from '../../ui/LoadFailed'
import { Header } from '../../ui/Screen'
import { GoalBar } from './GoalBar'
import { DepositForm, GoalForm } from './GoalForms'
import { paceOf, progress, type Pace } from './pace'
import { SavedChart } from './SavedChart'
import { useGoalChanges, useGoals } from './useGoals'

function Note({ goal, pace, month }: { goal: Goal; pace: Pace; month: string }) {
  const { money } = useMoney()
  let text: string
  if (pace.done) text = 'Reached. Well done.'
  else if (pace.late && pace.finish) {
    text = `${monthName(month)} has ${money(pace.thisMonth)} so far. At your average, ${monthTitle(goal.due)} becomes ${monthTitle(pace.finish)}.`
  } else if (goal.due && goal.due < month) text = `${monthTitle(goal.due)} has passed. Pick a new month under Edit goal.`
  else if (goal.due) text = `On schedule for ${monthTitle(goal.due)}.`
  else text = 'Set a month to see what to put in each month.'
  const Icon = pace.late ? TriangleAlert : Check

  return (
    <p className="mt-3.5 flex gap-1.5 text-[13px] text-[var(--accent-text)]">
      <Icon aria-hidden size={16} className="mt-0.5 flex-none" />
      <span>{text}</span>
    </p>
  )
}

export function GoalsScreen() {
  const goals = useGoals()
  const { undo } = useGoalChanges()
  const { money } = useMoney()
  const [chosen, setChosen] = useState('')
  const [sheet, setSheet] = useState<'new' | 'edit' | 'add' | ''>('')
  const [added, setAdded] = useState<{ goalId: string; id: string; amount: number } | null>(null)
  const month = today().slice(0, 7)

  if (!goals.data) {
    return <div className="screen">{goals.isError ? <LoadFailed onRetry={() => void goals.refetch()} /> : <p className="text-muted">Loading…</p>}</div>
  }

  const current = goals.data.find((g) => g.id === chosen) ?? goals.data[0]
  const pace = current && paceOf(current, month)
  const bars =
    current &&
    Array.from({ length: 6 }, (_, i) => {
      const at = addMonths(month, i - 5)
      return { month: at, amount: current.months.find((m) => m.month === at)?.amount ?? 0 }
    })

  return (
    <div className="screen">
      <Header title="Goals">
        <button type="button" className="flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-medium" onClick={() => setSheet('new')}>
          <Plus aria-hidden size={18} />
          New
        </button>
      </Header>

      {!current || !pace || !bars ? (
        <div className="card grid justify-items-center gap-3 py-10 text-center">
          <Target aria-hidden size={32} strokeWidth={1.5} />
          <p>Name something you are saving for, and see what it needs each month.</p>
          <button type="button" className="btn btn-primary" onClick={() => setSheet('new')}>
            Create your first goal
          </button>
        </div>
      ) : (
        <div className="columns">
          <div className="grid min-w-0 content-start gap-3">
            <section className="card" aria-label={current.name}>
              <div className="flex items-center gap-3">
                <span className="badge-icon !size-11">
                  <Target aria-hidden size={18} strokeWidth={1.5} />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-[17px] font-semibold">{current.name}</h2>
                  <p className="text-[13px] text-[var(--text-secondary)]">{current.due ? `By ${monthTitle(current.due)}` : 'No date'}</p>
                </div>
              </div>
              <p className="amount wide mt-4 text-[clamp(28px,9vw,var(--fs-display-m))] leading-tight font-semibold">{money(current.saved)}</p>
              <p className="pb-3.5 text-[13px] text-[var(--text-secondary)]">
                saved of {money(current.target)} · {Math.floor(progress(current) * 100)}%
              </p>
              <GoalBar share={progress(current)} />
              <dl className="mt-3.5 grid grid-cols-2 gap-3">
                {(
                  [
                    ['Needed each month', pace.needed],
                    ['Your average', pace.average],
                  ] as const
                ).map(([label, amount]) => (
                  <div key={label} className="rounded-xl bg-[var(--bg-raised)] px-3 py-2.5">
                    <dt className="text-xs text-[var(--text-secondary)]">{label}</dt>
                    <dd className="amount font-semibold">{amount === null ? '—' : money(amount)}</dd>
                  </div>
                ))}
              </dl>
              <Note goal={current} pace={pace} month={month} />
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button type="button" className="btn btn-primary" onClick={() => setSheet('add')}>
                  <Plus aria-hidden size={18} />
                  Add money
                </button>
                <button type="button" className="btn" onClick={() => setSheet('edit')}>
                  Edit goal
                </button>
              </div>
            </section>

            {added?.goalId === current.id && (
              <p role="status" className="card flex items-center justify-between gap-3 !bg-ink !py-2 text-white">
                <span>Added {money(added.amount)}</span>
                <button type="button" className="min-h-11 cursor-pointer underline" disabled={undo.isPending} onClick={() => undo.mutate(added, { onSuccess: () => setAdded(null) })}>
                  Undo
                </button>
              </p>
            )}
          </div>
          <div className="grid min-w-0 content-start gap-3">
            <section className="card">
              <div className="card-h">
                <h2>Saved each month</h2>
                {pace.needed !== null && <span>Target {money(pace.needed)}</span>}
              </div>
              <SavedChart bars={bars} needed={pace.needed} />
            </section>

            {goals.data
              .filter((g) => g.id !== current.id)
              .map((g) => (
                <button key={g.id} type="button" className="card grid cursor-pointer grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 text-left" onClick={() => setChosen(g.id)}>
                  <span className="badge-icon !size-11">
                    <Target aria-hidden size={18} strokeWidth={1.5} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{g.name}</span>
                    <span className="block truncate text-xs text-[var(--text-secondary)]">
                      {money(g.saved)} of {money(g.target)} · {g.due ? monthTitle(g.due) : 'no date'}
                    </span>
                  </span>
                  <span className="wide text-lg font-semibold">{Math.floor(progress(g) * 100)}%</span>
                  <span className="col-span-3 h-1.5 overflow-hidden rounded-full bg-[var(--bg-raised)]">
                    <span className="block h-full bg-ink" style={{ width: `${progress(g) * 100}%` }} />
                  </span>
                </button>
              ))}
          </div>
        </div>
      )}

      {sheet === 'new' && <GoalForm onClose={() => setSheet('')} />}
      {sheet === 'edit' && current && <GoalForm goal={current} onClose={() => setSheet('')} />}
      {sheet === 'add' && current && pace && <DepositForm goal={current} needed={pace.needed} onClose={() => setSheet('')} onAdded={(d) => setAdded({ goalId: current.id, ...d })} />}
    </div>
  )
}
