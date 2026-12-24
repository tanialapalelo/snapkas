import { expect, it } from 'vitest'
import { createLimiter } from './limiter'

it('starts the 4th task only when one of 3 finishes, even after a failure', async () => {
  const run = createLimiter(3)
  const started: number[] = []
  const fail: ((reason: Error) => void)[] = []
  const tasks = [0, 1, 2, 3].map((n) =>
    run(() => {
      started.push(n)
      return new Promise<void>((_, reject) => (fail[n] = reject))
    }).catch(() => {}),
  )

  expect(started).toEqual([0, 1, 2])
  fail[1](new Error('broken'))
  await tasks[1]
  expect(started).toEqual([0, 1, 2, 3])
})
