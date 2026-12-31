import { useQuery } from '@tanstack/react-query'
import { getStats } from '../../lib/api'
import { addDays, dayLabel, isLastDay, today } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { LoadFailed } from '../../ui/LoadFailed'
import { dayBars, type MonthNow } from './periods'
import { useMonthNow } from './useMonthNow'

const DAYS = 7
/** A day this many times above the next one, such as rent, is cut so the others keep their shape. */
const FAR_ABOVE = 3

/** Where the tallest bar ends: above one or two days like that, or at the largest one. */
function topOf(spent: number[]): number {
  const [first, second, third, fourth] = spent.toSorted((a, b) => b - a)
  // Two days left over have no shape to keep.
  if (fourth === 0) return first
  if (second > third * FAR_ABOVE) return third * 1.5
  return first > second * FAR_ABOVE ? second * 1.5 : first
}

/** The widths of the wide letters, so a long number can be made to fit. */
const widthInEms = (text: string) => [...text].reduce((total, letter) => total + (letter === '.' ? 0.36 : 0.74), 1.2)

/** Rupiah set large, with a small Rp. */
export function BigNumber({ amount }: { amount: number }) {
  const { plain } = useMoney()
  const text = plain(Math.abs(amount))
  return (
    <p className="number amount wide">
      <span style={{ ['--ems' as string]: widthInEms(amount < 0 ? `${text}−` : text) }}>
        {amount < 0 && '−'}
        <small>Rp</small> {text}
      </span>
    </p>
  )
}

/** What each of the last seven days took. */
function Week() {
  const { short, money } = useMoney()
  const now = today()
  const range = { from: addDays(now, 1 - DAYS), to: now }
  const stats = useQuery({ queryKey: ['stats', range.from, range.to], queryFn: () => getStats(range.from, range.to) })
  const bars = dayBars(range, stats.data?.days ?? [], now)
  const top = topOf(bars.map((bar) => bar.spent))

  return (
    <div className="week" role="img" aria-label={`Spent in the last seven days: ${bars.map((bar) => `${dayLabel(bar.key)} ${money(bar.spent)}`).join(', ')}`}>
      {bars.map((bar) => (
        <div key={bar.key}>
          <span className="room">
            {bar.spent > 0 && `${short(bar.spent)}${bar.spent > top ? ' ↑' : ''}`}
            <i style={{ height: `${bar.spent > 0 ? Math.max(4, Math.min(1, bar.spent / top) * 82) : 0}%` }} />
          </span>
          {bar.key === now ? <b>Today</b> : bar.label}
        </div>
      ))}
    </div>
  )
}

function sentences({ daily, goal, toPay, toCome, setAside }: MonthNow & { goal?: string }, money: (amount: number) => string) {
  const first =
    daily === null
      ? "Add this month's income to see what is left."
      : daily === 0
        ? goal
          ? `Nothing is left to spend if you want to keep ${goal} on time.`
          : "This month's money is used up."
        : goal
          ? `Spend up to ${money(daily)} a day to keep ${goal} on time.`
          : `${money(daily)} a day is left.`
  return [
    daily !== null && daily > 0 && isLastDay(today()) ? 'Today is the last day of the month.' : first,
    toCome > 0 && `${money(toCome)} of income is still to come, and is counted in.`,
    toPay > 0 && `${money(toPay)} is still to be paid.`,
    setAside > 0 && `${money(setAside)} is set aside for your goals.`,
  ].filter(Boolean)
}

/** The number Snapkas is about, and the week behind it. */
export function MonthPanel() {
  const { money } = useMoney()
  const { month, failed, retry } = useMonthNow()
  if (!month) return <div className="month">{failed ? <LoadFailed onRetry={retry} /> : <p>Loading…</p>}</div>
  const [first, ...rest] = sentences(month, money)
  return (
    <section aria-label="Summary" className="month">
      <div>
        <p className="text-row font-medium">{month.label}</p>
        <BigNumber amount={month.amount} />
      </div>
      <Week />
      <div>
        <p className="font-semibold">{first}</p>
        {rest.length > 0 && <p className="mt-1 text-label font-medium">{rest.join(' ')}</p>}
      </div>
    </section>
  )
}
