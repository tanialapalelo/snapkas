import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { listCategories, listTransactions, type Transaction } from '../../lib/api'
import { addDays, monthTitle, today } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { LoadFailed } from '../../ui/LoadFailed'
import { useHabits } from '../add/useHabits'
import { GoalBar } from '../goals/GoalBar'
import { paceOf, progress } from '../goals/pace'
import { useGoals } from '../goals/useGoals'
import { Upcoming } from '../repeats/Upcoming'
import { useUpcoming } from '../repeats/useRepeats'
import { usePhotoQueue } from '../review/usePhotoQueue'
import { usualValues } from '../transactions/entry'
import { TransactionList } from '../transactions/TransactionList'
import { CatchUp } from './CatchUp'
import { useMonthNow } from './useMonthNow'
import { WeekCard } from './WeekCard'

/** How far back Home looks for the last entries. */
const LOOK_BACK_DAYS = 30
/** Enough to recognise the last days, not a second Activity. */
const ENOUGH_ROWS = 8

/** The newest entries in whole days, so each day agrees with its total. */
function lastDays(all: Transaction[]): Transaction[] {
  const cut = all[ENOUGH_ROWS - 1]?.date
  return cut ? all.filter((t) => t.date >= cut) : all
}

/** The usual things, one tap away from the line that saves them. */
function Again() {
  const { often } = useHabits()
  const { money } = useMoney()
  if (often.length === 0) return null
  return (
    <section aria-label="Again" className="part">
      <h2>Again</h2>
      <div className="scroller">
        {often.map((usual) => (
          <Link key={`${usual.type}-${usual.merchant}`} to="/me/add" state={{ again: usualValues(usual) }} className="chip">
            <span className="max-w-48 truncate">{usual.merchant}</span>
            <span className="amount font-normal">{money(usual.amount)}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}

function FirstGoal() {
  const goals = useGoals()
  const { money } = useMoney()
  const month = today().slice(0, 7)
  const goal = goals.data?.[0]
  if (!goals.data) return null
  if (!goal) {
    return (
      <Link to="/me/goals" className="part gap-1!">
        <h2>Saving for something?</h2>
        <span className="text-soft underline underline-offset-3">Name it, and see what to put away each month.</span>
      </Link>
    )
  }
  return (
    <Link to="/me/goals" className="part">
      <span className="part-h">
        <h2 className="truncate">{goal.name}</h2>
        <span>{Math.floor(progress(goal) * 100)}%</span>
      </span>
      <GoalBar share={progress(goal)} />
      <span className="text-soft">
        {money(goal.saved)} saved of {money(goal.target)}
        {goal.due && `, by ${monthTitle(goal.due)}`}.{paceOf(goal, month).late && ' At your average so far it takes longer.'}
      </span>
    </Link>
  )
}

/** Now: what waits for an answer, what is usual, and the last days. */
export function HomeScreen() {
  const now = today()
  const { cards } = usePhotoQueue()
  const { month } = useMonthNow()
  const upcoming = useUpcoming()
  const range = { from: addDays(now, -LOOK_BACK_DAYS), to: now }
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const recent = useQuery({ queryKey: ['transactions', range], queryFn: () => listTransactions(range) })
  const queries = [categories, recent]
  const failed = queries.some((q) => q.isError && !q.data)

  return (
    <div className="screen pt-5">
      <h1 className="sr-only">Home</h1>
      <div className="home">
        <div className="part gap-6!">
          {cards.length > 0 && (
            <Link to="/me/check" className="btn btn-primary btn-main">
              {cards.length} {cards.length === 1 ? 'photo' : 'photos'} waiting to be checked
            </Link>
          )}
          <CatchUp />
          {upcoming.data && <Upcoming upcoming={upcoming.data} />}
          <Again />
        </div>
        <div className="days-all part gap-4!">
          {failed ? (
            <LoadFailed onRetry={() => queries.forEach((q) => void q.refetch())} />
          ) : !categories.data || !recent.data ? (
            <p className="text-muted">Loading…</p>
          ) : (
            <>
              <TransactionList transactions={lastDays(recent.data.transactions)} categories={categories.data} dayTotals={recent.data.dayTotals} sideBySide />
              {recent.data.transactions.length > 0 && (
                <Link to="/me/activity" className="btn justify-self-start">
                  All entries
                </Link>
              )}
            </>
          )}
        </div>
        <div className="part gap-7!">
          {categories.data && <WeekCard categories={categories.data} daily={month?.daily ?? undefined} />}
          <FirstGoal />
        </div>
      </div>
    </div>
  )
}
