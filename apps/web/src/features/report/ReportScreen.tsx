import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowDownRight, ArrowUpRight, Share2 } from 'lucide-react'
import { useState } from 'react'
import { getStats, listCategories, type Stats } from '../../lib/api'
import { dayOfMonth, daysInMonth, monthName, monthRange, today } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { LoadFailed } from '../../ui/LoadFailed'
import { Header } from '../../ui/Screen'
import { reservedFor } from '../goals/pace'
import { useGoals } from '../goals/useGoals'
import { BarChart } from '../home/BarChart'
import { barsOf, rangeOf, sum } from '../home/periods'
import { change, cumulative, percent, sameDaysBefore } from './compare'
import { CumulativeChart } from './CumulativeChart'
import { Summary } from './Summary'

const shades = ['var(--chart-cat-1)', 'var(--chart-cat-2)', 'var(--chart-cat-3)', 'var(--chart-cat-4)', 'var(--chart-cat-5)']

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
        <span role="status" className="min-w-0 text-xs text-muted select-all">
          {note}
        </span>
      )}
      <button type="button" className="iconbtn" aria-label="Share report" onClick={() => void share()}>
        <Share2 aria-hidden size={18} strokeWidth={1.5} />
      </button>
    </>
  )
}

function Delta({ share, than }: { share: number; than: string }) {
  const Arrow = share > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className="inline-flex items-center gap-1 justify-self-start rounded-lg bg-[var(--accent-tint)] px-2 py-1 text-[13px] font-medium text-[var(--accent-text)]">
      <Arrow aria-hidden size={14} />
      {percent(share)} vs {than}
    </span>
  )
}

