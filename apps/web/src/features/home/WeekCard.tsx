import { useQuery } from '@tanstack/react-query'
import { getWeek, type Category } from '../../lib/api'
import { isLastDay, today } from '../../lib/dates'
import { useMoney } from '../../lib/mask'

/** Three facts about this week, each a sentence. daily is what is left for each day of the month. */
export function WeekCard({ categories, daily }: { categories: Category[]; daily?: number }) {
  const now = today()
  const { money } = useMoney()
  const week = useQuery({ queryKey: ['week', now], queryFn: () => getWeek(now) })
  if (!week.data) return null
  const { spent, difference } = week.data
  const category = categories.find((c) => c.id === difference?.categoryId)
  // An average is no exact number, and a week without an entry says nothing yet.
  const apart = difference && spent > 0 ? Math.round((difference.spent - difference.usual) / 1000) * 1000 : 0

  return (
    <section aria-label="This week" className="card grid gap-2">
      <h2 className="font-medium">This week</h2>
      <ul className="grid gap-1.5 text-sm">
        <li>
          You spent <b className="amount">{money(spent)}</b>.
        </li>
        {apart !== 0 && category && (
          <li>
            {category.name}: <b className="amount">{money(Math.abs(apart))}</b> {apart > 0 ? 'more' : 'less'} than in a normal week by now.
          </li>
        )}
        {daily !== undefined && (
          <li>
            <b className="amount">{money(daily)}</b> {isLastDay(now) ? 'is left for today, the last day of the month.' : 'a day is left until the month ends.'}
          </li>
        )}
      </ul>
    </section>
  )
}
