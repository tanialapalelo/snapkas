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

export function extractPhoto(photo: Blob) {
  const form = new FormData()
  form.append('photo', photo, 'photo.jpg')
  return request('/extractions', draft, { method: 'POST', body: form })
}
