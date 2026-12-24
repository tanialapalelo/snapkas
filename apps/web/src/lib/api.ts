import { z } from 'zod'

const type = z.enum(['expense', 'income'])
const category = z.object({ id: z.string(), name: z.string(), type, emoji: z.string() })
const transaction = z.object({
  id: z.string(),
  type,
  amount: z.number().int(),
  merchant: z.string(),
  date: z.string(),
  categoryId: z.string(),
  source: z.string(),
})

const draft = transaction.omit({ id: true }).extend({ doubtful: z.array(z.string()) })

export type Draft = z.infer<typeof draft>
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

const page = z.object({
  transactions: z.array(transaction),
  hasMore: z.boolean(),
  /** Each day's total over the whole month, not only this page. */
  dayTotals: z.record(z.string(), z.number().int()),
})

export const listTransactions = (month: string, pageNumber = 1) =>
  request(`/transactions?month=${month}&page=${pageNumber}`, page)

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

export function extractPhoto(photo: Blob, signal?: AbortSignal) {
  const form = new FormData()
  form.append('photo', photo, 'photo.jpg')
  return request('/extractions', draft, { method: 'POST', body: form, signal })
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

/** The signed-in user, or null. */
export const currentUser = () =>
  request('/me', user).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  })

const summary = z.object({
  spent: z.number().int(),
  income: z.number().int(),
  left: z.number().int(),
  top: z.array(z.object({ categoryId: z.string(), amount: z.number().int() })),
})

export const getSummary = (month: string) => request(`/summary?month=${month}`, summary)
