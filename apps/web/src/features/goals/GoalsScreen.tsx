import { useState } from 'react'
import type { Goal } from '../../lib/api'
import { addMonths, monthName, monthTitle, today } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { LoadFailed } from '../../ui/LoadFailed'
import { EyeButton, Header } from '../../ui/Screen'
import { BigNumber } from '../home/MonthPanel'
import { GoalBar } from './GoalBar'
import { DepositForm, GoalForm } from './GoalForms'
import { paceOf, progress, type Pace } from './pace'
import { SavedChart } from './SavedChart'
import { useGoalChanges, useGoals } from './useGoals'

function Note({ goal, pace, month }: { goal: Goal; pace: Pace; month: string }) {
  const { money } = useMoney()
  let text: string
  if (pace.done) text = 'Reached.'
  else if (pace.late && pace.finish) {
    text = `${monthName(month)} has ${money(pace.thisMonth)} so far. At your average, ${monthTitle(goal.due)} becomes ${monthTitle(pace.finish)}.`
  } else if (goal.due && goal.due < month) text = `${monthTitle(goal.due)} has passed. Pick a new month under Edit goal.`
  else if (goal.due) text = `On schedule for ${monthTitle(goal.due)}.`
  else text = 'Set a month to see what to put in each month.'
  return <p>{text}</p>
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
        {current && (
          <button type="button" className="btn btn-small lg:bg-raised!" onClick={() => setSheet('new')}>
            New goal
          </button>
        )}
        <EyeButton />
      </Header>

      {!current || !pace || !bars ? (
        <div className="part max-w-md justify-items-start gap-5!">
          <p className="text-row">Name something you are saving for, and see what it needs each month.</p>
          <button type="button" className="btn btn-primary btn-main" onClick={() => setSheet('new')}>
            Create your first goal
          </button>
        </div>
      ) : (
        <div className="columns">
          <section className="part gap-4!" aria-label={current.name}>
            <div className="part-h">
              <h2 className="min-w-0 break-words">{current.name}</h2>
              <span>{current.due ? `By ${monthTitle(current.due)}` : 'No date'}</span>
            </div>
            <div>
              <BigNumber amount={current.saved} />
              <p className="font-medium">
                saved of {money(current.target)}, {Math.floor(progress(current) * 100)}%
              </p>
            </div>
            <GoalBar share={progress(current)} />
            <dl>
              {(
                [
                  ['Needed each month', pace.needed],
                  ['Your average', pace.average],
                ] as const
              ).map(([label, amount]) => (
                <div key={label} className="flex justify-between gap-3 border-b border-line py-3">
                  <dt>{label}</dt>
                  <dd className="amount font-bold">{amount === null ? 'Not known yet' : money(amount)}</dd>
                </div>
              ))}
            </dl>
            <Note goal={current} pace={pace} month={month} />
            {added?.goalId === current.id && (
              <div className="flex items-center gap-3 rounded-full bg-ink py-1 pr-1 pl-5 text-white">
                <p role="status" className="min-w-0 flex-1 truncate text-label font-medium">
                  Added {money(added.amount)}
                </p>
                <button type="button" className="btn btn-small bg-[var(--on-ink)]!" disabled={undo.isPending} onClick={() => undo.mutate(added, { onSuccess: () => setAdded(null) })}>
                  Undo
                </button>
              </div>
            )}
            <div className="flex gap-2">
              <button type="button" className="btn btn-primary btn-main flex-1" onClick={() => setSheet('add')}>
                Add money
              </button>
              <button type="button" className="btn btn-main" onClick={() => setSheet('edit')}>
                Edit goal
              </button>
            </div>
          </section>
          <div className="part gap-8!">
            <section className="part">
              <div className="part-h">
                <h2>Saved each month</h2>
                {pace.needed !== null && <span className="amount">{money(pace.needed)} needed</span>}
              </div>
              <SavedChart bars={bars} needed={pace.needed} />
            </section>

            {goals.data.length > 1 && (
              <section className="part gap-1!">
                <h2>Other goals</h2>
                {goals.data
                  .filter((g) => g.id !== current.id)
                  .map((g) => (
                    <button key={g.id} type="button" className="entry cursor-pointer" onClick={() => setChosen(g.id)}>
                      <span className="min-w-0 flex-1">
                        <span className="flex justify-between gap-3">
                          <span className="entry-name">{g.name}</span>
                          <span className="entry-amount">{Math.floor(progress(g) * 100)}%</span>
                        </span>
                        <span className="my-1.5 block h-2 overflow-hidden rounded-full bg-raised">
                          <span className="block h-full rounded-full bg-ink" style={{ width: `${progress(g) * 100}%` }} />
                        </span>
                        <span className="entry-meta">
                          {money(g.saved)} of {money(g.target)}, {g.due ? `by ${monthTitle(g.due)}` : 'no date'}
                        </span>
                      </span>
                    </button>
                  ))}
              </section>
            )}
          </div>
        </div>
      )}

      {sheet === 'new' && <GoalForm onClose={() => setSheet('')} />}
      {sheet === 'edit' && current && <GoalForm goal={current} onClose={() => setSheet('')} />}
      {sheet === 'add' && current && pace && <DepositForm goal={current} needed={pace.needed} onClose={() => setSheet('')} onAdded={(d) => setAdded({ goalId: current.id, ...d })} />}
    </div>
  )
}
