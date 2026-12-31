import type { TransactionType } from '../../lib/api'
import { addDays, toDate, weekday } from '../../lib/dates'

/**
 * Reads one typed line, such as "kopi 25rb gopay" or "gaji 9,25jt kemarin", by
 * fixed rules. What the rules do not cover is asked for, never guessed.
 */
export type Line = {
  type: TransactionType
  /** Null when there is none, or when `amounts` has to be answered first. */
  amount: number | null
  /** What the amount could be: "25" is 25 or 25.000. */
  amounts: number[]
  /** What is left when the rest is taken out. */
  merchant: string
  /** "YYYY-MM-DD", or empty when the line names no date. */
  date: string
  /** A date that does not exist, as typed. */
  badDate: string
  source: string
}

const MAX_AMOUNT = 1_000_000_000_000
/** Below this, a number without "rb" is more often thousands than rupiah. */
const SURELY_RUPIAH = 1000

const units: Record<string, number> = { rb: 1000, ribu: 1000, k: 1000, jt: 1_000_000, juta: 1_000_000 }

const days = [
  ['senin', 'monday'],
  ['selasa', 'tuesday'],
  ['rabu', 'wednesday'],
  ['kamis', 'thursday'],
  ['jumat', "jum'at", 'friday'],
  ['sabtu', 'saturday'],
  ['minggu', 'ahad', 'sunday'],
]
const months = [
  ['jan', 'januari', 'january'],
  ['feb', 'februari', 'february'],
  ['mar', 'maret', 'march'],
  ['apr', 'april'],
  ['mei', 'may'],
  ['jun', 'juni', 'june'],
  ['jul', 'juli', 'july'],
  ['agu', 'agt', 'aug', 'agustus', 'august'],
  ['sep', 'sept', 'september'],
  ['okt', 'oct', 'oktober', 'october'],
  ['nov', 'november'],
  ['des', 'dec', 'desember', 'december'],
]

/** How a wallet or bank is written, and its name. */
const wallets: Record<string, string> = {
  gopay: 'GoPay',
  ovo: 'OVO',
  shopeepay: 'ShopeePay',
  spay: 'ShopeePay',
  dana: 'DANA',
  linkaja: 'LinkAja',
  bca: 'BCA',
  mandiri: 'Mandiri',
  bni: 'BNI',
  bri: 'BRI',
  bsi: 'BSI',
  jago: 'Jago',
  jenius: 'Jenius',
  seabank: 'SeaBank',
  cash: 'Cash',
  tunai: 'Cash',
}

/** Words that say a wallet follows. */
const paidWith = new Set(['pakai', 'pake', 'via', 'with', 'by', 'dari', 'from'])
/** Words that lead to a wallet or a date and mean nothing once it is taken out. */
const connectors = new Set(['pakai', 'pake', 'via', 'with', 'by', 'dari', 'from', 'ke', 'to', 'di', 'at', 'on', 'pada', 'tgl', 'tanggal', 'rp', 'rp.'])

const incomeWords = /^(gaji|gajian|salary|bonus|refund|terima|received)$/
const movedPhrases = /\b(isi saldo|tarik tunai|tarikan atm|cash withdrawal)\b/i
/** A top-up of a wallet moves money. A top-up of a game or a phone is spent. */
const topUp = /\btop ?up\b/i

/** "25.000", "9,25", "1.250.000,00" as a number, or null when it is written like none. */
function readNumber(text: string): { value: number; grouped: boolean } | null {
  if (/^\d+$/.test(text)) return { value: Number(text), grouped: false }
  // Three digits after every separator are thousands: 25.000, and 25,000 in English.
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text)) return { value: Number(text.split(',')[0].replaceAll('.', '')), grouped: true }
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(text)) return { value: Number(text.split('.')[0].replaceAll(',', '')), grouped: true }
  return null
}

const DECIMAL = /^\d+[.,]\d{1,3}$/

