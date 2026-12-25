import { vi } from 'vitest'

export const categories = [
  { id: 'c1', name: 'Food & drink', type: 'expense', emoji: '🍜' },
  { id: 'c2', name: 'Shopping', type: 'expense', emoji: '🛍️' },
  { id: 'c3', name: 'Salary', type: 'income', emoji: '💼' },
]

export const today = new Date().toLocaleDateString('sv-SE')
export const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))

type Row = { id: string; type: string; amount: number; merchant: string; date: string; categoryId: string; source: string }

export const draft = {
  type: 'expense',
  amount: 25000,
  merchant: 'Warung',
  date: today,
  categoryId: 'c1',
  source: 'GoPay',
  doubtful: ['amount', 'category'],
}

type Options = {
  /** The first saves that answer 500. */
  failures?: number
  signedIn?: boolean
  rows?: Row[]
  /** Answers the photo route. */
  extract?: (init: RequestInit, call: number) => Promise<Response>
}

/** A small API that keeps what is saved, so screens agree with each other. */
export function fakeApi({ failures = 0, signedIn = true, rows = [], extract = () => json(draft) }: Options = {}) {
  const sent: Row[] = []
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
    if (pathname === '/api/categories') return json(categories)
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
  return { sent, searches }
}
