import { z } from 'zod'

// Zod would try eval first, which the server's content policy forbids.
z.config({ jitless: true })

/** "moved" is money between the user's own accounts. It is in no total. */
const type = z.enum(['expense', 'income', 'moved'])
const category = z.object({
  id: z.string(),
  name: z.string(),
  type,
  emoji: z.string(),
  /** What it may cost in a month, 0 for none. */
  limit: z.number().int(),
  /** Entries or repeats have it, so it can be merged but not deleted. */
  inUse: z.boolean(),
})
const transaction = z.object({
  id: z.string(),
  type,
  amount: z.number().int(),
  merchant: z.string(),
  date: z.string(),
  /** Empty for moved money. */
  categoryId: z.string(),
  source: z.string(),
})

const draft = transaction.omit({ id: true }).extend({ doubtful: z.array(z.string()) })

/** What one photo gave. */
const reading = z.object({ drafts: z.array(draft), cut: z.boolean(), skipped: z.number().int() })

export type Draft = z.infer<typeof draft>
export type Reading = z.infer<typeof reading>
export type TransactionType = z.infer<typeof type>
export type Category = z.infer<typeof category>
export type Transaction = z.infer<typeof transaction>

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, init)
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new ApiError(response.status, typeof body?.error === 'string' ? body.error : `${path} failed`)
  }
  return schema.parse(await response.json())
}

export const listCategories = () => request('/categories', z.array(category))

const habits = z.object({
  /** What was chosen last for a place, the newest first. */
  places: z.array(z.object({ key: z.string(), type, categoryId: z.string() })),
  often: z.array(transaction.omit({ id: true, date: true })),
  sources: z.array(z.string()),
  /** The date of the newest entry, or empty. */
  last: z.string(),
})
export type Habits = z.infer<typeof habits>

export const getHabits = () => request('/habits', habits)

const amounts = z.object({ spent: z.number().int(), income: z.number().int() })
export type Amounts = z.infer<typeof amounts>

const page = z.object({
  transactions: z.array(transaction),
  hasMore: z.boolean(),
  /** Each day's totals over every match, not only this page. */
  dayTotals: z.record(z.string(), amounts),
})

export type Search = {
  from: string
  to: string
  q?: string
  type?: TransactionType
  category?: string
  page?: number
}

export function listTransactions(search: Search) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(search)) if (value) query.set(key, String(value))
  return request(`/transactions?${query}`, page)
}

const stats = z.object({
  days: z.array(amounts.extend({ date: z.string() })),
  categories: z.array(z.object({ categoryId: z.string(), amount: z.number().int() })),
})
export type Stats = z.infer<typeof stats>

export const getStats = (from: string, to: string) => request(`/stats?from=${from}&to=${to}`, stats)