type Amount = { value: number; sure: boolean }

/** One word, or one word and the unit after it, as an amount. */
function readAmount(word: string, next = ''): (Amount & { words: number }) | null {
  const [, sign, digits, attached] = /^([+-]?)(?:rp\.?)?(\d[\d.,]*?)([a-z]*)$/i.exec(word) ?? []
  if (!digits) return null
  const unitWord = (attached || next).toLowerCase()
  const factor = units[unitWord]
  if (attached && !factor) return null
  if (factor) {
    // "9,25jt" and "1.5 juta" have a decimal, "1.250rb" has thousands.
    const plain = readNumber(digits)
    const value = plain && !(DECIMAL.test(digits) && factor === 1_000_000) ? plain.value * factor : DECIMAL.test(digits) ? Math.round(Number(digits.replace(',', '.')) * factor) : null
    return value === null ? null : { value, sure: true, words: attached ? 1 : 2 }
  }
  const plain = readNumber(digits)
  if (!plain) return null
  const marked = /rp/i.test(word) || sign === '+'
  return { value: plain.value, sure: plain.grouped || marked || plain.value >= SURELY_RUPIAH, words: 1 }
}

const find = (list: string[][], word: string) => list.findIndex((names) => names.includes(word))

/** The date, or null when the calendar has no such day. */
function calendarDate(year: number, month: number, day: number): string | null {
  const date = new Date(year, month - 1, day)
  return date.getMonth() === month - 1 && date.getDate() === day ? toDate(date) : null
}

/** Without a year it is the last such day that is not after today. */
function dayAndMonth(day: number, month: number, yearText: string | undefined, now: string): string | null {
  if (yearText) return calendarDate(Number(yearText.length === 2 ? `20${yearText}` : yearText), month, day)
  const year = Number(now.slice(0, 4))
  // 29 February may be up to eight years back.
  for (let back = 0; back <= 8; back++) {
    const date = calendarDate(year - back, month, day)
    if (date && date <= now) return date
  }
  return null
}

type Found = { date: string | null; words: number }

