import type { Category, Habits, Transaction, TransactionType } from '../../lib/api'
import { today } from '../../lib/dates'
import { formatRupiah, parseRupiah } from '../../lib/money'

/** An entry as it is typed, which may not be complete yet. */
export type EntryValues = {
  type: TransactionType
  amount: string
  merchant: string
  source: string
  /** Empty means today, asked at every use: a page left open overnight moves on. */
  date: string
  category: string
  /** The doubtful category was looked at. */
  answered: boolean
}

export const emptyEntry: EntryValues = { type: 'expense', amount: '', merchant: '', source: '', date: '', category: '', answered: false }

export const valuesOf = (t: Omit<Transaction, 'id'>): EntryValues => ({
  type: t.type,
  amount: formatRupiah(t.amount),
  merchant: t.merchant,
  source: t.source,
  date: t.date,
  category: t.categoryId,
  answered: false,
})

/** A usual entry, ready to save again today. */
export const usualValues = (usual: Habits['often'][number]): EntryValues => ({
  ...emptyEntry,
  type: usual.type,
  amount: formatRupiah(usual.amount),
  merchant: usual.merchant,
  source: usual.source,
  category: usual.categoryId,
})

/** What an entry still needs, as a sentence, or the entry itself. */
export function complete(id: string, values: EntryValues, categories: Category[]): { entry: Transaction } | { missing: string } {
  const amount = parseRupiah(values.amount)
  const merchant = values.merchant.trim()
  if (amount === null) return { missing: 'Type an amount like 25.000' }
  if (!merchant) return { missing: 'Say where it was' }
  const moved = values.type === 'moved'
  // A category of the other direction does not count.
  if (!moved && !categories.some((c) => c.id === values.category && c.type === values.type)) return { missing: 'Choose a category' }
  return { entry: { id, type: values.type, amount, merchant, date: values.date || today(), categoryId: moved ? '' : values.category, source: values.source.trim() } }
}
