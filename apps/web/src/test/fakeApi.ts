import { vi } from 'vitest'
import type { Category, Upcoming, Week } from '../lib/api'

export const categories = [
  { id: 'c1', name: 'Food & drink', type: 'expense', emoji: '🍜', limit: 0, inUse: false },
  { id: 'c2', name: 'Shopping', type: 'expense', emoji: '🛍️', limit: 0, inUse: false },
  { id: 'c3', name: 'Salary', type: 'income', emoji: '💼', limit: 0, inUse: false },
]

export const today = new Date().toLocaleDateString('sv-SE')
export const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))

type Row = { id: string; type: string; amount: number; merchant: string; date: string; categoryId: string; source: string }
type New = Row & { photo: number; anyway?: boolean; leave?: boolean }

export const draft = {
  type: 'expense',
  amount: 25000,
  merchant: 'Warung',
  date: today,
  categoryId: 'c1',
  source: 'GoPay',
  doubtful: ['amount', 'category'],
}

export const reading = (...drafts: object[]) => json({ drafts, cut: false, skipped: 0 })

type Options = {
  /** The first saves that answer 500. */
  failures?: number
  signedIn?: boolean
  rows?: Row[]
  /** The limit of a category, by id. */
  limits?: Record<string, number>
  week?: Week
  /** What comes back, as GET /repeats answers it. */
  upcoming?: Partial<Upcoming>
  /** Answers the photo route. */
  extract?: (init: RequestInit, call: number) => Promise<Response>
}

