import type { Category, Habits, TransactionType } from './api'

/** The form a place is remembered by. The API makes the same one (place.Key). */
export const placeKey = (name: string) => (name.toLowerCase().match(/[\p{L}\p{Nd}]+/gu) ?? []).join(' ')

type Place = Habits['places'][number]

/** "kopi senja tebet" is a branch of "kopi senja". One shared word is too little. */
const isBranch = (long: string, short: string) => long.startsWith(`${short} `) && short.includes(' ')

/** What the user chose last for a place in a direction, as place.Recall in the API. */
export function recall(places: Place[], name: string, type: TransactionType): Place | undefined {
  const key = placeKey(name)
  if (!key) return undefined
  const latest = (same: Place[]) => (type === 'moved' || same[0]?.type === 'moved' ? same[0] : same.find((p) => p.type === type))
  return latest(places.filter((p) => p.key === key)) ?? latest(places.filter((p) => isBranch(p.key, key) || isBranch(key, p.key)))
}

/** Words for a category that is not called that. */
const sameWord: Record<string, string> = { gaji: 'salary', gajian: 'salary' }

/** The category whose own name was typed: "transport 20rb". */
export function namedCategory(categories: Pick<Category, 'id' | 'name' | 'type'>[], name: string, type: TransactionType): string {
  const words = placeKey(name).split(' ')
  const typed = new Set([...words, ...words.map((w) => sameWord[w] ?? w)])
  return categories.find((c) => c.type === type && typed.has(placeKey(c.name)))?.id ?? ''
}
