import type { Category, Transaction } from '../../lib/api'
import { formatRupiah } from '../../lib/money'

type Props = { transactions: Transaction[]; categories: Category[] }

export function TransactionList({ transactions, categories }: Props) {
  if (transactions.length === 0) return <p className="text-muted">Nothing saved yet.</p>

  const emojiOf = new Map(categories.map((category) => [category.id, category.emoji]))
  return (
    <ul className="divide-y divide-line rounded-xl bg-surface px-4">
      {transactions.map((t) => (
        <li key={t.id} className="flex items-center gap-3 py-3">
          <span aria-hidden>{emojiOf.get(t.categoryId)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate">{t.merchant}</p>
            <p className="text-xs text-muted">{t.date}</p>
          </div>
          <span className={`amount ${t.type === 'income' ? 'text-money-in' : ''}`}>
            {t.type === 'income' ? '+' : ''}
            {formatRupiah(t.type === 'income' ? t.amount : -t.amount)}
          </span>
        </li>
      ))}
    </ul>
  )
}
