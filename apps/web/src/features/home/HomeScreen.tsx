import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, CircleCheck, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { getStats, listCategories, listTransactions } from '../../lib/api'
import { addMonths, dayLabel, dayOfMonth, daysInMonth, isLastDay, monthName, monthRange, monthTitle, today, weekday } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { CategoryIcon } from '../../ui/categoryIcon'
import { LoadFailed } from '../../ui/LoadFailed'
import { EyeButton, Header } from '../../ui/Screen'
import { GoalBar } from '../goals/GoalBar'
import { paceOf, progress, reservedFor } from '../goals/pace'
import { useGoals } from '../goals/useGoals'
import { Upcoming } from '../repeats/Upcoming'
import { useUpcoming } from '../repeats/useRepeats'
import { usePhotoQueue } from '../review/usePhotoQueue'
import { TransactionList } from '../transactions/TransactionList'
import { CatchUp } from './CatchUp'
import { WeekCard } from './WeekCard'
import { BarChart, type Series } from './BarChart'
import { barsOf, overview, rangeOf, sum, type Overview, type Period } from './periods'

const RECENT = 6
const periods: Period[] = ['day', 'week', 'month', 'year']

/** The days of one month, to jump to one of them. */
function DateStrip({ date, selected, incomeDays, onPick }: { date: string; selected: boolean; incomeDays: Set<string>; onPick: (date: string) => void }) {
  const month = date.slice(0, 7)
  const strip = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const box = strip.current
    const chosen = box?.querySelector<HTMLElement>('[data-current]')
    if (box && chosen) box.scrollLeft = chosen.offsetLeft - box.clientWidth / 2 + chosen.clientWidth / 2
  }, [date])

  return (
    <div ref={strip} className="scroller relative">
      {Array.from({ length: daysInMonth(month) }, (_, i) => {
        const day = `${month}-${String(i + 1).padStart(2, '0')}`
        const pressed = selected && day === date
        return (
          <button
            key={day}
            type="button"
            data-current={day === date || undefined}
            aria-label={dayLabel(day)}
            aria-pressed={pressed}
            disabled={day > today()}
            onClick={() => onPick(day)}
            className={`flex h-13 w-10 flex-none cursor-pointer lg:w-auto lg:min-w-7 lg:flex-1 flex-col items-center justify-center rounded-xl border font-medium disabled:opacity-45 ${pressed ? 'border-ink bg-ink text-white' : 'border-[var(--border-hairline)] bg-surface'}`}
          >
            <small className="text-[11px] font-normal opacity-60">{'MTWTFSS'[weekday(day)]}</small>
            {dayOfMonth(day)}
            <span className={`size-1 rounded-full ${incomeDays.has(day) ? 'bg-[var(--money-in)]' : ''}`} />
          </button>
        )
      })}
    </div>
  )
}

function Advice({ view, goal }: { view: Overview; goal?: string }) {
  const { money } = useMoney()
  const { advice } = view
  const lastDay = isLastDay(today())
  if (advice.kind === 'daily') {
    return advice.amount > 0 ? (
      <>
        Spend up to <b className="amount">{money(advice.amount)}</b> {lastDay ? 'today, the last day of the month' : 'a day until the month ends'}{goal ? ` to keep ${goal} on time` : ''}.
      </>
    ) : (
      <>{goal ? `Nothing is left to spend if you want to keep ${goal} on time.` : "This month's room is used up. Try to spend nothing more."}</>
    )
  }
  if (advice.kind === 'within') return <>Within the room of {money(advice.room)}.</>
  if (advice.kind === 'over') return <>Over the room of {money(advice.room)}. Ease off for a few days.</>
  if (advice.kind === 'kept') return <>You kept {Math.round(advice.share * 100)}% of what came in.</>
  return <>Add this month's income to see how much room you have.</>
}

