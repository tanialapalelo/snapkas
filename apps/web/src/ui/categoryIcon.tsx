import { Briefcase, Bus, HandCoins, Package, Receipt, ShoppingBag, Utensils, type LucideIcon } from 'lucide-react'

/** By the name each default category is seeded with. */
const icons: Record<string, LucideIcon> = {
  'Food & drink': Utensils,
  Transport: Bus,
  Shopping: ShoppingBag,
  Bills: Receipt,
  Salary: Briefcase,
  'Other income': HandCoins,
}

export function CategoryIcon({ name, size = 18 }: { name?: string; size?: number }) {
  const Icon = icons[name ?? ''] ?? Package
  return <Icon aria-hidden size={size} strokeWidth={1.5} />
}
