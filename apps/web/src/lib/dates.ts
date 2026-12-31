/** Dates are "YYYY-MM-DD" and months "YYYY-MM", in the user's own time zone. */

const pad = (n: number) => String(n).padStart(2, '0')

export const toDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
export const today = () => toDate(new Date())
/** Read as a calendar date, so no time zone can move it. */
export const parseDate = (date: string) => new Date(`${date}T00:00:00`)

export function addDays(date: string, days: number): string {
  const next = parseDate(date)
  next.setDate(next.getDate() + days)
  return toDate(next)
}

export function addMonths(month: string, months: number): string {
  const [year, number] = month.split('-').map(Number)
  return toDate(new Date(year, number - 1 + months, 1)).slice(0, 7)
}

export const daysInMonth = (month: string) => {
  const [year, number] = month.split('-').map(Number)
  return new Date(year, number, 0).getDate()
}

export const isLastDay = (date: string) => dayOfMonth(date) === daysInMonth(date.slice(0, 7))
export const monthRange = (month: string) => ({ from: `${month}-01`, to: `${month}-${pad(daysInMonth(month))}` })
export const dayOfMonth = (date: string) => Number(date.slice(8))
/** Monday is 0. */
export const weekday = (date: string) => (parseDate(date).getDay() + 6) % 7

const format = (date: string, options: Intl.DateTimeFormatOptions) => parseDate(date).toLocaleDateString('en-GB', options)

export const dayLabel = (date: string) => format(date, { weekday: 'short', day: 'numeric', month: 'short' })
export const shortDate = (date: string) => format(date, { day: 'numeric', month: 'short' })
export const monthTitle = (month: string) => format(`${month}-01`, { month: 'long', year: 'numeric' })
export const monthName = (month: string) => format(`${month}-01`, { month: 'long' })
export const monthShort = (month: string) => format(`${month}-01`, { month: 'short' })

/** "Today", "Yesterday", or the day itself. */
export function relativeDay(date: string, now = today()): string {
  if (date === now) return 'Today'
  return date === addDays(now, -1) ? 'Yesterday' : dayLabel(date)
}

/** The same inside a sentence: "today", but "Thu 31 Dec". */
export function inSentence(date: string, now = today()): string {
  const day = relativeDay(date, now)
  return /^(Today|Yesterday)$/.test(day) ? day.toLowerCase() : day
}