/** With limits, a category that has one shows how much of it is used. */
function Categories({ now, before, than, limits }: { now: Stats; before: Stats; than: string; limits?: boolean }) {
  const { money } = useMoney()
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const categoryOf = new Map(categories.data?.map((c) => [c.id, c]))
  const earlier = new Map(before.categories.map((c) => [c.categoryId, c.amount]))
  const total = now.categories.reduce((all, c) => all + c.amount, 0)
  if (total === 0) return null

  return (
    <section className="card">
      <div className="card-h">
        <h2>By category</h2>
        <span>vs {than}</span>
      </div>
      <div aria-hidden className="mb-3 flex h-3.5 gap-0.5 overflow-hidden rounded-full">
        {now.categories.map((c, i) => (
          <span key={c.categoryId} style={{ width: `${(c.amount / total) * 100}%`, background: shades[i % shades.length] }} />
        ))}
      </div>
      <ul>
        {now.categories.map((c, i) => {
          const limit = limits ? (categoryOf.get(c.categoryId)?.limit ?? 0) : 0
          const moved = change(c.amount, earlier.get(c.categoryId) ?? 0)
          return (
            <li key={c.categoryId} className="grid grid-cols-[10px_minmax(0,1fr)_auto_64px] items-center gap-2.5 border-t border-[var(--border-hairline)] py-2 text-sm">
              <span className="size-2.5 rounded-xs" style={{ background: shades[i % shades.length] }} />
              <span className="truncate">{categoryOf.get(c.categoryId)?.name}</span>
              <span className="amount font-medium">{money(c.amount)}</span>
              <span className={`text-right text-xs ${moved && moved > 0 ? 'text-[var(--accent-text)]' : 'text-muted'}`}>{moved === null ? 'new' : percent(moved)}</span>
              {limit > 0 && <Limit used={c.amount} limit={limit} />}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** How much of a month's limit is used. It only says so: there is no warning anywhere. */
function Limit({ used, limit }: { used: number; limit: number }) {
  const { money } = useMoney()
  return (
    <div className="col-start-2 -col-end-1 grid gap-1 pb-1 text-xs text-[var(--text-secondary)]">
      <span className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-raised)]">
        <span className="block h-full rounded-full bg-ink" style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} />
      </span>
      <span>{used <= limit ? `${money(limit - used)} left of ${money(limit)}` : `${money(used - limit)} over ${money(limit)}`}</span>
    </div>
  )
}

function MonthReport() {
  const now = today()
  const month = now.slice(0, 7)
  const day = dayOfMonth(now)
  const { money } = useMoney()
  const before = sameDaysBefore(month, day)
  const beforeMonth = before.from.slice(0, 7)

  const thisMonth = useQuery(statsQuery(monthRange(month)))
  const lastMonth = useQuery(statsQuery(monthRange(beforeMonth)))
  const lastSoFar = useQuery(statsQuery(before))
  const soFar = useQuery(statsQuery({ from: monthRange(month).from, to: now }))
  const goals = useGoals()

  if (!thisMonth.data || !lastMonth.data || !lastSoFar.data || !soFar.data) {
    const queries = [thisMonth, lastMonth, lastSoFar, soFar]
    return queries.some((q) => q.isError) ? <LoadFailed onRetry={() => queries.forEach((q) => void q.refetch())} /> : <p className="text-muted">Loading…</p>
  }

  const totals = sum(soFar.data.days)
  const moved = change(totals.spent, sum(lastSoFar.data.days).spent)
  const than = `1–${dayOfMonth(before.to)} ${monthName(beforeMonth).slice(0, 3)}`

  return (
    <div className="columns">
      <div className="grid min-w-0 content-start gap-3">
        <div className="grid gap-1.5">
          <p className="text-[13px] text-[var(--text-secondary)]">Spent in {monthName(month)} so far</p>
          <p className="amount wide text-[clamp(30px,10vw,var(--fs-display-l))] leading-tight font-semibold">{money(totals.spent)}</p>
          {moved !== null && <Delta share={moved} than={than} />}
        </div>
        <section className="card">
          <div className="card-h">
            <h2>Adding up</h2>
            <span>Hover or tap a day</span>
          </div>
          <CumulativeChart
            now={{ name: monthName(month), totals: cumulative(thisMonth.data.days, day) }}
            before={{ name: monthName(beforeMonth), totals: cumulative(lastMonth.data.days, daysInMonth(beforeMonth)) }}
            room={Math.max(0, sum(thisMonth.data.days).income - reservedFor(goals.data ?? [], month))}
            days={daysInMonth(month)}
          />
          <p className="mt-2 flex flex-wrap gap-4 text-xs text-[var(--text-secondary)]">
            <span className="flex items-center gap-1.5">
              <i className="size-2.5 rounded-xs bg-ink" />
              {monthName(month)}
            </span>
            <span className="flex items-center gap-1.5">
              <i className="size-2.5 rounded-xs bg-[var(--chart-neutral)]" />
              {monthName(beforeMonth)}
            </span>
            {totals.income > 0 && (
              <span className="flex items-center gap-1.5">
                <i className="w-3 border-t-2 border-dashed border-[var(--accent-text)]" />
                Room
              </span>
            )}
          </p>
        </section>
      </div>
      <div className="grid min-w-0 content-start gap-3">
        <Categories now={soFar.data} before={lastSoFar.data} than={than} limits />
        <Summary period="month" />
      </div>
    </div>
  )
}

function YearReport() {
  const now = today()
  const year = Number(now.slice(0, 4))
  const { money } = useMoney()
  const stats = useQuery(statsQuery({ from: `${year}-01-01`, to: now }))
  const before = useQuery(statsQuery({ from: `${year - 1}-01-01`, to: `${year - 1}${now.slice(4).replace('-02-29', '-02-28')}` }))

  if (!stats.data || !before.data) {
    const queries = [stats, before]
    return queries.some((q) => q.isError) ? <LoadFailed onRetry={() => queries.forEach((q) => void q.refetch())} /> : <p className="text-muted">Loading…</p>
  }

  const totals = sum(stats.data.days)
  const kept = totals.income - totals.spent

  return (
    <div className="columns">
      <div className="grid min-w-0 content-start gap-3">
        <div className="grid gap-1.5">
          <p className="text-[13px] text-[var(--text-secondary)]">Kept in {year}</p>
          <p className={`amount wide text-[clamp(30px,10vw,var(--fs-display-l))] leading-tight font-semibold ${kept < 0 ? 'text-error' : ''}`}>{money(kept)}</p>
          {totals.income > 0 && (
            <span className="inline-flex items-center gap-1 justify-self-start rounded-lg bg-[var(--money-in-tint)] px-2 py-1 text-[13px] font-medium text-money-in">
              <ArrowDownLeft aria-hidden size={14} />
              {Math.round((kept / totals.income) * 100)}% of what came in
            </span>
          )}
        </div>
        <section className="card">
          <div className="card-h">
            <h2>Each month</h2>
            <span>Income above, spent below</span>
          </div>
          <BarChart bars={barsOf('year', now, stats.data.days, now)} series={{ spent: true, income: true }} room={0} selected={now.slice(0, 7)} label={`${year} by month`} onPick={() => {}} />
        </section>
      </div>
      <div className="grid min-w-0 content-start gap-3">
        <Categories now={stats.data} before={before.data} than={`${year - 1}`} />
        <Summary period="year" />
      </div>
    </div>
  )
}

export function ReportScreen() {
  const [period, setPeriod] = useState<'month' | 'year'>('month')
  const now = today()
  const { money } = useMoney()
  const range = rangeOf(period, now)
  const stats = useQuery(statsQuery(range))
  const totals = sum(stats.data?.days ?? [])
  const title = period === 'month' ? `${monthName(now.slice(0, 7))} ${now.slice(0, 4)}` : now.slice(0, 4)

  return (
    <div className="screen">
      <div className="toolbar">
        <Header title="Report">
          <ShareButton text={`Snapkas, ${title}: spent ${money(totals.spent)}, income ${money(totals.income)}.`} />
        </Header>
        <div className="segmented" role="group" aria-label="Report period">
          {(['month', 'year'] as const).map((p) => (
            <button key={p} type="button" className="capitalize" aria-pressed={period === p} onClick={() => setPeriod(p)}>
              {p}
            </button>
          ))}
        </div>
      </div>
      {period === 'month' ? <MonthReport /> : <YearReport />}
    </div>
  )
}
