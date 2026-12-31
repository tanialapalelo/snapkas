import { useMutation } from '@tanstack/react-query'
import { ApiError, writeSummary } from '../../lib/api'
import { today } from '../../lib/dates'
import { useMoney } from '../../lib/mask'

/** Claude's words about the totals, written only when asked for. */
export function Summary({ period }: { period: 'month' | 'year' }) {
  const write = useMutation({ mutationFn: () => writeSummary({ period, today: today() }) })

  const { hidden } = useMoney()

  return (
    <section className="part">
      <h2>Summary</h2>
      {write.data ? (
        <p className="leading-relaxed">{hidden ? 'Hidden while amounts are hidden.' : write.data.summary}</p>
      ) : (
        <button type="button" className="btn justify-self-start" disabled={write.isPending} onClick={() => write.mutate()}>
          {write.isPending ? 'Writing…' : 'Write a summary'}
        </button>
      )}
      {write.isError && (
        <p role="alert" className="text-error">
          Not written: {write.error instanceof ApiError ? write.error.message : 'Snapkas did not answer'}.
        </p>
      )}
      <p className="text-label text-muted">Written by Claude from your totals, not from your pictures.</p>
    </section>
  )
}
