import { ArrowDown, ArrowUp } from 'lucide-react'
import { useState } from 'react'
import type { Category } from '../../lib/api'
import { useMoney } from '../../lib/mask'
import { CategoryIcon } from '../../ui/categoryIcon'
import { CategoryForm } from './CategoryForm'
import { useCategoryChanges } from './useCategoryChanges'

const groups = [
  { type: 'expense', title: 'Spending' },
  { type: 'income', title: 'Income' },
] as const

export function CategoryList({ categories }: { categories: Category[] }) {
  const { money } = useMoney()
  const { order } = useCategoryChanges()
  const [form, setForm] = useState<{ type: Category['type']; category?: Category } | null>(null)

  /** Changes place with the neighbour, and sends the whole order. */
  function move(list: Category[], at: number, by: -1 | 1) {
    const ids = list.map((c) => c.id)
    ;[ids[at], ids[at + by]] = [ids[at + by], ids[at]]
    order.mutate([...ids, ...categories.filter((c) => !ids.includes(c.id)).map((c) => c.id)])
  }

  return (
    <section className="card grid grid-cols-[minmax(0,1fr)] gap-3" aria-label="Categories">
      <h2 className="font-medium">Categories</h2>
      {groups.map(({ type, title }) => {
        const list = categories.filter((c) => c.type === type)
        return (
          <div key={type}>
            <h3 className="text-[13px] text-[var(--text-secondary)]">{title}</h3>
            <ul className="divide-y divide-[var(--border-hairline)]">
              {list.map((c, i) => (
                <li key={c.id} className="flex items-center gap-2 py-1">
                  <button type="button" className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 text-left" aria-label={`Change ${c.name}`} onClick={() => setForm({ type, category: c })}>
                    <CategoryIcon emoji={c.emoji} />
                    <span className="grid min-w-0 flex-1">
                      <span className="truncate">{c.name}</span>
                      {c.limit > 0 && <span className="amount text-[13px] text-[var(--text-secondary)]">{money(c.limit)} a month</span>}
                    </span>
                  </button>
                  <button type="button" className="iconbtn" aria-label={`Move ${c.name} up`} disabled={i === 0 || order.isPending} onClick={() => move(list, i, -1)}>
                    <ArrowUp aria-hidden size={16} />
                  </button>
                  <button type="button" className="iconbtn" aria-label={`Move ${c.name} down`} disabled={i === list.length - 1 || order.isPending} onClick={() => move(list, i, 1)}>
                    <ArrowDown aria-hidden size={16} />
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="link text-sm" onClick={() => setForm({ type })}>
              Add one
            </button>
          </div>
        )
      })}
      {order.isError && (
        <p role="alert" className="text-error text-sm">
          The order was not saved. Try again.
        </p>
      )}
      {form && <CategoryForm key={form.category?.id ?? 'new'} {...form} categories={categories} onClose={() => setForm(null)} />}
    </section>
  )
}
