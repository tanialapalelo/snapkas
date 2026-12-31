/** The only place rupiah is formatted or parsed. Amounts are whole numbers. */

const formatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })

/** Plain digits, or digits grouped by dots in threes, with an optional "Rp". */
const AMOUNT = /^(?:rp\.?\s*)?(\d+|\d{1,3}(?:\.\d{3})+)$/i

export function formatRupiah(amount: number): string {
  return `${amount < 0 ? '−' : ''}Rp ${formatter.format(Math.abs(amount))}`
}

/** "25.500", for a list where every line is rupiah. */
export const formatPlain = (amount: number) => formatter.format(amount)

/** Returns null for anything that is not a positive whole amount. */
export function parseRupiah(text: string): number | null {
  const match = AMOUNT.exec(text.trim())
  if (!match) return null
  const amount = Number(match[1].replaceAll('.', ''))
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null
}

/** Regroups what is being typed, so a filled amount can be extended without dots. */
export function typedRupiah(text: string): string {
  const digits = text.split(',')[0].replace(/\D/g, '').slice(0, 13)
  return digits && formatRupiah(Number(digits))
}

/** "2,3 jt" or "450 rb", for chart labels. */
export function shortRupiah(amount: number): string {
  const size = Math.abs(amount)
  const sign = amount < 0 ? '−' : ''
  if (size >= 1_000_000) return `${sign}${(size / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`
  return `${sign}${Math.round(size / 1000)} rb`
}
