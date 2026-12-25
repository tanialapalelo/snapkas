import type { Goal } from '../../lib/api'
import { addMonths } from '../../lib/dates'

/** Whole months from one "YYYY-MM" to another. */
export function monthsBetween(from: string, to: string): number {
  const index = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5))
  return index(to) - index(from)
}

export type Pace = {
  /** What to put in each month to make it, or null without a due month. */
  needed: number | null
  /** Per month so far, or null before the first deposit. */
  average: number | null
  thisMonth: number
  done: boolean
  /** When it would be reached at the average, or null when that cannot be told. */
  finish: string | null
  late: boolean
}

export function paceOf(goal: Goal, now: string): Pace {
  const thisMonth = goal.months.find((m) => m.month === now)?.amount ?? 0
  const done = goal.saved >= goal.target
  // This month's deposits are part of this month's share, so they are not taken off first.
  const remaining = Math.max(0, goal.target - goal.saved + thisMonth)
  // Once the month has passed there is no monthly share left to work out.
  const needed = goal.due && goal.due >= now && !done ? Math.ceil(remaining / Math.max(1, monthsBetween(now, goal.due))) : null

  const first = goal.months[0]?.month
  // A month with nothing in it yet is not over, so it does not count against the average.
  const counted = first ? Math.max(1, monthsBetween(first, now) + (thisMonth > 0 ? 1 : 0)) : 0
  const average = counted > 0 ? Math.round(goal.saved / counted) : null

  const left = goal.target - goal.saved
  const finish = !done && average ? addMonths(now, Math.ceil(left / average)) : null
  return { needed, average, thisMonth, done, finish, late: !!(goal.due && finish && finish > goal.due) }
}

/** What of this month's income a goal takes: its share, or what actually went in if that is more. */
export function reservedBy(goal: Goal, now: string): number {
  const { needed, thisMonth } = paceOf(goal, now)
  return Math.max(needed ?? 0, thisMonth)
}

export const reservedFor = (goals: Goal[], now: string) => goals.reduce((total, goal) => total + reservedBy(goal, now), 0)

export const progress = (goal: Goal) => Math.min(1, goal.saved / goal.target)