export function HomeScreen() {
  const now = today()
  const [period, setPeriod] = useState<Period>('month')
  const [chosen, setChosen] = useState('')
  const date = chosen || now
  const [wanted, setSeries] = useState<Series>({ spent: true, income: false })
  // A year is read against its income, so it starts with both.
  const series = period === 'year' ? { spent: true, income: true } : wanted
  const { money } = useMoney()
  const { cards } = usePhotoQueue()

  const range = rangeOf(period, date)
  const month = monthRange(date.slice(0, 7))
  const stats = (r: { from: string; to: string }) => ({
    queryKey: ['stats', r.from, r.to],
    queryFn: () => getStats(r.from, r.to),
    placeholderData: keepPreviousData,
  })
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const inMonth = useQuery(stats(month))
  const inRange = useQuery(stats(range))
  // The day view lists one day; the others list their whole range.
  const shown = period === 'day' ? { from: date, to: date } : range
  const recent = useQuery({ queryKey: ['transactions', shown], queryFn: () => listTransactions(shown), placeholderData: keepPreviousData })

  const goals = useGoals()
  const upcoming = useUpcoming()
  const queries = [categories, inMonth, inRange, recent]
  if (!categories.data || !inMonth.data || !inRange.data || !recent.data) {
    return <div className="screen">{queries.some((q) => q.isError) ? <LoadFailed onRetry={() => queries.forEach((q) => void q.refetch())} /> : <p className="text-muted">Loading…</p>}</div>
  }

  const days = inRange.data.days
  const totals = sum(period === 'day' ? days.filter((d) => d.date === date) : days)
  const monthTotals = sum(inMonth.data.days)
  // Goals that fail to load must not take the numbers away.
  const reserved = reservedFor(goals.data ?? [], date.slice(0, 7))
  const goal = goals.data?.[0]
  // The advice names a goal that still asks for money, not a finished one.
  const asking = goals.data?.find((g) => paceOf(g, date.slice(0, 7)).needed)
  const view = overview({ period, date, now, range: totals, month: monthTotals, reserved, toPay: upcoming.data?.toPay })
  const bars = barsOf(period, date, days, now)
  const dailyRoom = period === 'year' ? 0 : Math.floor(Math.max(0, monthTotals.income - reserved) / daysInMonth(date.slice(0, 7)) / 1000) * 1000
  const categoryOf = new Map(categories.data.map((c) => [c.id, c]))
  const categoryTotals = period === 'day' ? inMonth.data.categories : inRange.data.categories
  const largest = categoryTotals[0]?.amount ?? 0
  const spentInCategories = categoryTotals.reduce((total, c) => total + c.amount, 0)
  const step = (by: number) => {
    const month = addMonths(date.slice(0, 7), period === 'year' ? by * 12 : by)
    setChosen(`${month > now.slice(0, 7) ? now.slice(0, 7) : month}-01`)
  }
  const pick = (key: string) => {
    if (key.length === 7) {
      setChosen(`${key}-01`)
      setPeriod('month')
    } else {
      setChosen(key)
      setPeriod('day')
    }
  }
  const unit = view.runway?.unit === 'year' ? 'year' : (view.runway?.unit ?? 'month')

  return (
    <div className="screen">
      <div className="toolbar">
        <Header title={view.title}>
          <button type="button" className="iconbtn" aria-label={period === 'year' ? 'Previous year' : 'Previous month'} onClick={() => step(-1)}>
            <ChevronLeft aria-hidden size={18} />
          </button>
          <button
            type="button"
            className="iconbtn"
            aria-label={period === 'year' ? 'Next year' : 'Next month'}
            disabled={period === 'year' ? date.slice(0, 4) >= now.slice(0, 4) : date.slice(0, 7) >= now.slice(0, 7)}
            onClick={() => step(1)}
          >
            <ChevronRight aria-hidden size={18} />
          </button>
          <EyeButton />
        </Header>
        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Period">
          {periods.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className={`h-9 cursor-pointer rounded-xl border font-medium capitalize ${period === p ? 'border-accent bg-accent' : 'border-[var(--border-hairline)] bg-surface text-[var(--text-secondary)]'}`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>
      {period !== 'year' && <DateStrip date={date} selected={period === 'day'} incomeDays={new Set(inMonth.data.days.filter((d) => d.income > 0).map((d) => d.date))} onPick={pick} />}

      {cards.length > 0 && (
        <Link to="/me/check" className="card bg-[var(--accent-tint)] font-medium underline">
          {cards.length} {cards.length === 1 ? 'photo' : 'photos'} waiting to be checked
        </Link>
      )}

      <CatchUp />
      {upcoming.data && <Upcoming upcoming={upcoming.data} />}

      <div className="columns columns-3">
        <div className="grid min-w-0 content-start gap-3">
          <section aria-label="Summary" className="grid gap-3">
            <div className="flex items-center justify-between text-[13px] text-[var(--text-secondary)]">
              <span>{view.label}</span>
              {view.runway && (
                <span className={`flex items-center gap-1.5 font-medium ${view.careful ? 'text-[var(--accent-text)]' : 'text-money-in'}`}>
                  {view.careful ? <TriangleAlert aria-hidden size={16} /> : <CircleCheck aria-hidden size={16} />}
                  {view.careful ? 'Careful' : 'On track'}
                </span>
              )}
            </div>
            <p className={`amount wide text-[clamp(32px,11vw,var(--fs-display-xl))] leading-none font-semibold ${view.headline < 0 ? 'text-error' : ''}`}>{money(view.headline)}</p>
            <div className="card">
              {view.runway && (
                <>
                  <div className="flex justify-between gap-3 pb-3 text-[13px] text-[var(--text-secondary)]">
                    <span>Room used</span>
                    <span className="text-right">
                      {Math.round(view.runway.used * 100)}% used · {Math.round(view.runway.passed * 100)}% of {unit} gone
                    </span>
                  </div>
                  <div className="relative mb-7 h-3 rounded-md bg-[var(--bg-raised)]">
                    <span className="absolute inset-y-0 left-0 rounded-md bg-ink" style={{ width: `${Math.min(100, view.runway.used * 100)}%` }} />
                    <span className="absolute -inset-y-1.5 w-0.5 bg-[var(--accent-text)]" style={{ left: `${Math.min(99.5, view.runway.passed * 100)}%` }}>
                      <span className="absolute top-7 left-1/2 -translate-x-1/2 text-[11px] font-medium text-[var(--accent-text)]">{period === 'month' ? 'Today' : ''}</span>
                    </span>
                  </div>
                </>
              )}
              <p className="text-sm">
                <Advice view={view} goal={asking?.name} />
              </p>
              {!!view.toPay && <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">{money(view.toPay)} is still to be paid.</p>}
              {!!view.setAside && <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">{money(view.setAside)} is set aside for your goals.</p>}
            </div>
            <dl className="grid grid-cols-2 gap-2">
              <div className="card !px-3.5 !py-3">
                <dt className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <ArrowUpRight aria-hidden size={14} className="text-[var(--money-out)]" />
                  Spent
                </dt>
                <dd className="amount mt-1 text-lg font-semibold">{money(totals.spent)}</dd>
              </div>
              <div className="card !px-3.5 !py-3">
                <dt className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <ArrowDownLeft aria-hidden size={14} className="text-[var(--money-in)]" />
                  Income
                </dt>
                <dd className="amount mt-1 text-lg font-semibold">{money(totals.income)}</dd>
              </div>
            </dl>
          </section>

          <section className="card">
            <div className="card-h !items-center">
              <h2>{period === 'year' ? 'Each month' : period === 'day' ? 'That week' : 'Spent each day'}</h2>
              <div className="flex gap-1.5">
                {(['spent', 'income'] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    className="chip !h-8 !border-[var(--border-hairline)] !bg-surface !px-3 !text-[var(--text-secondary)] aria-[pressed=false]:opacity-50"
                    aria-pressed={series[key]}
                    disabled={period === 'year'}
                    // At least one series stays on.
                    onClick={() => setSeries(series[key] && !series[key === 'spent' ? 'income' : 'spent'] ? series : { ...series, [key]: !series[key] })}
                  >
                    <span className={`size-2.5 rounded-xs ${key === 'spent' ? 'bg-[var(--money-out)]' : 'bg-[var(--money-in)]'}`} />
                    {key === 'spent' ? 'Spent' : 'Income'}
                  </button>
                ))}
              </div>
            </div>
            <BarChart
              bars={bars}
              series={series}
              room={dailyRoom}
              selected={period === 'year' ? date.slice(0, 7) : date}
              label={`${view.title} by ${period === 'year' ? 'month' : 'day'}`}
              onPick={pick}
              keyboard={period === 'year'}
            />
          </section>
        </div>

        <div className="grid min-w-0 content-start gap-3">
          {goals.data?.length === 0 && (
            <Link to="/me/goals" className="card grid gap-1">
              <b>Saving for something?</b>
              <span className="text-[13px] text-[var(--text-secondary)]">Name it, and see what to put away each month.</span>
            </Link>
          )}
          {goal && (
            <Link to="/me/goals" className="card grid gap-3">
              <span className="flex items-center justify-between gap-3">
                <b className="truncate">{goal.name}</b>
                <span className="wide text-xl font-semibold">{Math.floor(progress(goal) * 100)}%</span>
              </span>
              <GoalBar share={progress(goal)} />
              <span className="text-[13px] text-[var(--text-secondary)]">
                {money(goal.saved)} saved of {money(goal.target)}
                {goal.due && `, by ${monthTitle(goal.due)}`}.
                {paceOf(goal, now.slice(0, 7)).late && <strong className="block font-medium text-[var(--accent-text)]">Behind at your average so far.</strong>}
              </span>
            </Link>
          )}
          {period === 'month' && date.slice(0, 7) === now.slice(0, 7) && <WeekCard categories={categories.data} daily={view.advice.kind === 'daily' ? view.advice.amount : undefined} />}
          <section className="card">
            <div className="card-h">
              <h2>Top categories</h2>
              <span>{period === 'day' ? monthName(date.slice(0, 7)) : view.title}</span>
            </div>
            {categoryTotals.length === 0 && <p className="text-sm text-muted">Nothing spent yet.</p>}
            <ul className="grid gap-3">
              {categoryTotals.slice(0, 4).map(({ categoryId, amount }, i) => (
                <li key={categoryId} className="grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
                  <span className="badge-icon row-span-2 !size-8">
                    <CategoryIcon emoji={categoryOf.get(categoryId)?.emoji} />
                  </span>
                  <span className="truncate">
                    {categoryOf.get(categoryId)?.name} <span className="text-xs text-muted">{Math.round((amount / spentInCategories) * 100)}%</span>
                  </span>
                  <span className="amount font-medium">{money(amount)}</span>
                  <span className="col-span-2 h-1 overflow-hidden rounded-full bg-[var(--bg-raised)]">
                    <span className={`block h-full rounded-full ${i === 0 ? 'bg-ink' : 'bg-[#14141540]'}`} style={{ width: `${(amount / largest) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="grid min-w-0 content-start gap-3">
          <section className="grid min-w-0 gap-3">
            <div className="card-h !mb-0">
              <h2>Recent</h2>
              <Link to={`/me/activity?month=${date.slice(0, 7)}`} className="underline">
                See all
              </Link>
            </div>
            <TransactionList transactions={recent.data.transactions.slice(0, RECENT)} categories={categories.data} dayTotals={recent.data.dayTotals} />
          </section>
        </div>
      </div>
    </div>
  )
}