function readDate(words: string[], at: number, now: string): Found | null {
  const [word, second = '', third = ''] = words.slice(at, at + 3).map((w) => w.toLowerCase())
  if (word === 'kemarin' && second === 'lusa') return { date: addDays(now, -2), words: 2 }
  if (word === 'kemarin' || word === 'kmrn' || word === 'yesterday') return { date: addDays(now, -1), words: 1 }
  if (word === 'today') return { date: now, words: 1 }
  if (word === 'hari' && second === 'ini') return { date: now, words: 2 }
  if (/^\d{1,2}$/.test(word) && ((second === 'hari' && third === 'lalu') || (/^days?$/.test(second) && third === 'ago'))) return { date: addDays(now, -Number(word)), words: 3 }

  const slashed = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?$/.exec(word)
  if (slashed) return { date: dayAndMonth(Number(slashed[1]), Number(slashed[2]), slashed[3], now), words: 1 }
  if (/^\d{4}-\d{2}-\d{2}$/.test(word)) return { date: calendarDate(Number(word.slice(0, 4)), Number(word.slice(5, 7)), Number(word.slice(8))), words: 1 }

  const month = find(months, second)
  if (/^\d{1,2}$/.test(word) && month >= 0) {
    const year = /^\d{4}$/.test(third) && Number(third) >= 2000 && Number(third) < 2100 ? third : undefined
    return { date: dayAndMonth(Number(word), month + 1, year, now), words: year ? 3 : 2 }
  }
  if ((word === 'tgl' || word === 'tanggal') && /^\d{1,2}$/.test(second) && find(months, third) < 0) {
    // The last such day of a month, at most a few months back for the 31st.
    for (let back = 0; back < 12; back++) {
      const first = new Date(Number(now.slice(0, 4)), Number(now.slice(5, 7)) - 1 - back, 1)
      const date = calendarDate(first.getFullYear(), first.getMonth() + 1, Number(second))
      if (date && date <= now) return { date, words: 2 }
    }
    return { date: null, words: 2 }
  }

  const day = find(days, word)
  // Pasar Minggu is a part of Jakarta.
  if (day >= 0 && words[at - 1]?.toLowerCase() !== 'pasar') {
    const last = second === 'lalu' || second === 'kemarin'
    const back = (weekday(now) - day + 7) % 7
    return { date: addDays(now, -(last && back === 0 ? 7 : back)), words: last ? 2 : 1 }
  }
  return null
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function parseLine(text: string, now: string, ownWallets: string[] = []): Line {
  const words = text
    .split(/\s+/)
    .map((word) => word.replace(/[,;]+$/, ''))
    .filter(Boolean)
  const known = new Map([...ownWallets.map((name) => [name.toLowerCase(), name] as const), ...Object.entries(wallets)])
  const rest: string[] = []
  const numbers: (Amount & { at: number; text: string })[] = []
  let date = ''
  let badDate = ''
  let source = ''
  let type: TransactionType = 'expense'

  for (let i = 0; i < words.length; ) {
    const word = words[i]
    const lower = word.toLowerCase()
    const when = !date && !badDate ? readDate(words, i, now) : null
    if (when) {
      if (when.date) date = when.date
      else badDate = words.slice(i, i + when.words).join(' ')
      i += when.words
      continue
    }
    const amount = readAmount(word, words[i + 1])
    if (amount) {
      if (/^\+/.test(word)) type = 'income'
      numbers.push({ value: amount.value, sure: amount.sure, at: rest.length, text: words.slice(i, i + amount.words).join(' ') })
      rest.push('') // its place, in case it turns out to be part of the name
      i += amount.words
      continue
    }
    if (incomeWords.test(lower)) type = 'income'
    rest.push(word)
    i++
  }

  // "indomaret 2 aqua 7000": a number that is surely money wins over one that is not.
  const sure = numbers.filter((n) => n.sure)
  const candidates = (sure.length > 0 ? sure : numbers).filter((n) => n.value > 0 && n.value <= MAX_AMOUNT)
  let amount: number | null = null
  let amounts: number[] = []
  if (candidates.length === 1 && candidates[0].sure) amount = candidates[0].value
  else if (candidates.length === 1) amounts = [candidates[0].value, candidates[0].value * 1000]
  else amounts = [...new Set(candidates.map((n) => (n.sure ? n.value : n.value * 1000)))]
  if (amount === null && amounts.length === 1) [amount, amounts] = [amounts[0], []]
  for (const n of numbers) if (!candidates.includes(n)) rest[n.at] = n.text

  const line = rest.filter(Boolean)
  const name = line.join(' ')
  if (movedPhrases.test(name) || (topUp.test(name) && line.some((word) => known.has(word.toLowerCase())))) {
    // The wallet is part of the name here: "Top up gopay".
    return { type: 'moved', amount, amounts, merchant: capital(name).slice(0, 100), date, badDate, source: '' }
  }
  // A wallet counts at the end, or after "pakai" and the like. Elsewhere it is
  // part of the name, as in "dana darurat". Alone it is the whole name.
  const at = line.findLastIndex((word, i) => known.has(word.toLowerCase()) && (i === line.length - 1 || paidWith.has(line[i - 1]?.toLowerCase())))
  if (at >= 0 && line.length > 1) {
    source = known.get(line[at].toLowerCase())!
    line.splice(at, 1)
    if (at > 0 && connectors.has(line[at - 1].toLowerCase())) line.splice(at - 1, 1)
  }
  while (line.length > 0 && connectors.has(line.at(-1)!.toLowerCase())) line.pop()
  return { type, amount, amounts, merchant: capital(line.join(' ')).slice(0, 100), date, badDate, source }
}
