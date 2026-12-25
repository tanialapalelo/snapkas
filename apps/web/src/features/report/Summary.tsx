import { useMutation } from '@tanstack/react-query'
import { FileText, Sparkles } from 'lucide-react'
import { ApiError, writeSummary } from '../../lib/api'
import { today } from '../../lib/dates'
import { useMoney } from '../../lib/mask'

/** Claude's words about the totals, written only when asked for. */
export function Summary({ period }: { period: 'month' | 'year' }) {
  const write = useMutation({ mutationFn: () => writeSummary({ period, today: today() }) })

  const { hidden } = useMoney()

  return (
    <section className="card">
      <div className="card-h">
        <h2>Summary</h2>
      </div>
      {write.data && <p className="text-sm leading-relaxed">{hidden ? 'Hidden while amounts are hidden.' : write.data.summary}</p>}
      {write.isError && (
        <p role="alert" className="pb-2 text-error">
          Not written: {write.error instanceof ApiError ? write.error.message : 'Snapkas did not answer'}.
        </p>
      )}
      {!write.data && (
        <button type="button" className="btn w-full" disabled={write.isPending} onClick={() => write.mutate()}>
          <Sparkles aria-hidden size={18} />
          {write.isPending ? 'Writing…' : 'Write a summary'}
        </button>
      )}
      <p className="mt-2.5 flex items-center gap-1.5 text-xs text-muted">
        <FileText aria-hidden size={14} />
        Written by Claude from your totals, not your screenshots
      </p>
    </section>
  )
}
