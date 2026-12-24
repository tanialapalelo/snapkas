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

export type TransactionType = z.infer<typeof type>
export type Category = z.infer<typeof category>
export type Transaction = z.infer<typeof transaction>

async function request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, init)
  if (!response.ok) throw new Error(`${path} answered ${response.status}`)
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