/** A small API that keeps what is saved, so screens agree with each other. */
export function fakeApi({ failures = 0, signedIn = true, rows = [], limits = {}, week = { spent: 0, difference: null }, upcoming, extract = () => reading(draft) }: Options = {}) {
  const sent: Row[] = []
  let attempts = 0
  /** The same amount, date and place is the same payment; a shared amount is a maybe. */
  const matches = (entries: New[]) => {
    const used = new Set<string>()
    return entries.flatMap((e) => {
      const found = saved.find((t) => !used.has(t.id) && t.id !== e.id && t.amount === e.amount && t.date === e.date && t.type === e.type)
      if (found) used.add(found.id)
      return found ? [{ id: e.id, same: found.merchant === e.merchant, with: found, saved: true }] : []
    })
  }
  let repeats: Upcoming = { repeats: [], due: [], toPay: 0, suggestion: null, ...upcoming }
  let groups = categories.map((c) => ({ ...c, limit: limits[c.id] ?? 0 })) as Category[]
  const categoryCalls: { method: string; id: string; body: any }[] = [] // eslint-disable-line @typescript-eslint/no-explicit-any
  const repeatCalls: { method: string; id: string; body: any }[] = [] // eslint-disable-line @typescript-eslint/no-explicit-any
  const searches: URLSearchParams[] = []
  let saved = [...rows]
  type Goal = { id: string; name: string; target: number; due: string }
  const goals: Goal[] = []
  let deposits: { id: string; goalId: string; amount: number; date: string }[] = []
  let user = signedIn ? { id: 'u1', email: 'me@example.com' } : null
  let reads = 0

  const amounts = (list: Row[]) => ({
    spent: list.filter((t) => t.type === 'expense').reduce((total, t) => total + t.amount, 0),
    income: list.filter((t) => t.type === 'income').reduce((total, t) => total + t.amount, 0),
  })
  const byDate = (list: Row[]) => [...new Set(list.map((t) => t.date))].map((date) => [date, amounts(list.filter((t) => t.date === date))] as const)

  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(url, 'http://snapkas.test')
    const within = () => saved.filter((t) => t.date >= searchParams.get('from')! && t.date <= searchParams.get('to')!)
    if (pathname === '/api/me') return user ? json(user) : json({ error: 'not signed in' }, 401)
    if (pathname === '/api/auth/login') return json((user = { id: 'u1', email: 'me@example.com' }))
    if (pathname === '/api/auth/logout') {
      user = null
      return json({})
    }
    if (pathname === '/api/week') return json(week)
    if (pathname.startsWith('/api/categories')) {
      const [, , , id, merge] = pathname.split('/')
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      if (init?.method) categoryCalls.push({ method: init.method, id, body })
      if (init?.method === 'PUT') groups = groups.some((c) => c.id === id) ? groups.map((c) => (c.id === id ? { ...c, ...body } : c)) : [...groups, { id, inUse: false, ...body }]
      else if (id === 'order') groups = (body.ids as string[]).map((one) => groups.find((c) => c.id === one)!)
      else if (init?.method === 'DELETE' || merge) {
        if (merge) saved = saved.map((t) => (t.categoryId === id ? { ...t, categoryId: body.into } : t))
        groups = groups.filter((c) => c.id !== id)
      } else return json(groups.map((c) => ({ ...c, inUse: saved.some((t) => t.categoryId === c.id) })))
      return json({})
    }
    if (pathname === '/api/habits') {
      const usual = [...new Set(saved.map((t) => t.merchant))].map((name) => saved.filter((t) => t.merchant === name)).filter((list) => list.length > 1)
      return json({
        places: saved.map((t) => ({ key: t.merchant.toLowerCase(), type: t.type, categoryId: t.categoryId })).reverse(),
        often: usual.map((list) => ({ ...list.at(-1)!, id: undefined, date: undefined })),
        sources: [...new Set(saved.map((t) => t.source).filter(Boolean))],
        last: saved.map((t) => t.date).sort().at(-1) ?? '',
      })
    }
    if (pathname.startsWith('/api/repeats')) {
      const [, , , id, answers] = pathname.split('/')
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      if (init?.method) repeatCalls.push({ method: init.method, id, body })
      if (init?.method === 'PUT') repeats = { ...repeats, suggestion: null, repeats: [...repeats.repeats.filter((r) => r.id !== id), { id, answered: '', ...body }] }
      else if (init?.method === 'DELETE') repeats = { ...repeats, repeats: repeats.repeats.filter((r) => r.id !== id) }
      else if (id === 'declined') repeats = { ...repeats, suggestion: null }
      else if (answers) {
        repeats = { ...repeats, due: repeats.due.filter((d) => d.repeatId !== id) }
        if (body.entry) saved = [...saved, body.entry]
      } else return json(repeats)
      return json({})
    }
    if (pathname.startsWith('/api/goals')) {
      const [, , , goalId, , depositId] = pathname.split('/')
      if (init?.method === 'PUT') goals.push({ id: goalId, ...(JSON.parse(String(init.body)) as Omit<Goal, 'id'>) })
      else if (init?.method === 'POST') deposits.push({ goalId, ...JSON.parse(String(init.body)) })
      else if (init?.method === 'DELETE') deposits = deposits.filter((d) => d.id !== depositId)
      else {
        return json(
          goals.map((g) => {
            const mine = deposits.filter((d) => d.goalId === g.id)
            const amount = mine.reduce((total, d) => total + d.amount, 0)
            return { ...g, saved: amount, months: mine.length ? [{ month: today.slice(0, 7), amount }] : [] }
          }),
        )
      }
      return json({})
    }
    if (pathname === '/api/report-summary') return json({ summary: 'You spent less than last month.' })
    if (pathname === '/api/extractions') return extract(init!, ++reads)
    if (pathname === '/api/stats') {
      const list = within()
      return json({
        days: byDate(list).map(([date, total]) => ({ date, ...total })),
        categories: [...new Set(list.filter((t) => t.type === 'expense').map((t) => t.categoryId))].map((categoryId) => ({
          categoryId,
          amount: amounts(list.filter((t) => t.categoryId === categoryId)).spent,
        })),
      })
    }
    if (pathname === '/api/transactions/matches') return json(matches(JSON.parse(String(init!.body)).entries))
    if (pathname === '/api/transactions/batch') {
      const { entries } = JSON.parse(String(init!.body)) as { entries: New[] }
      if (++attempts <= failures) return json({}, 500)
      const refused = matches(entries).filter((m) => m.same && !entries.some((e) => e.id === m.id && (e.anyway || e.leave)))
      if (refused.length > 0) return json({ error: `${refused.length} of these are already in Snapkas` }, 409)
      const rows = entries.filter((e) => !e.leave).map(({ photo: _photo, anyway: _anyway, leave: _leave, ...row }) => row)
      sent.push(...rows)
      saved = [...saved.filter((t) => !rows.some((row) => row.id === t.id)), ...rows]
      return json({ saved: rows.length }, 201)
    }
    if (init?.method === 'DELETE') {
      saved = saved.filter((t) => !pathname.endsWith(t.id))
      return json({})
    }
    if (init?.method === 'PUT' || init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as Row
      sent.push(body)
      if (sent.length <= failures) return json({}, 500)
      saved = [...saved.filter((t) => t.id !== body.id), body]
      return json(body, 201)
    }
    searches.push(searchParams)
    const list = within()
    return json({ transactions: list, hasMore: false, dayTotals: Object.fromEntries(byDate(list)) })
  })
  return {
    sent,
    repeatCalls,
    categoryCalls,
    searches,
    /** Another tab saves something. */
    saveElsewhere: (row: Row) => void saved.push(row),
  }
}
