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

export const listTransactions = () => request('/transactions', z.array(transaction))

export const createTransaction = (body: Transaction) =>
  request('/transactions', transaction, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

export function extractPhoto(photo: Blob) {
  const form = new FormData()
  form.append('photo', photo, 'photo.jpg')
  return request('/extractions', draft, { method: 'POST', body: form })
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