export const updateTransaction = (body: Transaction) =>
  request(`/transactions/${body.id}`, transaction, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

export const deleteTransaction = (id: string) => request(`/transactions/${id}`, z.object({}), { method: 'DELETE' })

export const createTransaction = (body: Transaction) =>
  request('/transactions', transaction, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

/** An entry that waits to be saved. Rows with the same `photo` came from one picture. */
export type NewEntry = Transaction & {
  photo: number
  /** Save it although it looks like one that exists. */
  anyway?: boolean
  /** Do not save it, only compare with it. */
  leave?: boolean
}

const match = z.object({
  /** The new entry. */
  id: z.string(),
  /** True when the place fits too, not only the amount. */
  same: z.boolean(),
  /** What it looks like: saved before, or on an earlier picture. */
  with: transaction,
  saved: z.boolean(),
})
export type Match = z.infer<typeof match>

export const findMatches = (entries: NewEntry[]) => request('/transactions/matches', z.array(match), post({ entries }))

/** Saves all that are not left out, or none. Refuses with 409 when one is already there. */
export const createTransactions = (entries: NewEntry[]) => request('/transactions/batch', z.object({ saved: z.number() }), post({ entries }))

/** The name only matters to the fake reader, which answers by it. */
export function extractPhoto(photo: Blob, name: string, signal?: AbortSignal) {
  const form = new FormData()
  form.append('photo', photo, name)
  return request('/extractions', reading, { method: 'POST', body: form, signal })
}

const user = z.object({ id: z.string(), email: z.string() })
export type User = z.infer<typeof user>
export type Credentials = { email: string; password: string }

const post = (body: unknown) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const signUp = (credentials: Credentials) => request('/auth/signup', user, post(credentials))
export const logIn = (credentials: Credentials) => request('/auth/login', user, post(credentials))
export const logOut = () => request('/auth/logout', z.object({}), post({}))

export const changePassword = (body: { current: string; next: string }) => request('/auth/password', z.object({}), post(body))

/** The signed-in user, or null. */
export const currentUser = () => request('/me', user.nullable())

export const writeSummary = (body: { period: 'month' | 'year'; today: string }) =>
  request('/report-summary', z.object({ summary: z.string() }), post(body))

const goal = z.object({
  id: z.string(),
  name: z.string(),
  target: z.number().int(),
  /** "YYYY-MM", or empty. */
  due: z.string(),
  saved: z.number().int(),
  months: z.array(z.object({ month: z.string(), amount: z.number().int() })),
})
export type Goal = z.infer<typeof goal>

export const listGoals = () => request('/goals', z.array(goal))
const nothing = z.object({})
export const saveGoal = ({ id, name, target, due }: Pick<Goal, 'id' | 'name' | 'target' | 'due'>) =>
  request(`/goals/${id}`, nothing, { ...post({ name, target, due }), method: 'PUT' })
export const deleteGoal = (id: string) => request(`/goals/${id}`, nothing, { method: 'DELETE' })
export const addDeposit = ({ goalId, ...deposit }: { goalId: string; id: string; amount: number; date: string }) =>
  request(`/goals/${goalId}/deposits`, nothing, post(deposit))
export const undoDeposit = ({ goalId, id }: { goalId: string; id: string }) =>
  request(`/goals/${goalId}/deposits/${id}`, nothing, { method: 'DELETE' })

const repeat = transaction.omit({ date: true }).extend({
  every: z.enum(['week', 'month', 'year']),
  /** The first day it fell on, which decides all later ones. */
  starts: z.string(),
  /** The last day the user answered for. */
  answered: z.string(),
})
export type Repeat = z.infer<typeof repeat>

const upcoming = z.object({
  repeats: z.array(repeat),
  /** The oldest open day of each repeat. */
  due: z.array(
    z.object({
      repeatId: z.string(),
      date: z.string(),
      /** An entry that is saved already and looks like this payment. */
      recorded: transaction.nullable(),
    }),
  ),
  /** What is still to be paid this month. */
  toPay: z.number().int(),
  /** Income that is still expected this month. */
  toCome: z.number().int(),
  /** Something that came three months in a row. It has no id yet. */
  suggestion: repeat.nullable(),
})
export type Upcoming = z.infer<typeof upcoming>
export type Due = Upcoming['due'][number]

export const getUpcoming = (today: string) => request(`/repeats?today=${today}`, upcoming)
export const saveRepeat = ({ id, ...body }: Omit<Repeat, 'answered'> & { today: string }) => request(`/repeats/${id}`, nothing, { ...post(body), method: 'PUT' })
export const deleteRepeat = (id: string) => request(`/repeats/${id}`, nothing, { method: 'DELETE' })
/** Without an entry nothing is saved this time. */
export const answerRepeat = ({ repeatId, ...body }: { repeatId: string; day: string; entry?: Transaction }) => request(`/repeats/${repeatId}/answers`, nothing, post(body))
export const declineRepeat = (merchant: string) => request('/repeats/declined', nothing, post({ merchant }))

export const saveCategory = ({ id, name, type, emoji, limit }: Omit<Category, 'inUse'>) => request(`/categories/${id}`, nothing, { ...post({ name, type, emoji, limit }), method: 'PUT' })
export const orderCategories = (ids: string[]) => request('/categories/order', nothing, post({ ids }))
export const mergeCategory = ({ from, into }: { from: string; into: string }) => request(`/categories/${from}/merge`, nothing, post({ into }))
export const deleteCategory = (id: string) => request(`/categories/${id}`, nothing, { method: 'DELETE' })

const week = z.object({
  spent: z.number().int(),
  /** The category furthest from a normal week up to the same day. */
  difference: z.object({ categoryId: z.string(), spent: z.number().int(), usual: z.number().int() }).nullable(),
})
export type Week = z.infer<typeof week>

export const getWeek = (today: string) => request(`/week?today=${today}`, week)
