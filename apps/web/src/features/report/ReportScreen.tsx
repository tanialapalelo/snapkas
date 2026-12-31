import { useQuery } from '@tanstack/react-query'
import { Share2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { getStats, listCategories, type Stats } from '../../lib/api'
import { addDays, addMonths, dayOfMonth, daysInMonth, monthName, monthRange, monthTitle, shortDate, today } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { Tile } from '../../ui/categoryIcon'
import { LoadFailed } from '../../ui/LoadFailed'
import { EyeButton, Header, Stepper } from '../../ui/Screen'
import { BigNumber } from '../home/MonthPanel'
import { reservedFor } from '../goals/pace'
import { useGoals } from '../goals/useGoals'
import { BarChart } from '../home/BarChart'
import { dayBars, monthBars, rangeOf, roundDown, sum, type Period } from '../home/periods'
import { before as beforeThat, change, cumulative, inWords, percent } from './compare'
import { CumulativeChart } from './CumulativeChart'
import { Summary } from './Summary'

const statsQuery = (range: { from: string; to: string }) => ({
  queryKey: ['stats', range.from, range.to],
  queryFn: () => getStats(range.from, range.to),
})

/** Uses the phone's share sheet, or the clipboard where there is none. */
function ShareButton({ text }: { text: string }) {
  const [note, setNote] = useState('')
  async function share() {
    try {
      if (navigator.share) return await navigator.share({ text })
      await navigator.clipboard.writeText(text)
      setNote('Copied')
    } catch (failure) {
      // Closing the share sheet is not a failure. A phone on plain HTTP has
      // neither a share sheet nor a clipboard, so show the text to select.
      if (!(failure instanceof Error && failure.name === 'AbortError')) setNote(text)
    }
  }
  return (
    <>
      {note && (
        <span role="status" className="min-w-0 text-label select-all">
          {note}
        </span>
      )}
      <button type="button" className="iconbtn" aria-label="Share report" onClick={() => void share()}>
        <Share2 aria-hidden size={20} />
      </button>
    </>
  )
}

/** With limits, a category that has one shows how much of it is used. */
function Categories({ now, before, than, limits }: { now: Stats; before: Stats; than: string; limits: boolean }) {
  const { money } = useMoney()
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const categoryOf = new Map(categories.data?.map((c) => [c.id, c]))
  const earlier = new Map(before.categories.map((c) => [c.categoryId, c.amount]))
  const total = now.categories.reduce((all, c) => all + c.amount, 0)
  const largest = now.categories[0]?.amount ?? 0
  if (total === 0) return null

  return (
    <section className="part">
      <div className="part-h">
        <h2>By category</h2>
        <span>vs {than}</span>
      </div>
      <ul>
        {now.categories.map((c) => {
          const category = categoryOf.get(c.categoryId)
          const limit = limits ? (category?.limit ?? 0) : 0
          const moved = change(c.amount, earlier.get(c.categoryId) ?? 0)
          return (
            <li key={c.categoryId} className="entry">
              <Tile emoji={category?.emoji} />
              <span className="min-w-0 flex-1">
                <span className="flex justify-between gap-3">
                  <span className="entry-name">{category?.name}</span>
                  <span className="entry-amount amount">{money(c.amount)}</span>
                </span>
                {/* With a limit the bar shows how much of it is used, without one how large it is beside the largest. */}
                <span className="my-1.5 block h-2 overflow-hidden rounded-full bg-raised">
                  <span className={`block h-full rounded-full ${limit > 0 ? 'bg-accent' : 'bg-ink'}`} style={{ width: `${Math.min(100, (c.amount / (limit || largest)) * 100)}%` }} />
                </span>
                <span className="flex justify-between gap-3 text-label text-muted">
                  <span>{limit > 0 ? (c.amount <= limit ? `${money(limit - c.amount)} left of ${money(limit)}` : `${money(c.amount - limit)} over ${money(limit)}`) : `${Math.round((c.amount / total) * 100)}% of all`}</span>
                  <span className="flex-none">{moved === null ? 'new' : percent(moved)}</span>
                </span>
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** A colour of a chart and what it stands for. */
const Key = ({ className, children }: { className: string; children: string }) => (
  <span className="flex items-center gap-1.5">
    <i className={className} />
    {children}
  </span>
)

/** What each day or month took. A tap on one says it in words. */
function Spending({ period, date, stats }: { period: Period; date: string; stats: Stats }) {
  const now = today()
  const { money } = useMoney()
  const goals = useGoals()
  const [chosen, setChosen] = useState('')
  const month = date.slice(0, 7)
  const range = rangeOf(period, date)
  const bars = period === 'year' ? monthBars(date.slice(0, 4), stats.days, now) : dayBars(range, stats.days, now)
  const bar = bars.find((b) => b.key === chosen)
  // The same amount every day, out of what came in less what the goals need.
  const even = period === 'month' ? roundDown(Math.max(0, sum(stats.days).income - reservedFor(goals.data ?? [], month)) / daysInMonth(month)) : 0

  return (
    <section className="part">
      <div className="part-h">
        <h2>{period === 'year' ? 'Each month' : 'Each day'}</h2>
        {period === 'year' ? <span>Income above, spent below</span> : even > 0 && <span className="text-label">Line: {money(even)} a day</span>}
      </div>
      <BarChart bars={bars} series={{ spent: true, income: period === 'year' }} room={even} selected={chosen} label={`Spent each ${period === 'year' ? 'month' : 'day'}`} onPick={setChosen} />
      <p aria-live="polite" className="min-h-6">
        {bar ? (
          <>
            {bar.name}: <b className="amount">{money(bar.spent)}</b> spent{bar.income > 0 && <>, <b className="amount">{money(bar.income)}</b> came in</>}.{' '}
            <Link to={`/me/activity?month=${bar.key.slice(0, 7)}`} className="underline underline-offset-3">
              See the entries
            </Link>
          </>
        ) : (
          <span className="text-muted">Tap a {period === 'year' ? 'month' : 'day'} to read it.</span>
        )}
      </p>
    </section>
  )
}

/** The month added up day by day, against the month before. */
function AddingUp({ month, stats }: { month: string; stats: Stats }) {
  const now = today()
  const goals = useGoals()
  const earlier = addMonths(month, -1)
  const before = useQuery(statsQuery(monthRange(earlier)))
  if (!before.data) return null
  const income = sum(stats.days).income
  return (
    <section className="part">
      <h2>Adding up</h2>
      <CumulativeChart
        now={{ name: monthName(month), totals: cumulative(stats.days, month === now.slice(0, 7) ? dayOfMonth(now) : daysInMonth(month)) }}
        before={{ name: monthName(earlier), totals: cumulative(before.data.days, daysInMonth(earlier)) }}
        room={Math.max(0, income - reservedFor(goals.data ?? [], month))}
        days={daysInMonth(month)}
      />
      <p className="flex flex-wrap gap-4 text-label text-soft">
        <Key className="h-1 w-4 rounded-full bg-ink">{monthName(month)}</Key>
        <Key className="h-1 w-4 rounded-full bg-[var(--chart-neutral)]">{monthName(earlier)}</Key>
        {income > 0 && <Key className="w-4 border-t-2 border-dashed border-hint">What came in, spread evenly</Key>}
      </p>
    </section>
  )
}

const step: Record<Period, (date: string, by: number) => string> = {
  week: (date, by) => addDays(date, by * 7),
  month: (date, by) => `${addMonths(date.slice(0, 7), by)}-01`,
  year: (date, by) => `${Number(date.slice(0, 4)) + by}-01-01`,
}

function titleOf(period: Period, date: string): string {
  if (period === 'year') return date.slice(0, 4)
  if (period === 'month') return monthTitle(date.slice(0, 7))
  const { from, to } = rangeOf('week', date)
  return `${shortDate(from)} – ${shortDate(to)}`
}

/** Then: how a week, a month or a year was. */
export function ReportScreen() {
  const now = today()
  const [period, setPeriod] = useState<Period>('month')
  /** A date in the time shown; empty follows today. */
  const [chosen, setChosen] = useState('')
  const date = chosen || now
  const { money } = useMoney()

  const range = rangeOf(period, date)
  const current = now >= range.from && now <= range.to
  const earlier = beforeThat(period, date, now)
  // An entry dated ahead does not count as spent yet.
  const stats = useQuery(statsQuery({ from: range.from, to: current ? now : range.to }))
  const before = useQuery(statsQuery(earlier))

  const title = titleOf(period, date)
  const totals = sum(stats.data?.days ?? [])
  const over = totals.income - totals.spent
  // This month's own "left" is on Home, where rent and goals are taken off too.
  const kept = current && period !== 'year' ? '' : over >= 0 ? `, and ${money(over)} of it was kept` : `, ${money(-over)} less than was spent`
  const moved = before.data ? change(totals.spent, sum(before.data.days).spent) : null
  const when = { week: current ? 'this week so far' : `in the week of ${shortDate(range.from)}`, month: `in ${monthName(range.from.slice(0, 7))}${current ? ' so far' : ''}`, year: `in ${title}` }[period]

  function show(next: Period, at: string) {
    setPeriod(next)
    setChosen(rangeOf(next, at).from === rangeOf(next, now).from ? '' : at)
  }

  return (
    <div className="screen">
      <Header title="Report" below={<Stepper title={title} unit={period} later={!current} onStep={(by) => show(period, step[period](date, by))} />}>
        <ShareButton text={`Snapkas, ${title}: spent ${money(totals.spent)}, income ${money(totals.income)}.`} />
        <EyeButton />
      </Header>
      <div className="segmented lg:w-96" role="group" aria-label="Report period">
        {(['week', 'month', 'year'] as const).map((p) => (
          <button key={p} type="button" className="capitalize" aria-pressed={period === p} onClick={() => show(p, date)}>
            {p}
          </button>
        ))}
      </div>
      {!stats.data || !before.data ? (
        stats.isError || before.isError ? (
          <LoadFailed onRetry={() => [stats, before].forEach((q) => void q.refetch())} />
        ) : (
          <p className="text-muted">Loading…</p>
        )
      ) : (
        <div className="columns">
          <div className="part gap-8!">
            <section aria-label="Total" className="part gap-1!">
              <p className="text-row font-medium">Spent {when}</p>
              <BigNumber amount={totals.spent} />
              <p className="mt-1 text-soft">
                {[
                  moved !== null && `${inWords(moved)} ${earlier.name}.`,
                  totals.income > 0 && `${money(totals.income)} came in${kept}.`,
                ]
                  .filter(Boolean)
                  .join(' ')}
              </p>
            </section>
            <Spending key={`${period}${range.from}`} period={period} date={date} stats={stats.data} />
            {period === 'month' && <AddingUp month={range.from.slice(0, 7)} stats={stats.data} />}
          </div>
          <div className="part gap-8!">
            <Categories now={stats.data} before={before.data} than={earlier.name} limits={period === 'month'} />
            {period !== 'week' && current && <Summary key={period} period={period} />}
          </div>
        </div>
      )}
    </div>
  )
}
