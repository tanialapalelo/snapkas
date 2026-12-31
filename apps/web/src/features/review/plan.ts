import type { Category, Match, NewEntry, Transaction } from '../../lib/api'
import { today } from '../../lib/dates'
import { parseRupiah } from '../../lib/money'
import { complete } from '../transactions/entry'
import type { Card, Row } from './usePhotoQueue'

export type Planned = { row: Row; photo: number } & (
  /** Goes with the next save. */
  | { state: 'save'; entry: Transaction }
  /** Cannot be saved yet. `missing` says what to do. */
  | { state: 'missing'; missing: string }
  /** The same payment is saved, or is on an earlier picture. */
  | { state: 'known' }
  /** The user left it out. */
  | { state: 'left' }
) & {
    match?: Match
    /** Asks for a look before it is saved. */
    look: boolean
  }

/** What will happen to each row, card by card, the ones that need a look first. */
export function planOf(cards: Card[], matches: Match[], categories: Category[]): Planned[][] {
  const matchOf = new Map(matches.map((match) => [match.id, match]))
  return cards.map((card, photo) => {
    if (card.status === 'reading') return []
    const rows = card.rows.filter((row) => !row.done).map((row): Planned => {
      const match = matchOf.get(row.id)
      const result = complete(row.id, row.values, categories)
      const about = { row, photo, match, look: row.doubtful.length > 0 || 'missing' in result || (!!match && !match.same) }
      if (row.choice === 'leave') return { ...about, state: 'left' }
      if (match?.same && row.choice !== 'save') return { ...about, state: 'known' }
      return 'missing' in result ? { ...about, state: 'missing', missing: result.missing } : { ...about, state: 'save', entry: result.entry }
    })
    return [...rows.filter((r) => r.look), ...rows.filter((r) => !r.look)]
  })
}

/** What the API can compare: every row with an amount, complete or not. */
export function comparable(cards: Card[]): NewEntry[] {
  return cards.flatMap((card, photo) =>
    card.status === 'reading'
      ? []
      : card.rows.flatMap(({ id, values }) => {
          const amount = parseRupiah(values.amount)
          return amount === null ? [] : { id, photo, type: values.type, amount, merchant: values.merchant.trim(), date: values.date || today(), source: values.source.trim(), categoryId: '' }
        }),
  )
}
