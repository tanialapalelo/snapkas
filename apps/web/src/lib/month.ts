/** Months are "YYYY-MM" in the user's own time zone. */
export function monthOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export const currentMonth = () => monthOf(new Date())

/** "2026-12-01" read as a calendar date, so no time zone can move it. */
export function dayLabel(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}
